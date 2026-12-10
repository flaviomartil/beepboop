import { Schema } from 'effect';
import { workflowFilePattern } from '@/domain/catalog.ts';
import { credentialAlias, githubSecretNamePattern } from '@/domain/credential-names.ts';
import { textSchema } from '@/domain/parsing/schema-result.ts';
import { operationName } from '@/domain/release-operation.ts';
import { repositoryNamePattern } from '@/domain/repository-name.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { matchesPattern, mutableStruct } from '@/kernel/schema/structs.ts';

export const grantDeliveries = ['runtime', 'repository', 'environment'] as const;
export type GrantDelivery = (typeof grantDeliveries)[number];
export const unresolvedLegacyReleaseGrantOperation = 'legacy:release';

const grantFields = {
	id: textSchema,
	alias: credentialAlias,
	repositoryId: Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThan(0)),
	repository: Schema.String.check(matchesPattern(repositoryNamePattern)),
	operation: Schema.Union([operationName, Schema.Literal(unresolvedLegacyReleaseGrantOperation)]),
	workflow: Schema.String.check(matchesPattern(workflowFilePattern)),
	ref: Schema.String.check(Schema.isStartingWith('refs/')),
};
const secretName = Schema.String.check(matchesPattern(githubSecretNamePattern, { message: 'Secret name required' }))
	.annotateKey({ messageMissingKey: 'Secret name required' });
const environment = Schema.String.check(Schema.isMinLength(1, { message: 'Environment required' }));

export const Grant = Schema.Union([
	mutableStruct({ ...grantFields, delivery: Schema.Literal('runtime'), environment: Schema.optional(textSchema) }),
	mutableStruct({
		...grantFields,
		delivery: Schema.Literal('repository'),
		environment: Schema.optional(textSchema),
		secretName,
	}),
	mutableStruct({ ...grantFields, delivery: Schema.Literal('environment'), environment, secretName }),
]);
export type Grant = typeof Grant.Type;
export type RuntimeGrant = Extract<Grant, { readonly delivery: 'runtime' }>;
export type SecretGrant = Exclude<Grant, RuntimeGrant>;

export const GrantSelection = mutableStruct({
	stream: streamNameSchema,
	operation: operationName,
	alias: credentialAlias,
	delivery: Schema.Literals(grantDeliveries),
	environment: Schema.optional(Schema.String),
	secretName: Schema.optional(Schema.String),
});
export type GrantSelection = typeof GrantSelection.Type;

export const secretDeliveryStates = ['succeeded', 'failed'] as const;
export type SecretDeliveryState = (typeof secretDeliveryStates)[number];
