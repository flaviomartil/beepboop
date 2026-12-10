import { Effect, Schema } from 'effect';
import { readableConfiguration } from '@/domain/configuration/names.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import { bindingModes } from '@/domain/configuration/schema.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { fromJson, toDomainError } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { releaseStarts } from '@/domain/release-start.ts';
import { publishWhenSchema, versionLandingSchema, versionPrMergeSchema } from '@/domain/setup-terms.ts';
import { versionFileSchema } from '@/domain/version-files.ts';
import { decodeWith } from '@/kernel/schema/decode.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { looseStruct, mutableArray, mutableRecord } from '@/kernel/schema/structs.ts';

const textList = mutableArray(Schema.String);
const workflowBindingRefsAsWritten = looseStruct({
	phase: Schema.optional(Schema.Literals(['version', 'aliases'])),
	prefix: Schema.optional(Schema.String),
	aliases: Schema.optional(mutableArray(Schema.Literals(['major', 'minor']))),
	signed: Schema.optional(Schema.Boolean),
	immutable: Schema.optional(Schema.Boolean),
	distribution: Schema.optional(looseStruct({
		files: Schema.optional(textList),
		ancestry: Schema.optional(Schema.Literal('ours')),
	})),
});
const workflowBindingAsWritten = looseStruct({
	file: Schema.optional(Schema.String),
	ref: Schema.optional(Schema.String),
	mode: Schema.optional(Schema.Literals(bindingModes)),
	backfill: Schema.optional(Schema.Boolean),
	needs: Schema.optional(textList),
	publications: Schema.optional(textList),
	inputs: Schema.optional(mutableRecord(Schema.String, Schema.Union([Schema.String, Schema.Boolean, Schema.Finite]))),
	refs: Schema.optional(workflowBindingRefsAsWritten),
});
const prepareStageAsWritten = looseStruct({
	strategy: Schema.optional(Schema.Literals(['managed', 'workflow'])),
	workflow: Schema.optional(workflowBindingAsWritten),
	versionLands: Schema.optional(versionLandingSchema),
	versionPrMerge: Schema.optional(versionPrMergeSchema),
});
const releaseStageAsWritten = looseStruct({
	publishWhen: Schema.optional(publishWhenSchema),
	workflow: Schema.optional(workflowBindingAsWritten),
});
const releaseStreamAsWritten = looseStruct({
	packages: Schema.optional(textList),
	mustPublish: Schema.optional(textList),
	credentials: Schema.optional(textList),
	packageTags: Schema.optional(textList),
	versionFiles: Schema.optional(mutableArray(Schema.toEncoded(versionFileSchema))),
	prepare: Schema.optional(prepareStageAsWritten),
	release: Schema.optional(releaseStageAsWritten),
	startFrom: Schema.optional(releaseStarts),
	workflows: Schema.optional(mutableRecord(Schema.String, workflowBindingAsWritten)),
});
export const repositoryConfigurationDocumentAsWrittenSchema = looseStruct({
	$schema: Schema.optional(Schema.String),
	actionsRevision: Schema.optional(Schema.String),
	extends: Schema.optional(textList),
	managers: Schema.optional(textList),
	streams: Schema.optional(mutableRecord(Schema.String, releaseStreamAsWritten)),
});
const isRepositoryConfigurationDocumentAsWritten = Schema.is(repositoryConfigurationDocumentAsWrittenSchema);
export type RepositoryConfigurationDocumentAsWritten = Decoded<typeof repositoryConfigurationDocumentAsWrittenSchema>;
export type ReleaseStreamAsWrittenInRepository = Decoded<typeof releaseStreamAsWritten>;
export type WorkflowBindingAsWrittenInRepository = Decoded<typeof workflowBindingAsWritten>;

export function readRepositoryConfigurationDocumentAsWritten(
	snapshot: Snapshot,
): Effect.Effect<RepositoryConfigurationDocumentAsWritten, DomainError> {
	return fromJson(snapshot.files[configurationPath] ?? '{}').pipe(
		Effect.flatMap(parsed => {
			const readable = readableConfiguration(parsed);
			return isRepositoryConfigurationDocumentAsWritten(readable)
				? Effect.succeed(readable)
				: decodeWith(repositoryConfigurationDocumentAsWrittenSchema, readable, toDomainError);
		}),
	);
}
