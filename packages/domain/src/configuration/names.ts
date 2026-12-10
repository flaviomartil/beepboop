import {
	legacyStreamKeyOfStreamKey,
	previousObservedReleaseWorkflowName,
	previousReleaseStageName,
	renamedObservedReleaseWorkflow,
} from '@/domain/configuration/legacy-names.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import {
	existingTriggersOfLegacyTriggers,
	legacyApprovalOfPublishWhen,
	legacyBumpOfVersionLanding,
	legacyTriggersOfExistingTriggers,
	legacyVersioningOfVersionScope,
	publishWhenOfLegacyApproval,
	versionLandingOfLegacyBump,
	versionScopeOfLegacyVersioning,
} from '@/domain/setup-terms.ts';
import { isRecord } from '@/kernel/collections/records.ts';

interface Rename {
	from: string;
	to: string;
	values: Readonly<Record<string, string>>;
}
type Winner = 'from' | 'to';
interface Names {
	winner: Winner;
	stream: readonly Rename[];
	prepare: readonly Rename[];
	release: readonly Rename[];
	setup: readonly Rename[];
}

const unchanged: Readonly<Record<string, string>> = {};
const toLegacy: Names = {
	winner: 'from',
	stream: [
		{ from: 'versionScope', to: legacyStreamKeyOfStreamKey.versionScope, values: legacyVersioningOfVersionScope },
		{ from: 'startFrom', to: legacyStreamKeyOfStreamKey.startFrom, values: unchanged },
		{ from: 'mustPublish', to: legacyStreamKeyOfStreamKey.mustPublish, values: unchanged },
		{ from: 'publicationNeeds', to: legacyStreamKeyOfStreamKey.publicationNeeds, values: unchanged },
		{ from: 'distTags', to: legacyStreamKeyOfStreamKey.distTags, values: unchanged },
	],
	prepare: [{ from: 'versionLands', to: 'bump', values: legacyBumpOfVersionLanding }],
	release: [{ from: 'publishWhen', to: 'approval', values: legacyApprovalOfPublishWhen }],
	setup: [{ from: 'existingTriggers', to: 'triggers', values: legacyTriggersOfExistingTriggers }],
};
const toReadable: Names = {
	winner: 'to',
	stream: [
		{ from: legacyStreamKeyOfStreamKey.versionScope, to: 'versionScope', values: versionScopeOfLegacyVersioning },
		{ from: legacyStreamKeyOfStreamKey.startFrom, to: 'startFrom', values: unchanged },
		{ from: legacyStreamKeyOfStreamKey.mustPublish, to: 'mustPublish', values: unchanged },
		{ from: legacyStreamKeyOfStreamKey.publicationNeeds, to: 'publicationNeeds', values: unchanged },
		{ from: legacyStreamKeyOfStreamKey.distTags, to: 'distTags', values: unchanged },
	],
	prepare: [{ from: 'bump', to: 'versionLands', values: versionLandingOfLegacyBump }],
	release: [{ from: 'approval', to: 'publishWhen', values: publishWhenOfLegacyApproval }],
	setup: [{ from: 'triggers', to: 'existingTriggers', values: existingTriggersOfLegacyTriggers }],
};

function renamed(value: Record<string, unknown>, renames: readonly Rename[], winner: Winner): Record<string, unknown> {
	const both = renames.filter(rename => Object.hasOwn(value, rename.from) && Object.hasOwn(value, rename.to));
	const dropped = new Set(both.map(rename => winner === 'from' ? rename.to : rename.from));
	return Object.fromEntries(
		Object.entries(value).flatMap(([key, field]): [string, unknown][] => {
			if (dropped.has(key)) return [];
			const rename = renames.find(entry => entry.from === key);
			if (!rename) return [[key, field]];
			const mapped = typeof field === 'string' && Object.hasOwn(rename.values, field) ? rename.values[field] : field;
			return [[rename.to, mapped]];
		}),
	);
}

function binding(value: unknown, names: Names): unknown {
	return isRecord(value) && isRecord(value.setup)
		? { ...value, setup: renamed(value.setup, names.setup, names.winner) }
		: value;
}

const removedPrepareKeys = ['version'];

function role(value: unknown, renames: readonly Rename[], names: Names, removed: readonly string[] = []): unknown {
	if (!isRecord(value)) return value;
	const row = Object.fromEntries(
		Object.entries(renamed(value, renames, names.winner)).filter(([key]) => !removed.includes(key)),
	);
	return 'workflow' in row ? { ...row, workflow: binding(row.workflow, names) } : row;
}

