import { Result, Schema } from 'effect';
import type { Parsed } from '@/domain/parsing/schema-result.ts';
import { decode, matches } from '@/domain/parsing/schema-result.ts';
import type { RefPolicy } from '@/domain/refs.ts';
import { bareSemverPattern, semverPattern } from '@/domain/semver.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mapped, matchesPattern, safeDecode } from '@/kernel/schema/structs.ts';

export const semVer = mapped(
	Schema.String,
	Schema.String.check(matchesPattern(bareSemverPattern)),
	value => value.replace(/^v/, ''),
	value => value,
).pipe(
	Schema.brand('SemVer'),
);
export type SemVer = Decoded<typeof semVer>;

export function parseSemVer(value: unknown): Parsed<SemVer> {
	return matches(value, semverPattern).pipe(Result.flatMap(version => decode(semVer, version)));
}

export type TagPolicy = Pick<RefPolicy, 'prefix'>;
export const defaultTagPolicy: TagPolicy = { prefix: 'v' };

export function tagFor(policy: TagPolicy, version: SemVer): string {
	return `${policy.prefix}${version}`;
}
export function parseTag(policy: TagPolicy, tag: string): SemVer | undefined {
	if (!tag.startsWith(policy.prefix)) return undefined;
	const parsed = safeDecode(semVer, tag.slice(policy.prefix.length));
	return parsed.success && tagFor(policy, parsed.data) === tag ? parsed.data : undefined;
}
