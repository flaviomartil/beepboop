import { Schema } from 'effect';
import { managerNames } from '@/domain/catalog.ts';
import { inputSchema, outputSchema } from '@/domain/outputs.ts';
import { stringsSchema as strings } from '@/domain/parsing/schema-result.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { looseStruct, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';

export const workflowBeginPlannedEditView = mutableStruct({
	path: Schema.String,
	before: Schema.String,
	after: Schema.String,
});
const workflowBeginPlannedPackageView = looseStruct({
	manager: Schema.Literals(managerNames),
	name: Schema.String,
	version: Schema.optional(Schema.String),
});
const workflowBeginReleasePlanView = looseStruct({
	_tag: Schema.Literal('Release'),
	lockfiles: Schema.optional(strings),
	version: Schema.String,
	sourceSha: Schema.String,
	edits: mutableArray(workflowBeginPlannedEditView),
	packages: mutableArray(workflowBeginPlannedPackageView),
	diagnostics: strings,
	requiresPreparation: Schema.Boolean,
});
const workflowBeginReleaseSetPlanView = looseStruct({
	_tag: Schema.Literal('ReleaseSet'),
	lockfiles: strings,
	sourceSha: Schema.String,
	groups: mutableArray(looseStruct({ id: Schema.String, packages: strings, version: Schema.String })),
	operations: mutableArray(
		looseStruct({ id: Schema.String, group: Schema.String, needs: strings, version: Schema.String }),
	),
	publicationOrder: strings,
	edits: mutableArray(workflowBeginPlannedEditView),
	diagnostics: strings,
	requiresPreparation: Schema.Boolean,
});
export const workflowBeginPreparationPlanView = Schema.Union([
	workflowBeginReleasePlanView,
	workflowBeginReleaseSetPlanView,
]);
const workflowBeginArtifactView = looseStruct({
	id: Schema.Finite,
	runId: Schema.Finite,
	name: Schema.String,
	digest: Schema.String,
	expiresAt: Schema.String,
});
export const workflowBeginResolvedInputView = looseStruct({
	...inputSchema.fields,
	executionId: Schema.String,
	sourceSha: Schema.String,
	version: Schema.optional(Schema.String),
	kind: outputSchema.fields.kind,
	artifact: workflowBeginArtifactView,
});
export const workflowBeginReleaseReferenceView = looseStruct({
	id: Schema.String,
	group: Schema.optional(Schema.String),
	repository: looseStruct({ id: Schema.Finite, name: Schema.String }),
	stream: streamNameSchema,
	commit: Schema.String,
	version: Schema.String,
	tag: Schema.optional(Schema.String),
	releaseId: Schema.optional(Schema.Finite),
	publications: mutableArray(looseStruct({
		id: Schema.String,
		manager: Schema.Literals(managerNames),
		name: Schema.String,
		version: Schema.String,
	})),
	artifacts: mutableArray(workflowBeginArtifactView),
});
