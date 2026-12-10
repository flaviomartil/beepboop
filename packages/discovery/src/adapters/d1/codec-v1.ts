import { Schema } from 'effect';
import { managerNameSchema } from '@/domain/configuration/schema.ts';
import type { DownstreamManifest } from '@/domain/destinations.ts';
import type { DiscoveredWorkflow, Inventory, Package, RepositoryRecord } from '@/domain/inventory.ts';
import { identityOf, selectorKey } from '@/domain/package-identity.ts';
import { stringsSchema as strings } from '@/domain/parsing/schema-result.ts';
import { storedPresetRevisions } from '@/domain/preset-revision.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import { blocking, legacyDiagnostic, messages } from '@/domain/problems/diagnostics.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { storedConfiguration } from '@/persistence/codecs/configuration.ts';
import type { StoredPackage } from '@/persistence/codecs/stored.ts';
import { normalizePublication } from '@/persistence/codecs/stored.ts';
import {
	downstreamManifest,
	downstreamManifestOutcome,
	storedDiagnostic,
	storedPackage,
} from '@/persistence/codecs/v1.ts';

export type StoredInventory = Omit<Inventory, 'packages' | 'diagnostics'> & {
	packages: StoredPackage[];
	diagnostics: string[];
	findings?: Diagnostic[];
	channels?: DownstreamManifest[];
};
export type StoredRepository = Omit<RepositoryRecord, 'inventory' | 'diagnostics' | 'access'> & {
	suspended?: boolean;
	inventory: StoredInventory;
	diagnostics: string[];
	findings?: Diagnostic[];
};
function findingsOf(stored: { diagnostics: string[]; findings?: Diagnostic[] }): Diagnostic[] {
	return stored.findings ?? stored.diagnostics.map(legacyDiagnostic);
}
function legacyInventoryFinding(message: string): Diagnostic {
	const path = /^([^\s:]+): /.exec(message)?.[1];
	return path === undefined
		? legacyDiagnostic(message)
		: { ...legacyDiagnostic(message), subject: { kind: 'file', path } };
}
function identifyInventory(inventory: StoredInventory, repository?: string): Inventory {
	const packages = inventory.packages.map((stored): Package => {
		const pkg = normalizePublication(stored);
		return { ...pkg, identity: identityOf(pkg, repository) };
	});
	const { findings: _findings, channels, ...rest } = inventory;
	const downstreamManifests = inventory.downstreamManifests ?? channels;
	return {
		...rest,
		...(downstreamManifests === undefined ? {} : { downstreamManifests }),
		packages,
		diagnostics: inventory.findings ?? inventory.diagnostics.map(legacyInventoryFinding),
		publicationOrder: inventory.publicationOrder.map(reference => selectorKey(reference, packages)),
	};
}
export function identifyRepository(repository: StoredRepository): RepositoryRecord {
	const { findings: _findings, suspended, ...rest } = repository;
	return {
		...rest,
		access: suspended ? { kind: 'suspended', since: repository.updatedAt } : { kind: 'active' },
		diagnostics: findingsOf(repository),
		inventory: identifyInventory(repository.inventory, repository.name),
	};
}
function encodeInventory(inventory: Inventory): StoredInventory {
	return { ...inventory, diagnostics: messages(inventory.diagnostics), findings: inventory.diagnostics };
}
export function encodeRepository({ access, ...repository }: RepositoryRecord): StoredRepository {
	return {
		...repository,
		...(access.kind === 'suspended' ? { suspended: true } : {}),
		diagnostics: messages(blocking(repository.diagnostics)),
		findings: repository.diagnostics,
		inventory: encodeInventory(repository.inventory),
	};
}
const discoveredWorkflow: Schema.Codec<DiscoveredWorkflow, unknown> = mutableStruct({
	tagPatterns: Schema.optional(strings),
	branchPatterns: Schema.optional(strings),
	createsRelease: Schema.optional(Schema.Boolean),
	ledger: Schema.optional(Schema.Boolean),
	file: Schema.String,
	name: Schema.String,
	events: strings,
	jobs: strings,
	localActions: strings,
	dispatchInputs: strings,
	publication: Schema.Boolean,
});
const inventory: Schema.Codec<StoredInventory, unknown> = mutableStruct({
	references: Schema.optional(
		mutableArray(mutableStruct({ repository: Schema.String, path: Schema.String, ref: Schema.String })),
	),
	downstreamManifests: Schema.optional(mutableArray(downstreamManifest)),
	channels: Schema.optional(mutableArray(downstreamManifest)),
	destinations: Schema.optional(mutableArray(downstreamManifestOutcome)),
	packages: mutableArray(storedPackage),
	workflows: mutableArray(discoveredWorkflow),
	managers: mutableArray(managerNameSchema),
	diagnostics: strings,
	findings: Schema.optional(mutableArray(storedDiagnostic)),
	publicationOrder: strings,
});
const repositorySchema: Schema.Codec<StoredRepository, unknown> = mutableStruct({
	suspended: Schema.optional(Schema.Boolean),
	id: Schema.Finite,
	name: Schema.String,
	defaultBranch: Schema.String,
	sha: Schema.String,
	configuration: Schema.optional(storedConfiguration),
	presetShas: storedPresetRevisions,
	inventory,
	diagnostics: strings,
	findings: Schema.optional(mutableArray(storedDiagnostic)),
	updatedAt: Schema.Finite,
});
const repositoryDocument = Schema.fromJsonString(repositorySchema);
const legacySuspension = 'App access removed or suspended';

export function decodeRepositoryV1(value: unknown): RepositoryRecord {
	return identifyRepository(decodeSync(repositorySchema, value));
}
export function decodeRepositoryDocument(document: string): RepositoryRecord {
	const repository = identifyRepository(decodeSync(repositoryDocument, document));
	return { ...repository, diagnostics: repository.diagnostics.filter(entry => entry.message !== legacySuspension) };
}
export function encodeRepositoryDocument(repository: RepositoryRecord): string {
	return JSON.stringify(encodeRepository(identifyRepository(encodeRepository(repository))));
}
