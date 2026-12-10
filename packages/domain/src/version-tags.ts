import { Result, Schema, SchemaGetter } from 'effect';
import { goreleaserConfig, npmTargets } from '@/domain/catalog.ts';
import type { Inventory } from '@/domain/inventory.ts';
import { publishable } from '@/domain/package-publication.ts';
import { compareVersions } from '@/domain/semver.ts';
import { parseSemVer } from '@/domain/version.ts';
import { parentDirectory } from '@/kernel/path/relative-path.ts';

export const majorSuffix = /^v(?:[2-9]|[1-9][0-9]+)$/;

export const tagVersionSourceSchema = Schema.Struct({ kind: Schema.Literal('tags'), prefix: Schema.String });
const fileVersionSourceSchema = Schema.Struct({
	kind: Schema.Literal('file'),
	file: Schema.String,
	key: Schema.UndefinedOr(Schema.String),
});
export const versionSourceSchema = Schema.Union([tagVersionSourceSchema, fileVersionSourceSchema]);
export type TagVersionSource = typeof tagVersionSourceSchema.Type;
export type VersionSource = typeof versionSourceSchema.Type;
export function tagSource(prefix: string): TagVersionSource {
	return { kind: 'tags', prefix };
}
export function fileSource(file: string, key?: string): VersionSource {
	return { kind: 'file', file, key };
}
export function tagPrefix(source: VersionSource): string | undefined {
	return source.kind === 'tags' ? source.prefix : undefined;
}
export function parseVersionSource(source: string): VersionSource {
	if (source.startsWith('tags:')) return tagSource(source.slice('tags:'.length));
	const separator = source.indexOf('#');
	return separator < 0 ? fileSource(source) : fileSource(source.slice(0, separator), source.slice(separator + 1));
}
export function versionSourceText(source: VersionSource): string {
	if (source.kind === 'tags') return `tags:${source.prefix}`;
	return source.key === undefined ? source.file : `${source.file}#${source.key}`;
}
const versionSourceFromTextSchema: Schema.Codec<VersionSource, string> = Schema.String.pipe(
	Schema.decodeTo(versionSourceSchema, {
		decode: SchemaGetter.transform(parseVersionSource),
		encode: SchemaGetter.transform(versionSourceText),
	}),
);
export const versionSourceReadingStoredTextSchema: Schema.Codec<VersionSource, string | VersionSource> = Schema
	.Union([versionSourceSchema, versionSourceFromTextSchema]);
export const versionSourceWrittenAsTextSchema: Schema.Codec<VersionSource, string | VersionSource> = Schema.Union([
	versionSourceFromTextSchema,
	versionSourceSchema,
]);
export function latestTag(
	tags: readonly string[],
	prefix: string,
	accept: (version: string) => boolean = () => true,
): string | undefined {
	return tags.flatMap(tag => {
		if (!tag.startsWith(prefix)) return [];
		const version = tag.slice(prefix.length);
		const parsed = parseSemVer(version);
		return Result.isSuccess(parsed) && accept(version) ? [parsed.success] : [];
	}).sort(compareVersions).at(-1);
}
export function latestReleaseTag(tags: readonly string[], prefix: string): string | undefined {
	// The release writes the configured prefix followed by a bare version.
	return latestTag(tags, prefix, version => !version.startsWith('v'));
}
export function tagQueries(paths: readonly string[]): string[] {
	const prefixes = new Set<string>();
	for (const path of paths) {
		if (goreleaserConfig.test(path) || npmTargets.test(path)) prefixes.add('');
		if (path !== 'go.mod' && !path.endsWith('/go.mod')) continue;
		const dir = parentDirectory(path);
		prefixes.add(dir ? `${dir}/` : '');
		if (majorSuffix.test(dir.slice(dir.lastIndexOf('/') + 1))) {
			const parent = parentDirectory(dir);
			prefixes.add(parent ? `${parent}/` : '');
		}
	}
	return [...prefixes]
		.filter(prefix => ![...prefixes].some(other => other !== prefix && prefix.startsWith(other)))
		.sort();
}
export function versionsInFiles(inventory: Inventory): boolean {
	return inventory.packages.some(p => publishable(p) && tagPrefix(p.versionSource) === undefined);
}