function stream(value: unknown, names: Names): unknown {
	if (!isRecord(value)) return value;
	const row = renamed(value, names.stream, names.winner);
	const workflows = row.workflows;
	return {
		...row,
		...('prepare' in row
			? { prepare: role(row.prepare, names.prepare, names, names.winner === 'to' ? removedPrepareKeys : []) }
			: {}),
		...('release' in row ? { release: role(row.release, names.release, names) } : {}),
		...(isRecord(workflows)
			? {
				workflows: Object.fromEntries(Object.entries(workflows).map(([name, entry]) => [name, binding(entry, names)])),
			}
			: {}),
	};
}

function renamedKey(value: Record<string, unknown>, from: string, to: string): Record<string, unknown> {
	if (!Object.hasOwn(value, from) || Object.hasOwn(value, to)) return value;
	return Object.fromEntries(Object.entries(value).map(([key, field]) => [key === from ? to : key, field]));
}

export function renamedReferences(value: unknown, references: Readonly<Record<string, string>>): unknown {
	return Array.isArray(value)
		? value.map(entry => typeof entry === 'string' && Object.hasOwn(references, entry) ? references[entry] : entry)
		: value;
}

function renamedReferenceKeys(value: unknown, references: Readonly<Record<string, string>>): unknown {
	return isRecord(value)
		? Object.fromEntries(
			Object.entries(value).map(([key, entry]) => [Object.hasOwn(references, key) ? references[key] : key, entry]),
		)
		: value;
}

export function renamedPublicationNeeds(value: unknown, publications: Readonly<Record<string, string>>): unknown {
	return isRecord(value)
		? Object.fromEntries(
			Object.entries(value).map(([id, needs]) => [
				Object.hasOwn(publications, id) ? publications[id] : id,
				renamedReferences(needs, publications),
			]),
		)
		: value;
}

export function bindingWithRenamedReferences(
	value: unknown,
	operations: Readonly<Record<string, string>>,
	publications: Readonly<Record<string, string>>,
): unknown {
	if (!isRecord(value)) return value;
	return {
		...value,
		...('needs' in value ? { needs: renamedReferences(value.needs, operations) } : {}),
		...('needsJobs' in value ? { needsJobs: renamedReferenceKeys(value.needsJobs, operations) } : {}),
		...('publications' in value ? { publications: renamedReferences(value.publications, publications) } : {}),
		...(Array.isArray(value.artifactInputs)
			? {
				artifactInputs: value.artifactInputs.map(input =>
					isRecord(input) && typeof input.operation === 'string' && Object.hasOwn(operations, input.operation)
						? { ...input, operation: operations[input.operation] }
						: input
				),
			}
			: {}),
	};
}

function roleWithRenamedReferences(
	value: unknown,
	operations: Readonly<Record<string, string>>,
	publications: Readonly<Record<string, string>>,
): unknown {
	return isRecord(value) && 'workflow' in value
		? { ...value, workflow: bindingWithRenamedReferences(value.workflow, operations, publications) }
		: value;
}

export function operationRenamesOfStream(
	value: Record<string, unknown>,
	observedName?: string | null,
): Record<string, string> {
	const workflows = isRecord(value.workflows) ? value.workflows : {};
	const renamedObserved = observedName === undefined && Object.hasOwn(workflows, previousObservedReleaseWorkflowName)
		? renamedObservedReleaseWorkflow(name => Object.hasOwn(workflows, name))
		: observedName;
	return {
		...(renamedObserved ? { [previousObservedReleaseWorkflowName]: renamedObserved } : {}),
		...(Object.hasOwn(workflows, previousReleaseStageName) ? {} : { [previousReleaseStageName]: releaseOperation }),
	};
}

export function publicationRenames(operations: Readonly<Record<string, string>>): Record<string, string> {
	return Object.fromEntries(
		Object.entries(operations).map(([from, to]) => [`refs:${from}`, `refs:${to}`]),
	);
}

