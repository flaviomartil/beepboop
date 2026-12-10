import { Schema } from 'effect';
import { operationName } from '@/domain/release-operation.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';

export const workflowChoice = mutableStruct({
	stream: streamNameSchema,
	operation: operationName,
	file: Schema.String,
	ref: Schema.String,
	credentials: mutableArray(Schema.String),
});
export type WorkflowChoice = Decoded<typeof workflowChoice>;

export const repositoryWorkflowChoices = mutableStruct({
	id: Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThan(0)),
	name: Schema.String,
	workflows: mutableArray(workflowChoice),
});
export type RepositoryWorkflowChoices = Decoded<typeof repositoryWorkflowChoices>;
