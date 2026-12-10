import { Effect, Schema, Struct } from 'effect';
import type { Encoded } from '@/kernel/schema/structs.ts';
import { decodeSync, mutableArray, strictStruct } from '@/kernel/schema/structs.ts';
import { installerArchitecture, installerType } from '@/publication/distribution/winget/schema.ts';
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Kaj Kowalski; Copyright (c) 2021 rhysd

import { stringify } from 'yaml';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { unsafeRelativePath } from '@/kernel/path/relative-path.ts';
import { assetName, checksumOf, expand, https, parseChecksums, releaseTag } from '@/publication/distribution/assets.ts';
import { plainText } from '@/publication/distribution/winget/notes.ts';
import type {
	DefaultLocaleManifest,
	InstallerManifest,
	ManifestType,
	VersionManifest,
} from '@/publication/distribution/winget/schema.ts';
import {
	defaultLocaleManifest,
	installerManifest,
	manifestTypes,
	schemaVersion,
	versionManifest,
} from '@/publication/distribution/winget/schema.ts';

const metadata = strictStruct(
	Struct.omit(defaultLocaleManifest.fields, [
		'PackageIdentifier',
		'PackageVersion',
		'PackageLocale',
		'ReleaseNotes',
		'ReleaseNotesUrl',
		'ManifestType',
		'ManifestVersion',
	]),
);
const installer = strictStruct({
	...Struct.omit(installerManifest.fields, [
		'PackageIdentifier',
		'PackageVersion',
		'InstallerLocale',
		'ReleaseDate',
		'Installers',
		'ManifestType',
		'ManifestVersion',
	]),
	InstallerType: installerType,
});
export const winGetConfiguration = strictStruct({
	packageIdentifier: versionManifest.fields.PackageIdentifier,
	defaultLocale: versionManifest.fields.DefaultLocale.pipe(Schema.withDecodingDefault(Effect.succeed('en-US'))),
	releaseNotesUrl: Schema.String.check(Schema.isMinLength(1)),
	metadata,
	installer,
	installers: mutableArray(strictStruct({
		architecture: installerArchitecture,
		asset: Schema.String.check(Schema.isMinLength(1)),
		url: Schema.String.check(Schema.isMinLength(1)),
	})).check(Schema.isMinLength(1)).check(Schema.isMaxLength(1024)),
});
export type WinGetConfiguration = Encoded<typeof winGetConfiguration>;
export interface GenerateOptions {
	configuration: WinGetConfiguration;
	version: string;
	tag?: string;
	releaseDate: string;
	checksums: string;
	releaseNotes: string;
}
export interface Manifests {
	version: VersionManifest;
	installer: InstallerManifest;
	defaultLocale: DefaultLocaleManifest;
}
export const releaseNotesLimit = 10000;
export function capReleaseNotes(
	notes: string,
	url: string,
	limit = releaseNotesLimit,
): Effect.Effect<string, DomainError> {
	const trimmed = notes.replaceAll('\r\n', '\n').trim();
	if (trimmed.length <= limit) return Effect.succeed(trimmed);
	const tail = `\n\nFull release notes: ${url}`;
	if (tail.length >= limit) return Effect.fail(precondition('Release notes URL exceeds the length limit'));
	let cut = trimmed.lastIndexOf('\n\n', limit - tail.length);
	if (cut <= 0) cut = limit - tail.length;
	if (/[\uD800-\uDBFF]/.test(trimmed[cut - 1] ?? '')) cut--;
	return Effect.succeed(trimmed.slice(0, cut).trimEnd() + tail);
}
export function generateManifests(options: GenerateOptions): Effect.Effect<Manifests, DomainError> {
	return Effect.gen(function*() {
		const config = yield* fromSync(() => decodeSync(winGetConfiguration, options.configuration));
		const version = options.version;
		const tag = yield* releaseTag(version, options.tag);
		const variables = { version, tag: encodeURIComponent(tag) };
		const checksums = yield* parseChecksums(options.checksums);
		const releaseNotesUrl = yield* https(yield* expand(config.releaseNotesUrl, variables));
		const entries: { Architecture: string; InstallerUrl: string; InstallerSha256: string }[] = [];
		for (const item of config.installers) {
			const asset = yield* assetName(item.asset, variables);
			const digest = (yield* checksumOf(checksums, asset)).toUpperCase();
			entries.push({
				Architecture: item.architecture,
				InstallerUrl: yield* https(yield* expand(item.url, { ...variables, asset: encodeURIComponent(asset) })),
				InstallerSha256: digest,
			});
		}
		if (new Set(entries.map(e => e.Architecture)).size !== entries.length) {
			return yield* precondition('Duplicate installer architecture');
		}
		for (
			const file of [
				...(config.installer.NestedInstallerFiles ?? []),
				...(config.installer.InstallationMetadata?.Files ?? []),
			]
		) {
			if (unsafeRelativePath(file.RelativeFilePath, ['..'])) {
				return yield* precondition('Unsafe installer relative path');
			}
		}
		if (
			config.installer.InstallerType === 'zip'
			&& (!config.installer.NestedInstallerType || !config.installer.NestedInstallerFiles?.length)
		) return yield* precondition('ZIP installers require nested installer metadata');
		const common = {
			PackageIdentifier: config.packageIdentifier,
			PackageVersion: version,
			ManifestVersion: schemaVersion,
		};
		const notes = yield* capReleaseNotes(plainText(options.releaseNotes), releaseNotesUrl);
		return yield* fromSync(() => ({
			version: decodeSync(versionManifest, { ...common, DefaultLocale: config.defaultLocale, ManifestType: 'version' }),
			installer: decodeSync(installerManifest, {
				...config.installer,
				...common,
				InstallerLocale: config.defaultLocale,
				ReleaseDate: options.releaseDate,
				Installers: entries,
				ManifestType: 'installer',
			}),
			defaultLocale: decodeSync(defaultLocaleManifest, {
				...config.metadata,
				...common,
				PackageLocale: config.defaultLocale,
				...(notes ? { ReleaseNotes: notes } : {}),
				ReleaseNotesUrl: releaseNotesUrl,
				ManifestType: 'defaultLocale',
			}),
		}));
	});
}
export function renderManifests(manifests: Manifests): Record<string, string> {
	const id = manifests.version.PackageIdentifier, locale = manifests.version.DefaultLocale;
	const names: Record<ManifestType, string> = {
		version: `${id}.yaml`,
		installer: `${id}.installer.yaml`,
		defaultLocale: `${id}.locale.${locale}.yaml`,
	};
	return Object.fromEntries(
		manifestTypes.map(
			type => [
				names[type],
				`# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${schemaVersion}.schema.json\n\n`
				+ stringify(manifests[type], { indentSeq: false, lineWidth: 0, blockQuote: 'literal' }),
			],
		),
	);
}
