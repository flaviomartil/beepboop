import { Effect, Result } from 'effect';
import { applyVersionFiles } from '@/discovery/domain/editing/version-files.ts';
import { isLockfile } from '@/domain/catalog.ts';
import type { Edit, Inventory, Package, Snapshot } from '@/domain/inventory.ts';
import { matchesPackage, selectorKey } from '@/domain/package-identity.ts';
import { invalid } from '@/domain/parsing/schema-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeRequest, precondition } from '@/domain/problems/domain-error.ts';
import { publicationOrder } from '@/domain/publication-order.ts';
import type { PlannedGroup, plannedOperation } from '@/domain/release-set-request.ts';
import { releaseSetRequest } from '@/domain/release-set-request.ts';
import type { VersionFile } from '@/domain/version-files.ts';
import { parseVersionRequest } from '@/domain/version-request.ts';
import { dependencyOrder } from '@/kernel/collections/dependency-order.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { fileEdits } from '@/release/domain/planning/editors.ts';
import { planReleaseFiles, selectedReleasePackages } from '@/release/domain/planning/managers.ts';
import { resolvePackageVersion } from '@/release/domain/version.ts';

export type PlannedOperation = Decoded<typeof plannedOperation> & { version: string };
export interface ReleaseSetPlan {
	_tag: 'ReleaseSet';
	lockfiles: string[];
	sourceSha: string;
	groups: PlannedGroup[];
	operations: PlannedOperation[];
	publicationOrder: string[];
	edits: Edit[];
	diagnostics: string[];
	requiresPreparation: boolean;
}

function ordered(operations: Map<string, PlannedOperation>): Effect.Effect<PlannedOperation[], DomainError> {
	const order = dependencyOrder(
		[...operations.keys()].sort(),
		name => {
			const op = operations.get(name);
			if (!op) return invalid(`Unknown operation dependency: ${name}`);
			for (const input of op.inputs) {
				if (!operations.get(input.operation)?.outputs.some(output => output.id === input.output)) {
					return invalid(`Unknown output: ${input.operation}/${input.output}`);
				}
			}
			op.needs = [...new Set([...op.needs, ...op.inputs.map(input => input.operation)])].sort();
			return Result.succeed(op.needs);
		},
		name => invalid(`Operation dependency cycle: ${name}`),
	);
	return Effect.fromResult(order).pipe(Effect.map(names =>
		names.flatMap(name => {
			const op = operations.get(name);
			return op ? [op] : [];
		})
	));
}

/** Resolve all versions against the same revision before composing any edits. */
export function planReleaseSet(
	snapshot: Snapshot,
	inventory: Inventory,
	input: unknown,
	allowed?: string[],
	versionFiles: VersionFile[] = [],
): Effect.Effect<ReleaseSetPlan, DomainError> {
	return Effect.gen(function*() {
		const request = yield* decodeRequest(releaseSetRequest, input);
		const groups = new Map<string, PlannedGroup>();
		const selected = new Set<string>();
		const groupPackages = new Map<string, Package[]>();
		for (const group of request.groups) {
			group.packages = group.packages.map(reference => selectorKey(reference, inventory.packages));
			if (groups.has(group.id)) return yield* precondition(`Duplicate planned group: ${group.id}`);
			for (const name of group.packages) {
				if (selected.has(name)) return yield* precondition(`Package selected more than once: ${name}`);
				if (allowed && !allowed.some(reference => selectorKey(reference, inventory.packages) === name)) {
					return yield* precondition(`Package is outside this release stream: ${name}`);
				}
				selected.add(name);
			}
			const packages = yield* selectedReleasePackages(inventory, group.packages);
			const version = yield* resolvePackageVersion(packages, yield* parseVersionRequest(group.version));
			groupPackages.set(group.id, packages);
			groups.set(group.id, { ...group, version });
		}
		const operations = new Map<string, PlannedOperation>();
		for (const op of request.operations) {
			if (operations.has(op.id)) return yield* precondition(`Duplicate operation: ${op.id}`);
			const group = groups.get(op.group);
			if (!group) return yield* precondition(`Unknown planned group: ${op.group}`);
			if (new Set(op.outputs.map(output => output.id)).size !== op.outputs.length) {
				return yield* precondition(`Duplicate output in ${op.id}`);
			}
			operations.set(op.id, { ...op, version: group.version });
		}
		const order = yield* ordered(operations);
		const files = { ...snapshot.files };
		const diagnostics = new Set<string>();
		let requiresPreparation = false;
		for (const group of [...groups.values()].sort((a, b) => a.id.localeCompare(b.id))) {
			const packages = groupPackages.get(group.id);
			if (!packages) return yield* precondition(`Unknown planned group: ${group.id}`);
			const plan = yield* planReleaseFiles({ ...snapshot, files }, inventory, packages, group.version, true);
			for (const edit of plan.edits) files[edit.path] = edit.after;
			for (const diagnostic of plan.diagnostics) diagnostics.add(diagnostic);
			requiresPreparation ||= plan.requiresPreparation;
		}
		yield* applyVersionFiles(
			snapshot,
			files,
			versionFiles,
			Object.fromEntries([...groups.values()].map(group => [group.id, group.version])),
		);
		const edits = yield* fileEdits(
			snapshot.files,
			Object.entries(files).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0),
		);
		const ordering = publicationOrder(
			inventory.packages.filter(p => [...selected].some(reference => matchesPackage(reference, p))),
		);
		if (ordering.kind === 'cycle') return yield* precondition(ordering.message);
		return {
			_tag: 'ReleaseSet',
			lockfiles: Object.keys(snapshot.files).filter(isLockfile),
			sourceSha: snapshot.sha,
			groups: [...groups.values()].sort((a, b) => a.id.localeCompare(b.id)),
			operations: order,
			publicationOrder: ordering.order,
			edits,
			diagnostics: [...diagnostics],
			requiresPreparation,
		};
	});
}