function streamWithReleaseStageName(
	value: unknown,
	operations: Readonly<Record<string, string>>,
	retainLegacyReleaseWorkflow: boolean,
): unknown {
	if (!isRecord(value)) return value;
	const publications = publicationRenames(operations);
	const row = renamedKey(value, previousReleaseStageName, releaseOperation);
	const observedName = operations[previousObservedReleaseWorkflowName];
	const workflows = isRecord(row.workflows) && observedName
		? renamedKey(row.workflows, previousObservedReleaseWorkflowName, observedName)
		: row.workflows;
	return {
		...row,
		...('prepare' in row ? { prepare: roleWithRenamedReferences(row.prepare, operations, publications) } : {}),
		...(releaseOperation in row
			? { [releaseOperation]: roleWithRenamedReferences(row[releaseOperation], operations, publications) }
			: {}),
		...(isRecord(workflows)
			? {
				workflows: Object.fromEntries(
					Object.entries(workflows).map((
						[name, entry],
					) => [name, bindingWithRenamedReferences(entry, operations, publications)]),
				),
			}
			: {}),
		...('mustPublish' in row ? { mustPublish: renamedReferences(row.mustPublish, publications) } : {}),
		...('required' in row ? { required: renamedReferences(row.required, publications) } : {}),
		...('publicationNeeds' in row
			? { publicationNeeds: renamedPublicationNeeds(row.publicationNeeds, publications) }
			: {}),
		...('needs' in row ? { needs: renamedPublicationNeeds(row.needs, publications) } : {}),
		...(retainLegacyReleaseWorkflow && workflows !== row.workflows && observedName
			? { legacyReleaseWorkflow: observedName }
			: {}),
	};
}

type ObservedNames = ReadonlyMap<string, string>;
type StreamOperationRenames = ReadonlyMap<string, Readonly<Record<string, string>>>;

function layerOperationRenames(stream: Record<string, unknown>, observedName?: string | null): Record<string, string> {
	const hasLegacyWorkflow = isRecord(stream.workflows)
		&& Object.hasOwn(stream.workflows, previousObservedReleaseWorkflowName);
	const explicitlyUsesReleaseStage = Object.hasOwn(stream, releaseOperation) && !hasLegacyWorkflow;
	return operationRenamesOfStream(stream, explicitlyUsesReleaseStage ? null : observedName);
}

function subscriptionWithReleaseStageName(
	value: unknown,
	renames: StreamOperationRenames,
	observedNames?: ObservedNames,
): unknown {
	if (!isRecord(value) || typeof value.stream !== 'string' || typeof value.operation !== 'string') return value;
	const inherited = observedNames?.get(value.stream);
	const operations = renames.get(value.stream) ?? (inherited ? operationRenamesOfStream({}, inherited) : {});
	return Object.hasOwn(operations, value.operation) ? { ...value, operation: operations[value.operation] } : value;
}

export function configurationWithReleaseStageName(
	value: Record<string, unknown>,
	streams: Record<string, unknown>,
	observedNames?: ObservedNames,
	retainLegacyReleaseWorkflow = false,
) {
	const renames: StreamOperationRenames = new Map(
		Object.entries(streams).map(([name, stream]) => [
			name,
			isRecord(stream) ? layerOperationRenames(stream, observedNames?.get(name)) : {},
		]),
	);
	return {
		...value,
		...(Array.isArray(value.subscriptions)
			? {
				subscriptions: value.subscriptions.map(entry =>
					subscriptionWithReleaseStageName(entry, renames, observedNames)
				),
			}
			: {}),
		streams: Object.fromEntries(
			Object.entries(streams).map((
				[name, entry],
			) => [name, streamWithReleaseStageName(entry, renames.get(name) ?? {}, retainLegacyReleaseWorkflow)]),
		),
	};
}

function convert(value: unknown, names: Names, observedNames?: ObservedNames | null): unknown {
	if (!isRecord(value)) return value;
	if (!isRecord(value.streams)) {
		const noLocalRenames: StreamOperationRenames = new Map();
		return observedNames && Array.isArray(value.subscriptions)
			? {
				...value,
				subscriptions: value.subscriptions.map(entry =>
					subscriptionWithReleaseStageName(entry, noLocalRenames, observedNames)
				),
			}
			: value;
	}
	const current = observedNames === null
		? { ...value, streams: value.streams }
		: configurationWithReleaseStageName(value, value.streams, observedNames);
	return {
		...current,
		streams: Object.fromEntries(Object.entries(current.streams).map(([name, entry]) => [name, stream(entry, names)])),
	};
}

