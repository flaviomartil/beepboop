import { Effect, Schema } from 'effect';
import { textSchema as text } from '@/domain/parsing/schema-result.ts';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Encoded } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	matchesPattern,
	mutableArray,
	mutableStruct,
	refined,
	strictStruct,
} from '@/kernel/schema/structs.ts';
import { assetName, checksumOf, expand, https, parseChecksums, releaseTag } from '@/publication/distribution/assets.ts';

const executable = refined(
	text,
	path => !/^(?:[\\/]|[A-Za-z]:)/.test(path) && !path.split(/[\\/]/).includes('..'),
	'Expected a relative path inside the archive',
);
const alias = refined(
	text,
	name => !/[\\/:]/.test(name) && name !== '.' && name !== '..',
	'Expected a shim name without a path',
);
const architectures = ['64bit', '32bit', 'arm64'] as const;

export const scoopConfiguration = strictStruct({
	name: Schema.String.check(matchesPattern(/^[a-z0-9][a-z0-9._-]*$/)),
	description: text,
	homepage: text,
	license: text,
	url: text,
	architecture: refined(
		mutableStruct({ '32bit': Schema.optional(text), '64bit': Schema.optional(text), arm64: Schema.optional(text) }),
		assets => Object.keys(assets).length > 0,
		'Expected at least one architecture',
	),
	bin: mutableArray(Schema.Union([executable, Schema.mutable(Schema.Tuple([executable, alias]))])).check(
		Schema.isMinLength(1),
	),
});
export type ScoopConfiguration = Encoded<typeof scoopConfiguration>;

export interface ScoopOptions {
	configuration: ScoopConfiguration;
	version: string;
	tag?: string;
	checksums: string;
}

export function generateManifest(options: ScoopOptions): Effect.Effect<string, DomainError> {
	return Effect.gen(function*() {
		const config = yield* fromSync(() => decodeSync(scoopConfiguration, options.configuration));
		const version = options.version;
		const tag = yield* releaseTag(version, options.tag);
		const checksums = yield* parseChecksums(options.checksums);
		const architecture: Record<string, { url: string; bin: (string | [string, string])[]; hash: string }> = {};
		for (const key of architectures) {
			const asset = config.architecture[key];
			if (asset === undefined) continue;
			const name = yield* assetName(asset, { version });
			architecture[key] = {
				url: yield* https(
					yield* expand(config.url, {
						version,
						tag: encodeURIComponent(tag),
						asset: encodeURIComponent(name),
					}),
				),
				bin: config.bin,
				hash: yield* checksumOf(checksums, name),
			};
		}
		return `${
			JSON.stringify(
				{
					version,
					architecture,
					homepage: yield* https(config.homepage),
					license: config.license,
					description: config.description,
				},
				null,
				4,
			)
		}\n`;
	});
}
