import { Effect, Schema, Struct } from 'effect';
import { binaries } from '@/domain/binary-platforms.ts';
import { refPattern, tagPrefixPattern, validRef, validTagPrefix, workflowFilePattern } from '@/domain/catalog.ts';
import { credentialAliasPattern, githubSecretNamePattern } from '@/domain/credential-names.ts';
import {
	defaultExistingTriggers,
	existingTriggersDescription,
	existingTriggersOfLegacyTriggers,
	existingTriggersSchema,
	legacyWorkflowTriggers,
} from '@/domain/setup-terms.ts';
import type { Encoded } from '@/kernel/schema/structs.ts';
import {
	mapped,
	matchesPattern,
	mutableRecord,
	mutableStruct,
	refined,
	strictStruct,
} from '@/kernel/schema/structs.ts';

export const tagPrefixSchema = refined(
	Schema.String.check(matchesPattern(tagPrefixPattern)),
	validTagPrefix,
	'Invalid tag prefix',
);
export const workflowRefSchema = refined(
	Schema.String.check(matchesPattern(refPattern, { message: 'Invalid workflow ref' })),
	validRef,
	'Invalid workflow ref',
);

const workflow = strictStruct(
	mutableStruct({
		file: Schema.String.check(matchesPattern(workflowFilePattern)),
		job: Schema.optional(Schema.String),
		existingTriggers: existingTriggersSchema.pipe(Schema.withDecodingDefault(Effect.succeed(defaultExistingTriggers))),
		commands: Schema.String.pipe(Schema.withDecodingDefault(Effect.succeed(''))),
		/** Map publication identities to existing step IDs, for accurate outcome reporting. */
		publicationSteps: mutableRecord(Schema.String, Schema.String).pipe(Schema.withDecodingDefault(Effect.succeed({}))),
		/** Environment variable name to stored credential alias, for the setup commands step. */
		credentials: Schema.optional(
			mutableRecord(
				Schema.String.check(matchesPattern(githubSecretNamePattern)),
				Schema.String.check(matchesPattern(credentialAliasPattern)),
			),
		),
		/** Prefix of the version tag the publication workflow pushes, such as `v` or `cli-v`. */
		tagPrefix: Schema.optional(
			tagPrefixSchema,
		),
		binaries: Schema.optional(binaries),
	}).fields,
);
const workflowSetupFields = Struct.omit(workflow.fields, ['file', 'existingTriggers']);
export const workflowSetupValue = Schema.toType(strictStruct({
	...workflowSetupFields,
	existingTriggers: existingTriggersSchema,
}));
export const workflowSetup = mapped(
	strictStruct({
		...workflowSetupFields,
		...{
			existingTriggers: Schema.optional(existingTriggersSchema).annotate({ description: existingTriggersDescription }),
			triggers: Schema.optional(Schema.Literals(legacyWorkflowTriggers)).annotate({ deprecated: true }),
		},
	}),
	workflowSetupValue,
	({ existingTriggers, triggers, ...rest }) => ({
		...rest,
		existingTriggers: existingTriggers
			?? (triggers ? existingTriggersOfLegacyTriggers[triggers] : defaultExistingTriggers),
	}),
	value => value,
).annotate({
	identifier: 'workflowSetup',
	description: 'Setup input that generates this workflow file. Change it through a setup update PR.',
});
export type WorkflowSetupInput = Encoded<typeof workflowSetup>;
export const generatedWorkflow = workflow;
export const releaseOnlyWorkflowFields = ['tagPrefix', 'binaries'] as const;
export const generatedPreparationWorkflow = strictStruct(Struct.omit(workflow.fields, releaseOnlyWorkflowFields));