export interface RenamedConfigurationKey {
	readonly key: string;
	readonly replacement: string;
}
export const removedConfigurationKeys: readonly string[] = removedPrepareKeys;
export const renamedConfigurationKeys: readonly RenamedConfigurationKey[] = [
	...toReadable.stream,
	...toReadable.prepare,
	...toReadable.release,
	...toReadable.setup,
	{ from: previousReleaseStageName, to: releaseOperation, values: unchanged },
].map(rename => ({ key: rename.from, replacement: rename.to }));

export function legacyConfiguration(value: unknown): unknown {
	return convert(value, toLegacy);
}

export function readableConfiguration(value: unknown, observedNames?: ObservedNames | null): unknown {
	return convert(value, toReadable, observedNames);
}

export type DeprecatedKey =
	| { readonly kind: 'renamed'; readonly key: string; readonly replacement: string }
	| { readonly kind: 'removed'; readonly key: string };

export function deprecatedKeyMessage(place: string, deprecated: DeprecatedKey): string {
	return deprecated.kind === 'renamed'
		? `${place}: ${deprecated.key} is deprecated. Use ${deprecated.replacement}.`
		: `${place}: ${deprecated.key} is deprecated and has no effect. Remove it.`;
}

function renamedKeysAt(
	value: unknown,
	renames: readonly Rename[],
	path: string,
	replacementPath: string = path,
): DeprecatedKey[] {
	if (!isRecord(value)) return [];
	return renames.flatMap(rename =>
		Object.hasOwn(value, rename.from)
			? [{ kind: 'renamed' as const, key: `${path}.${rename.from}`, replacement: `${replacementPath}.${rename.to}` }]
			: []
	);
}

function removedKeysAt(value: unknown, removed: readonly string[], path: string): DeprecatedKey[] {
	if (!isRecord(value)) return [];
	return removed.flatMap(key => Object.hasOwn(value, key) ? [{ kind: 'removed' as const, key: `${path}.${key}` }] : []);
}

function bindingDeprecations(value: unknown, path: string, replacementPath: string = path): DeprecatedKey[] {
	return isRecord(value)
		? renamedKeysAt(value.setup, toReadable.setup, `${path}.setup`, `${replacementPath}.setup`)
		: [];
}

function roleDeprecations(
	value: unknown,
	renames: readonly Rename[],
	path: string,
	replacementPath: string = path,
): DeprecatedKey[] {
	return [
		...renamedKeysAt(value, renames, path, replacementPath),
		...(isRecord(value)
			? bindingDeprecations(value.workflow, `${path}.workflow`, `${replacementPath}.workflow`)
			: []),
	];
}

function streamDeprecations(value: unknown, path: string, observedName?: string): DeprecatedKey[] {
	if (!isRecord(value)) return [];
	const workflows = isRecord(value.workflows) ? value.workflows : {};
	const renamedObservedWorkflow = Object.hasOwn(workflows, previousObservedReleaseWorkflowName)
		? operationRenamesOfStream(value, observedName)[previousObservedReleaseWorkflowName]
		: undefined;
	const stage = Object.hasOwn(value, releaseOperation) ? releaseOperation : previousReleaseStageName;
	return [
		...(Object.hasOwn(value, previousReleaseStageName)
			? [{
				kind: 'renamed' as const,
				key: `${path}.${previousReleaseStageName}`,
				replacement: `${path}.${releaseOperation}`,
			}]
			: []),
		...(renamedObservedWorkflow
			? [{
				kind: 'renamed' as const,
				key: `${path}.workflows.${previousObservedReleaseWorkflowName}`,
				replacement: `${path}.workflows.${renamedObservedWorkflow}`,
			}]
			: []),
		...renamedKeysAt(value, toReadable.stream, path),
		...roleDeprecations(value.prepare, toReadable.prepare, `${path}.prepare`),
		...removedKeysAt(value.prepare, removedPrepareKeys, `${path}.prepare`),
		...roleDeprecations(value[stage], toReadable.release, `${path}.${stage}`, `${path}.${releaseOperation}`),
		...Object.entries(workflows).flatMap(([name, binding]) =>
			bindingDeprecations(binding, `${path}.workflows.${name}`)
		),
	];
}

export function deprecatedKeys(value: unknown, observedNames?: ReadonlyMap<string, string>): DeprecatedKey[] {
	if (!isRecord(value) || !isRecord(value.streams)) return [];
	return Object.entries(value.streams).flatMap(([name, stream]) =>
		streamDeprecations(stream, `streams.${name}`, observedNames?.get(name))
	);
}
