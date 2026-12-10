import { builtinModules } from 'node:module';
import { dirname, join } from 'node:path';
import { Effect, Result, Schema } from 'effect';
import type { ToolFailure } from '@/tooling/runtime.ts';
import { attemptPromise, main, parse, readJson, refuse } from '@/tooling/runtime.ts';
import type { Workspace } from '@/tooling/workspace/manifests.ts';
import { exported, packageName, readWorkspaces } from '@/tooling/workspace/manifests.ts';
import type { Alias } from '@/tooling/workspace/modules.ts';
import {
	candidatePaths,
	isCode,
	isLocal,
	isRelative,
	matchingAlias,
	packageOf,
	readAliases,
	references,
	repositoryPath,
	resolveReference,
	scannedImports,
	specifierForms,
	splitQuery,
	trackedFiles,
} from '@/tooling/workspace/modules.ts';

const platformModules = /^(?:node:|bun:|cloudflare:|astro:|virtual:)|^bun$/;
const builtins = new Set(builtinModules);
const rootAssets = ['schemas/', 'presets/'];
const effectManifests = new Bun.Glob('**/node_modules/effect/package.json');
const agentWorktrees = '.claude/worktrees/';
const extension = /\.[a-z]+$/i;
export const baselinePath = 'packages/tooling/boundaries-baseline.json';
const baselineSchema = Schema.Array(Schema.Struct({ file: Schema.String, specifier: Schema.String }));

export const layers = ['kernel', 'domain', 'adapter'] as const;
export type Layer = (typeof layers)[number];
const allowedTargets: Record<Layer, readonly Layer[]> = {
	kernel: ['kernel'],
	domain: ['kernel', 'domain'],
	adapter: ['kernel', 'domain', 'adapter'],
};

