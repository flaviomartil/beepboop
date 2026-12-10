import { Schema } from 'effect';
import type { Snapshot } from '@/domain/inventory.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { looseStruct, safeDecode } from '@/kernel/schema/structs.ts';

const rootPackageManifestSchema = Schema.fromJsonString(looseStruct({
	packageManager: Schema.optional(Schema.String),
	scripts: Schema.optional(looseStruct({ build: Schema.optional(Schema.String) })),
}));
export type RootPackageManifestFields = Decoded<typeof rootPackageManifestSchema>;

export function rootPackageManifestFields(snapshot: Snapshot): RootPackageManifestFields {
	return safeDecode(rootPackageManifestSchema, snapshot.files['package.json'] ?? '{}').data ?? {};
}
