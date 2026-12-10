import { Clock, Effect, Option } from 'effect';
import { canVerifyPublication } from '@/domain/catalog.ts';
import type { Package } from '@/domain/inventory.ts';
import { matchesPackage, packageId, publicationIdentity } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { PackageTagPage, PackageTagView } from '@/domain/package-tag-page.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { RefState } from '@/domain/refs.ts';
import { parseTag } from '@/domain/version.ts';
import type { Publication } from '@/publication/domain/publication.ts';

export interface PackageTagGroup {
	prefix: string;
	references: string[];
	packages: Package[];
}
export interface PackageTagProbe {
	reference: string;
	publication: Publication;
}
export interface FrozenPackageTag {
	prefix: string;
	probes: PackageTagProbe[];
}
export interface TaggedVersion {
	version: string;
	commit: string;
}
export type PackageTagState =
	| { readonly state: 'exists' }
	| { readonly state: 'missing' }
	| { readonly state: 'conflict'; readonly target: string };
export type PackageTagRow = TaggedVersion & { tag: string; probes: PackageTagProbe[] } & PackageTagState;
export const packageTagWindow = 10_000;
export const packageTagBudget = 20_000;
export const packageTagLate = 'The checks ran out of time; run beepboop tags backfill again';

export function packageTagBase(name: string): string {
	return name.replace(/^@/, '').replaceAll('/', '-');
}

export function packageTagGroups(
	references: readonly string[],
	prefix: string,
	packages: readonly Package[],
): PackageTagGroup[] {
	const groups = new Map<string, PackageTagGroup>();
	for (const reference of references) {
		for (const pkg of packages.filter(candidate => matchesPackage(reference, candidate))) {
			const tagPrefix = `${packageTagBase(pkg.name)}-${prefix}`;
			const group = groups.get(tagPrefix) ?? { prefix: tagPrefix, references: [], packages: [] };
			if (!group.references.includes(reference)) group.references.push(reference);
			if (!group.packages.includes(pkg)) group.packages.push(pkg);
			groups.set(tagPrefix, group);
		}
	}
	return [...groups.values()];
}

export function packageTagProbes(group: PackageTagGroup, version: string): PackageTagProbe[] {
	return group.packages.filter(pkg => publishable(pkg) && canVerifyPublication(pkg.manager)).map(pkg => ({
		reference: group.references.find(reference => matchesPackage(reference, pkg)) ?? packageId(pkg),
		publication: {
			id: packageId(pkg),
			identity: publicationIdentity(pkg, version),
			manager: pkg.manager,
			name: pkg.name,
			version,
			outcome: 'pending',
			required: true,
		},
	}));
}

export function freezePackageTags(groups: readonly PackageTagGroup[], version: string): FrozenPackageTag[] {
	return groups.map(group => ({ prefix: group.prefix, probes: packageTagProbes(group, version) }));
}

export function taggedReleases(prefix: string, refs: readonly RefState[]): TaggedVersion[] {
	return refs.flatMap(ref => {
		const version = parseTag({ prefix }, ref.name);
		return version === undefined ? [] : [{ version, commit: ref.commit }];
	});
}

function packageTagRow(
	prefix: string,
	probes: PackageTagProbe[],
	release: TaggedVersion,
	refs: readonly RefState[],
): PackageTagRow {
	const tag = `${prefix}${release.version}`;
	const existing = refs.find(ref => ref.name === tag);
	const state: PackageTagState = existing === undefined
		? { state: 'missing' }
		: existing.commit === release.commit
		? { state: 'exists' }
		: { state: 'conflict', target: existing.commit };
	return { ...release, tag, probes, ...state };
}

export function packageTagRows(
	groups: readonly PackageTagGroup[],
	releases: readonly TaggedVersion[],
	refs: readonly RefState[],
): PackageTagRow[] {
	return releases.flatMap(release =>
		groups.map(group => packageTagRow(group.prefix, packageTagProbes(group, release.version), release, refs))
	);
}

export function frozenPackageTagRows(
	frozen: readonly FrozenPackageTag[],
	release: TaggedVersion,
	refs: readonly RefState[],
): PackageTagRow[] {
	return frozen.map(entry => packageTagRow(entry.prefix, entry.probes, release, refs));
}

export function checkPackageTagPage<R>(
	rows: readonly PackageTagRow[],
	after: string | undefined,
	check: (row: PackageTagRow) => Effect.Effect<PackageTagView, never, R>,
): Effect.Effect<PackageTagPage, DomainError, R> {
	return Effect.gen(function*() {
		const start = after === undefined ? 0 : rows.findIndex(row => row.tag === after) + 1;
		if (start === 0 && after !== undefined) {
			return yield* precondition(`${after} is missing from the package tags of this stream; run the backfill again`);
		}
		const pending = rows.slice(start);
		const clock = yield* Clock.Clock;
		const begin = clock.currentTimeMillisUnsafe();
		const checked = yield* Effect.forEach(pending, (row, index) => {
			const elapsed = clock.currentTimeMillisUnsafe() - begin;
			if (index > 0 && elapsed >= packageTagWindow) return Effect.undefined;
			const base = { tag: row.tag, version: row.version, commit: row.commit };
			return check(row).pipe(
				Effect.timeoutOption(packageTagBudget - elapsed),
				Effect.map(answer =>
					Option.getOrElse(answer, (): PackageTagView => ({ ...base, outcome: 'failed', reason: packageTagLate }))
				),
			);
		}, { concurrency: 8 });
		const cut = checked.indexOf(undefined);
		const results = (cut < 0 ? checked : checked.slice(0, cut)).filter(result => result !== undefined);
		const last = results.at(-1);
		return cut < 0 || !last ? { results } : { results, next: last.tag };
	});
}

export function checkPackageTagPages<R>(
	rows: readonly PackageTagRow[],
	check: (row: PackageTagRow) => Effect.Effect<PackageTagView, never, R>,
): Effect.Effect<PackageTagView[], DomainError, R> {
	return Effect.gen(function*() {
		const results: PackageTagView[] = [];
		let after: string | undefined;
		do {
			const page = yield* checkPackageTagPage(rows, after, check);
			results.push(...page.results);
			after = page.next;
		} while (after !== undefined);
		return results;
	});
}
