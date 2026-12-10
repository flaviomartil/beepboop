import { Schema } from 'effect';
import { setupChoicesLegacyCodec } from '@/domain/setup-choices-and-requests.ts';
import type { Decoded, Encoded } from '@/kernel/schema/structs.ts';
import { encodeSync, looseStruct, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { savedSetupOptionsCodec } from '@/setup/types.ts';

export const previouslyGeneratedSetupEditsSchema = mutableArray(
	mutableStruct({ path: Schema.String, before: Schema.String, after: Schema.String }),
);
export const setupDocumentSchema = looseStruct({
	url: Schema.optional(Schema.String),
	head: Schema.optional(Schema.String),
	content: Schema.optional(Schema.String),
	sourceSha: Schema.optional(Schema.String),
	checkedSha: Schema.optional(Schema.String),
	actionsRevision: Schema.optional(Schema.String),
	migration: Schema.optional(Schema.Literal('proposed')),
	maintenanceFingerprint: Schema.optional(Schema.String),
	formatMigration: Schema.optional(Schema.String),
	formatOnly: Schema.optional(Schema.Boolean),
	inferred: Schema.optional(Schema.Boolean),
	observationsKept: Schema.optional(Schema.Boolean),
	choices: Schema.optional(setupChoicesLegacyCodec),
	edits: Schema.optional(previouslyGeneratedSetupEditsSchema),
	options: Schema.optional(savedSetupOptionsCodec),
	deprecatedBeginOperationRename: Schema.optional(mutableStruct({
		fingerprint: Schema.String,
		url: Schema.String,
		head: Schema.String,
		edits: previouslyGeneratedSetupEditsSchema,
	})),
});
export type SetupDocument = Decoded<typeof setupDocumentSchema>;
export type StoredSetupDocument = Encoded<typeof setupDocumentSchema>;
export function encodeSetupDocumentForStorage(document: SetupDocument): StoredSetupDocument {
	return encodeSync(setupDocumentSchema, document);
}
