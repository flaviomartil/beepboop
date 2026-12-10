import { Effect, Result } from 'effect';
import { applyVersionFiles } from '@/discovery/domain/editing/version-files.ts';
import { isLockfile } from '@/domain/catalog.ts';
import type { Edit, Snapshot } from '@/domain/inventory.ts';
import { record } from '@/domain/parsing/schema-result.ts';
import { validYaml, yamlData } from '@/domain/parsing/yaml.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { parseSemVer } from '@/domain/version.ts';
import type { VersionFile } from '@/domain/version-files.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import type { ReleasePlan } from '@/release/domain/execution/types.ts';

export function fileEdits(
	original: Readonly<Record<string, string>>,
	files: Iterable<readonly [string, string]>,
): Effect.Effect<Edit[], DomainError> {
	return Effect.gen(function*() {
		const edits: Edit[] = [];
		for (const [path, after] of files) {
			const before = original[path];
			if (before === undefined) return yield* precondition('Missing planned manifest');
			if (before !== after) edits.push({ path, before, after });
		}
		return edits;
	});
}

function changesOnlyPackageVersion({ before, after }: Edit): boolean {
	const manifests = Result.gen(function*() {
		const parse = (source: string) => Result.try((): unknown => JSON.parse(source)).pipe(Result.flatMap(record));
		return { before: yield* parse(before), after: yield* parse(after) };
	});
	return Result.isSuccess(manifests) && typeof manifests.success.before.version === 'string'
		&& typeof manifests.success.after.version === 'string'
		&& structurallyEqual(manifests.success.before, {
			...manifests.success.after,
			version: manifests.success.before.version,
		});
}

function preservesSinglePackagePnpmLockfile(snapshot: Snapshot, edits: readonly Edit[]): boolean {
	const paths = [...new Set([...snapshot.paths, ...Object.keys(snapshot.files), ...(snapshot.links ?? [])])];
	if (
		paths.some(path => isLockfile(path) && path !== 'pnpm-lock.yaml')
		|| paths.some(path => /\/package\.json$|(?:^|\/)\.?pnpmfile(?:\.|$)|(?:^|\/)\.npmrc$/i.test(path))
		|| snapshot.files['package.json'] === undefined
	) return false;
	for (const path of paths.filter(path => /(?:^|\/)pnpm-workspace\.ya?ml$/.test(path))) {
		const source = snapshot.files[path];
		if (!/^pnpm-workspace\.ya?ml$/.test(path) || source === undefined) return false;
		const workspace = validYaml(source, 'Invalid pnpm workspace').pipe(
			Result.flatMap(document => Result.try(() => yamlData(document))),
			Result.flatMap(record),
		);
		if (Result.isFailure(workspace)) return false;
		const { packages, pnpmfile, globalPnpmfile } = workspace.success;
		if (
			pnpmfile !== undefined || globalPnpmfile !== undefined
			|| (packages !== undefined && (!Array.isArray(packages) || packages.length > 0))
		) return false;
	}
	return edits.every(edit =>
		edit.path.endsWith('.md') || (edit.path === 'package.json' && changesOnlyPackageVersion(edit))
	);
}

export const planVersionFiles = Effect.fn('planVersionFiles')(function*(
	snapshot: Snapshot,
	target: unknown,
	rules: VersionFile[],
): Effect.fn.Return<ReleasePlan, DomainError> {
	const version = yield* Effect.fromResult(parseSemVer(target));
	const files = { ...snapshot.files };
	yield* applyVersionFiles(snapshot, files, rules, { release: version });
	const edits = yield* fileEdits(snapshot.files, Object.entries(files));
	const requiresPreparation = edits.length > 0
		&& Object.keys(files).some(isLockfile)
		&& !preservesSinglePackagePnpmLockfile(snapshot, edits);
	return planned(snapshot, version, edits, requiresPreparation);
});
function planned(
	snapshot: Snapshot,
	version: string,
	edits: ReleasePlan['edits'],
	requiresPreparation: boolean,
): ReleasePlan {
	return {
		_tag: 'Release',
		lockfiles: Object.keys(snapshot.files).filter(isLockfile),
		version,
		sourceSha: snapshot.sha,
		packages: [],
		requiresPreparation,
		diagnostics: requiresPreparation
			? ['Preparation workflow must regenerate lockfiles before the release']
			: edits.length
			? []
			: [alreadyPrepared(version, snapshot.sha)],
		edits,
	};
}
export function alreadyPrepared(version: string, commit: string): string {
	return `Commit ${
		commit.slice(0, 12)
	} already carries ${version}. Preparing creates its release without a pull request.`;
}
