import { Schema, Struct } from 'effect';
import { managerDestinationIds } from '@/domain/catalog.ts';
import { managerNameSchema } from '@/domain/configuration/schema.ts';
import type { DownstreamManifestOutcome, RegistryOutcome } from '@/domain/destinations.ts';
import type { Package } from '@/domain/inventory.ts';
import { publicationSchema } from '@/domain/package-publication.ts';
import { stringsSchema as strings } from '@/domain/parsing/schema-result.ts';
import { diagnostic, storedDiagnosticCode } from '@/domain/problems/diagnostics.ts';
import type { PackageIdentity } from '@/domain/purl/index.ts';
import { versionSourceReadingStoredTextSchema } from '@/domain/version-tags.ts';
import { mapped, mutableArray, mutableRecord, mutableStruct } from '@/kernel/schema/structs.ts';
import { normalizePublication } from '@/persistence/codecs/stored.ts';

export const storedDiagnostic = mutableStruct({
	...diagnostic.fields,
	...{
		code: mapped(Schema.String, diagnostic.fields.code, storedDiagnosticCode, code => code),
	},
});

export const identity: Schema.Codec<PackageIdentity, unknown> = mutableStruct({
	type: Schema.String,
	name: Schema.String,
	namespace: Schema.optional(Schema.String),
	version: Schema.optional(Schema.String),
	qualifiers: Schema.optional(mutableRecord(Schema.String, Schema.String)),
	subpath: Schema.optional(Schema.String),
});
const publication = publicationSchema();
export const downstreamManifest = Schema.Union([
	mutableStruct({
		destination: Schema.Literal('homebrew'),
		kind: Schema.Literals(['cask', 'formula']),
		repository: Schema.String,
		directory: Schema.String,
		name: Schema.String,
		manifest: Schema.String,
	}),
	mutableStruct({
		destination: Schema.Literal('scoop'),
		repository: Schema.String,
		directory: Schema.String,
		name: Schema.String,
		manifest: Schema.String,
	}),
	mutableStruct({ destination: Schema.Literal('aur'), name: Schema.String, manifest: Schema.String }),
]);
function outcomeSchema<S extends Schema.Struct.Fields>(fields: S) {
	return Schema.Union([
		mutableStruct({ ...fields, state: Schema.Literal('published'), version: Schema.String }),
		mutableStruct({ ...fields, state: Schema.Literal('missing') }),
		mutableStruct({ ...fields, state: Schema.Literal('failed'), reason: Schema.String }),
		mutableStruct({ ...fields, state: Schema.Literal('unchecked') }),
	]);
}
export const downstreamManifestOutcome: Schema.Codec<DownstreamManifestOutcome, unknown> = Schema.Union([
	outcomeSchema(downstreamManifest.members[0].fields),
	outcomeSchema(downstreamManifest.members[1].fields),
	outcomeSchema(downstreamManifest.members[2].fields),
	mutableStruct({ ...downstreamManifest.members[0].fields, state: Schema.Literal('tracking') }),
	mutableStruct({ ...downstreamManifest.members[1].fields, state: Schema.Literal('tracking') }),
	mutableStruct({ ...downstreamManifest.members[2].fields, state: Schema.Literal('tracking') }),
]);
const registryOutcome: Schema.Codec<RegistryOutcome, unknown> = Schema.Union([
	outcomeSchema({ destination: Schema.Literals(managerDestinationIds) }),
	downstreamManifestOutcome,
]);
export const storedPackage = mutableStruct({
	identity: Schema.optional(identity),
	previousModule: Schema.optional(mutableStruct({ name: Schema.String, version: Schema.String })),
	publicationStatus: Schema.optional(Schema.Literals(['published', 'missing', 'failed', 'unchecked'])),
	destinations: Schema.optional(mutableArray(registryOutcome)),
	downstreamManifests: Schema.optional(mutableArray(downstreamManifest)),
	channels: Schema.optional(mutableArray(downstreamManifest)),
	generated: Schema.optional(Schema.Boolean),
	optional: Schema.optional(Schema.Boolean),
	manager: managerNameSchema,
	name: Schema.String,
	version: Schema.optional(Schema.String),
	published: Schema.optional(Schema.String),
	manifest: Schema.String,
	versionSource: versionSourceReadingStoredTextSchema,
	publication: Schema.optional(publication),
	publish: Schema.optional(Schema.Boolean),
	dependencies: strings,
});
export const pkg: Schema.Codec<Package, unknown> = mapped(
	storedPackage,
	Schema.toType(mutableStruct({ ...Struct.omit(storedPackage.fields, ['publish', 'channels']), publication })),
	normalizePublication,
	value => value,
);