export function layerOf(path: string): Layer {
	if (path.startsWith('packages/kernel/')) return 'kernel';
	if (path.startsWith('packages/domain/') || /^packages\/[^/]+\/src\/domain\//.test(path)) return 'domain';
	return 'adapter';
}

const packagesImportableByRestrictedPackage: ReadonlyMap<string, readonly string[]> = new Map([
	['contract', ['domain', 'kernel']],
]);

function restrictedPackageImport(
	file: string,
	specifier: string,
	importer: Workspace,
	dependency: Workspace,
): Violation[] {
	const allowed = packagesImportableByRestrictedPackage.get(importer.directory);
	if (allowed === undefined || allowed.includes(dependency.directory)) return [];
	return [{
		_tag: 'RestrictedPackageImport',
		file,
		specifier,
		importer: importer.base,
		dependency: dependency.base,
		allowed: allowed.map(directory => `packages/${directory}`),
	}];
}

export type Violation =
	| { readonly _tag: 'OutsidePackage'; readonly file: string; readonly specifier: string; readonly target: string }
	| {
		readonly _tag: 'RestrictedPackageImport';
		readonly file: string;
		readonly specifier: string;
		readonly importer: string;
		readonly dependency: string;
		readonly allowed: readonly string[];
	}
	| {
		readonly _tag: 'LayerCrossing';
		readonly file: string;
		readonly specifier: string;
		readonly from: Layer;
		readonly to: Layer;
	}
	| { readonly _tag: 'MissingExtension'; readonly file: string; readonly specifier: string; readonly target: string }
	| { readonly _tag: 'Undeclared'; readonly file: string; readonly specifier: string; readonly dependency: string }
	| { readonly _tag: 'Unresolved'; readonly file: string; readonly specifier: string }
	| { readonly _tag: 'Cycle'; readonly packages: readonly string[] }
	| { readonly _tag: 'DuplicateEffect'; readonly path: string }
	| {
		readonly _tag: 'ShadowedAlias';
		readonly specifier: string;
		readonly winner: string;
		readonly hidden: readonly [string, ...string[]];
	}
	| { readonly _tag: 'StaleBaseline'; readonly file: string; readonly specifier: string };

export interface BoundaryReport {
	readonly files: number;
	readonly packages: number;
	readonly baselined: number;
	readonly violations: readonly Violation[];
}

function typesPackage(name: string): string {
	return `@types/${name.startsWith('@') ? name.slice(1).replace('/', '__') : name}`;
}

function typeOnly(file: string, source: string, specifier: string): boolean {
	if (file.endsWith('.astro')) return false;
	return Result.match(Result.try(() => scannedImports(file, source)), {
		onSuccess: uses => !uses.some(use => use.specifier === specifier),
		onFailure: () => false,
	});
}

function cycles(edges: ReadonlyMap<string, ReadonlySet<string>>): string[][] {
	const found: string[][] = [];
	const done = new Set<string>();
	const visit = (node: string, path: string[]) => {
		const start = path.indexOf(node);
		if (start >= 0) {
			found.push([...path.slice(start), node]);
			return;
		}
		if (done.has(node)) return;
		for (const next of edges.get(node) ?? []) visit(next, [...path, node]);
		done.add(node);
	};
	for (const node of edges.keys()) visit(node, []);
	return found;
}

function resolvedTargets(targets: readonly string[], rest: string, files: ReadonlySet<string>): string[] {
	const found = targets.flatMap(target => {
		const path = candidatePaths(target.replaceAll('*', rest)).find(candidate => files.has(candidate));
		return path === undefined ? [] : [path];
	});
	return [...new Set(found)];
}

function shadowed(specifier: string, paths: readonly string[]): Violation[] {
	const [winner, first, ...rest] = paths;
	return winner === undefined || first === undefined
		? []
		: [{ _tag: 'ShadowedAlias', specifier, winner, hidden: [first, ...rest] }];
}

function shadows(aliases: readonly Alias[], files: readonly string[]): Violation[] {
	const known = new Set(files);
	const found: Violation[] = [];
	const reported = new Set<string>();
	const report = (alias: Alias, specifier: string, paths: readonly string[]) => {
		const key = JSON.stringify([alias.pattern, ...paths]);
		if (reported.has(key)) return;
		reported.add(key);
		found.push(...shadowed(specifier, paths));
	};
	for (const alias of aliases.filter(alias => alias.targets.length > 1)) {
		const wildcard = alias.pattern.endsWith('*');
		const fixed = wildcard ? alias.targets.filter(target => !target.includes('*')) : alias.targets;
		report(alias, alias.pattern, resolvedTargets(fixed, '', known));
		if (!wildcard) continue;
		const prefix = alias.pattern.slice(0, -1);
		const rests = new Set<string>();
		for (const target of alias.targets.filter(target => target.includes('*'))) {
			const [head = '', tail = ''] = target.split('*');
			const base = repositoryPath(head);
			const start = base && head.endsWith('/') ? `${base}/` : base;
			for (const file of files.filter(file => file.startsWith(start))) {
				for (const form of specifierForms(file.slice(start.length))) {
					if (form.endsWith(tail)) rests.add(form.slice(0, form.length - tail.length));
				}
			}
		}
		for (const rest of rests) {
			const specifier = `${prefix}${rest}`;
			if (matchingAlias(aliases, specifier)?.alias !== alias) continue;
			report(alias, specifier, resolvedTargets(alias.targets, rest, known));
		}
	}
	return found;
}

export function describe(violation: Violation): string {
	switch (violation._tag) {
		case 'OutsidePackage':
			return `${violation.file} imports ${violation.specifier}, which resolves outside any package (${violation.target})`;
		case 'RestrictedPackageImport':
			return `${violation.file} imports ${violation.specifier} from ${violation.dependency}, but ${violation.importer} may import only ${
				violation.allowed.join(' and ')
			}`;
		case 'LayerCrossing':
			return `${violation.file} imports ${violation.specifier}, which crosses from the ${violation.from} layer into the ${violation.to} layer`;
		case 'MissingExtension':
			return `${violation.file} imports ${violation.specifier} without the extension of ${violation.target}`;
		case 'Undeclared':
			return `${violation.file} imports ${violation.specifier} without declaring ${violation.dependency}`;
		case 'Unresolved':
			return `${violation.file} imports ${violation.specifier}, which resolves to no tracked file`;
		case 'Cycle':
			return `Package cycle: ${violation.packages.join(' -> ')}`;
		case 'DuplicateEffect':
			return `A second copy of effect is installed at ${violation.path}`;
		case 'ShadowedAlias':
			return `${violation.specifier} resolves to ${violation.winner} and hides ${violation.hidden.join(', ')}`;
		case 'StaleBaseline':
			return `${baselinePath} lists ${violation.file} importing ${violation.specifier}, which no longer happens`;
	}
}

export const checkBoundaries = Effect.fn('checkBoundaries')(function*(
	root: string,
): Effect.fn.Return<BoundaryReport, ToolFailure> {
	const files = yield* trackedFiles(root);
	const known = new Set(files);
	const baseline = known.has(baselinePath)
		? yield* parse(baselineSchema, yield* readJson(join(root, baselinePath)))
		: [];
	const tolerated = new Set(baseline.map(entry => JSON.stringify([entry.file, entry.specifier])));
	const seen = new Set<string>();
	const aliases = yield* readAliases(root);
	const packages = yield* readWorkspaces(root, files);
	const names = new Map([...packages.values()].map(workspace => [workspace.name, workspace]));
	const violations: Violation[] = [];
	const edges = new Map<string, Set<string>>();
	const checked = files.filter(file => isCode(file) && packages.has(packageOf(file) ?? ''));
	for (const file of checked) {
		const owner = packages.get(packageOf(file) ?? '');
		if (!owner) continue;
		const source = yield* attemptPromise(() => Bun.file(join(root, file)).text());
		for (const { specifier, kind } of references(file, source)) {
			const [path] = splitQuery(specifier);
			const named = names.get(packageName(specifier));
			if (isLocal(aliases, specifier)) {
				const target = resolveReference(aliases, known, file, specifier);
				if (target === undefined) {
					const output = isRelative(path) && owner.outputs.has(repositoryPath(join(dirname(file), path)));
					if (!output) violations.push({ _tag: 'Unresolved', file, specifier });
					continue;
				}
				if (rootAssets.some(asset => target.startsWith(asset))) continue;
				const dependency = packages.get(packageOf(target) ?? '');
				const from = layerOf(file), to = layerOf(target);
				if (dependency && !allowedTargets[from].includes(to)) {
					const key = JSON.stringify([file, specifier]);
					if (tolerated.has(key)) seen.add(key);
					else violations.push({ _tag: 'LayerCrossing', file, specifier, from, to });
				}
				if (!dependency) {
					const key = JSON.stringify([file, specifier]);
					if (tolerated.has(key)) seen.add(key);
					else violations.push({ _tag: 'OutsidePackage', file, specifier, target });
					continue;
				}
				if (dependency.directory === owner.directory) continue;
				violations.push(...restrictedPackageImport(file, specifier, owner, dependency));
				edges.set(owner.name, (edges.get(owner.name) ?? new Set()).add(dependency.name));
				if (!owner.dependencies.has(dependency.name)) {
					violations.push({ _tag: 'Undeclared', file, specifier, dependency: dependency.name });
				}
				continue;
			}
			if (platformModules.test(path) || builtins.has(path)) continue;
			if (named && named.directory !== owner.directory) {
				violations.push(...restrictedPackageImport(file, specifier, owner, named));
				edges.set(owner.name, (edges.get(owner.name) ?? new Set()).add(named.name));
			}
			const exportedPath = named ? exported(named, known, specifier, kind) : undefined;
			if (named && exportedPath === undefined) {
				violations.push({ _tag: 'Unresolved', file, specifier });
				continue;
			}
			if (exportedPath !== undefined && !allowedTargets[layerOf(file)].includes(layerOf(exportedPath))) {
				const key = JSON.stringify([file, specifier]);
				if (tolerated.has(key)) seen.add(key);
				else {
					violations.push({ _tag: 'LayerCrossing', file, specifier, from: layerOf(file), to: layerOf(exportedPath) });
				}
			}
			if (named?.directory === owner.directory) continue;
			const dependency = named?.name ?? packageName(specifier);
			if (owner.dependencies.has(dependency)) continue;
			if (owner.dependencies.has(typesPackage(dependency)) && typeOnly(file, source, specifier)) continue;
			violations.push({ _tag: 'Undeclared', file, specifier, dependency });
		}
	}
	for (const file of files.filter(isCode)) {
		const source = yield* attemptPromise(() => Bun.file(join(root, file)).text());
		for (const { specifier } of references(file, source)) {
			if (!isLocal(aliases, specifier)) continue;
			const [path] = splitQuery(specifier);
			if (extension.test(path)) continue;
			const target = resolveReference(aliases, known, file, specifier);
			if (target?.endsWith('.ts')) violations.push({ _tag: 'MissingExtension', file, specifier, target });
		}
	}
	for (const entry of baseline) {
		if (!seen.has(JSON.stringify([entry.file, entry.specifier]))) {
			violations.push({ _tag: 'StaleBaseline', file: entry.file, specifier: entry.specifier });
		}
	}
	violations.push(...shadows(aliases, files));
	for (const cycle of cycles(edges)) violations.push({ _tag: 'Cycle', packages: cycle });
	const installed = yield* attemptPromise(() =>
		Array.fromAsync(effectManifests.scan({ cwd: root, dot: true, followSymlinks: false }))
	);
	for (const path of installed.filter(path => !path.startsWith(agentWorktrees)).sort()) {
		if (path !== 'node_modules/effect/package.json') violations.push({ _tag: 'DuplicateEffect', path });
	}
	return { files: checked.length, packages: packages.size, baselined: seen.size, violations };
});

export const boundariesCommand = Effect.fn('boundariesCommand')(function*(root: string) {
	const report = yield* checkBoundaries(root);
	if (report.violations.length) {
		return yield* refuse(
			[...report.violations.map(describe), `${report.violations.length} package boundary violations`].join('\n'),
		);
	}
	const baselined = report.baselined
		? `; ${report.baselined} imports in ${baselinePath} still break a package or layer boundary`
		: '';
	return `Checked ${report.files} files in ${report.packages} packages${baselined}`;
});

if (import.meta.main) {
	await main(Effect.gen(function*() {
		console.log(yield* boundariesCommand(process.cwd()));
	}));
}
