import { Schema } from 'effect';
import { approvalReadinessFields } from '@/domain/approval-readiness.ts';
import { actorSchema } from '@/domain/audit.ts';
import { managerNames } from '@/domain/catalog.ts';
import { Grant, secretDeliveryStates } from '@/domain/credential-grants.ts';
import { executionApprovers } from '@/domain/execution-approvers.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import { approvalRequest, retiredStates, undispatchedStates } from '@/domain/execution-state-groups.ts';
import type { ExecutionState } from '@/domain/execution-states.ts';
import { executionStates } from '@/domain/execution-states.ts';
import { githubJobKinds } from '@/domain/github-run-state.ts';
import { outcomes } from '@/domain/publication-outcomes.ts';
import type { RecoveryAction } from '@/domain/recovery-actions.ts';
import { parseRecoveryAction, recoveryActions } from '@/domain/recovery-actions.ts';
import { gateFindings, releaseGate } from '@/domain/release-gates.ts';
import { operationName } from '@/domain/release-operation.ts';
import { plannedGroup, releaseSetRequest } from '@/domain/release-set-request.ts';
import { startOriginSchema } from '@/domain/release-start.ts';
import { preparationResultFields } from '@/domain/setup-terms.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import {
	workflowBeginPlannedEditView,
	workflowBeginPreparationPlanView,
	workflowBeginReleaseReferenceView,
	workflowBeginResolvedInputView,
} from '@/domain/workflow-begin-views.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { looseStruct, mutableArray, mutableRecord, mutableStruct } from '@/kernel/schema/structs.ts';

export const recoveryActionLabels: Record<RecoveryAction, string> = {
	retry: 'Retry',
	reconcile: 'Reconcile with GitHub',
	redispatch: 'Release with the current workflow',
};

export const tones = ['ok', 'active', 'waiting', 'warn', 'error', 'neutral'] as const;
export type Tone = (typeof tones)[number];

export const executionTone = {
	pending: 'waiting',
	'awaiting-approval': 'warn',
	blocked: 'warn',
	ready: 'active',
	dispatching: 'active',
	running: 'active',
	verifying: 'waiting',
	succeeded: 'ok',
	failed: 'error',
	cancelled: 'error',
	uncertain: 'warn',
} as const satisfies Record<ExecutionState, Tone>;

export const publicationOutcomes = [...outcomes, 'rate-limited'] as const;
export type PublicationOutcome = (typeof publicationOutcomes)[number];

export const publicationTone = {
	waiting: 'waiting',
	pending: 'waiting',
	'rate-limited': 'waiting',
	succeeded: 'ok',
	failed: 'error',
	cancelled: 'error',
	uncertain: 'warn',
	skipped: 'neutral',
} as const satisfies Record<PublicationOutcome | 'waiting', Tone>;

export interface Status {
	tone: Tone;
	label: string;
	detail?: string;
}

export type { ExecutionState, RecoveryAction };
export {
	approvalRequest,
	executionStates,
	parseRecoveryAction,
	recoveryActions,
	releaseSetRequest,
	retiredStates,
	undispatchedStates,
};

export const executionPublicationView = mutableStruct({
	id: Schema.String,
	name: Schema.String,
	manager: Schema.Literals(managerNames),
	version: Schema.String,
	outcome: Schema.Literals(publicationOutcomes),
});
export type ExecutionPublicationView = Decoded<typeof executionPublicationView>;

export const executionView = mutableStruct({
	id: executionIdentifier,
	repositoryId: Schema.Finite,
	repository: Schema.String,
	stream: streamNameSchema,
	operation: operationName,
	state: Schema.Literals(executionStates),
	version: Schema.optional(Schema.String),
	sourceSha: Schema.String,
	updatedAt: Schema.Finite,
	reason: Schema.optional(Schema.String),
	approvalRequest: Schema.optional(approvalRequest),
	approvedBy: Schema.optional(Schema.Literals(executionApprovers)),
	started: Schema.optional(mutableStruct({ via: startOriginSchema, force: Schema.optional(Schema.Literal(true)) })),
	gateFindings: Schema.optional(gateFindings),
	runId: Schema.optional(Schema.Finite),
	runUrl: Schema.optional(Schema.String),
	releaseUrl: Schema.optional(Schema.String),
	workflowFile: Schema.optional(Schema.String),
	preparationResult: Schema.optional(mutableStruct(preparationResultFields)),
	publications: mutableArray(executionPublicationView),
	requiredPublications: Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThanOrEqualTo(0)),
});
export type ExecutionView = Decoded<typeof executionView>;

export const workflowBeginView = mutableStruct({
	...executionView.fields,
	configurationWarnings: mutableArray(Schema.String),
	configurationWarningAnnotations: Schema.optional(
		mutableArray(mutableStruct({ file: Schema.String, message: Schema.String })),
	),
	publicationUrls: mutableRecord(Schema.String, Schema.String),
	publicationUrl: Schema.optional(Schema.String),
	plan: Schema.optional(workflowBeginPreparationPlanView),
	resolvedInputs: Schema.optional(mutableArray(workflowBeginResolvedInputView)),
	package: Schema.optional(mutableStruct({ id: Schema.String, manager: Schema.Literals(managerNames) })),
	draftRelease: Schema.optional(mutableStruct({ id: Schema.Finite, tag: Schema.String })),
	upstreamRelease: Schema.optional(workflowBeginReleaseReferenceView),
	force: Schema.Boolean,
});

export const hookUpdateReply = Schema.Union([
	mutableStruct({
		kind: Schema.Literal('preview'),
		sourceSha: Schema.String,
		upstreamRelease: workflowBeginReleaseReferenceView,
		edits: mutableArray(workflowBeginPlannedEditView),
	}),
	mutableStruct({ kind: Schema.Literal('pull-request'), url: Schema.String, head: Schema.String }),
]);
export type HookUpdateReply = Decoded<typeof hookUpdateReply>;

export const binaryLegStates = ['waiting', 'running', 'succeeded', 'failed', 'skipped'] as const;
export type BinaryLegState = (typeof binaryLegStates)[number];

export const binaryProgress = mutableStruct({
	legs: mutableArray(mutableStruct({
		build: Schema.String,
		target: Schema.String,
		job: Schema.String,
		state: Schema.Literals(binaryLegStates),
		kind: Schema.optional(Schema.Literals(githubJobKinds)),
		status: Schema.optional(Schema.String),
		conclusion: Schema.optional(Schema.NullOr(Schema.String)),
		startedAt: Schema.optional(Schema.String),
		completedAt: Schema.optional(Schema.String),
	})),
	assets: mutableArray(
		mutableStruct({ build: Schema.String, target: Schema.String, name: Schema.String, uploaded: Schema.Boolean }),
	),
});
export type BinaryProgress = Decoded<typeof binaryProgress>;

export type { PackageTagPage, PackageTagView } from '@/domain/package-tag-page.ts';
export { packageTagOutcomes, packageTagPage, packageTagView } from '@/domain/package-tag-page.ts';

export const planReview = looseStruct({
	sourceSha: Schema.String,
	planId: Schema.String,
	version: Schema.optional(Schema.String),
	edits: mutableArray(mutableStruct({ path: Schema.String, before: Schema.String, after: Schema.String })),
	groups: Schema.optional(mutableArray(plannedGroup)),
	diagnostics: Schema.optional(mutableArray(Schema.String)),
	requiresPreparation: Schema.Boolean,
	starts: Schema.Boolean,
});
export type PlanReview = Decoded<typeof planReview>;

export const credentialVersionView = looseStruct({
	alias: Schema.String,
	version: Schema.Finite,
	keyId: Schema.String,
	active: Schema.Boolean,
	createdAt: Schema.Finite,
});
export const secretDeliveryView = looseStruct({
	grantId: Schema.String,
	version: Schema.Finite,
	state: Schema.Literals(secretDeliveryStates),
	updatedAt: Schema.Finite,
});
export const credentialsView = looseStruct({
	credentials: mutableArray(credentialVersionView),
	grants: mutableArray(Grant),
	deliveries: mutableArray(secretDeliveryView),
});
export type CredentialsView = Decoded<typeof credentialsView>;

export const approvalReadiness = looseStruct(approvalReadinessFields);
export const gateStates = ['passed', 'waiting', 'failed', 'absent'] as const;
export const gateView = mutableStruct({
	gate: releaseGate,
	state: Schema.Literals(gateStates),
	fact: Schema.String,
	detail: Schema.optional(Schema.String),
	skipped: Schema.optional(mutableStruct({ actor: actorSchema, at: Schema.Finite })),
});
export type GateView = Decoded<typeof gateView>;
export const gateTone = {
	passed: 'ok',
	waiting: 'waiting',
	failed: 'error',
	absent: 'neutral',
} as const satisfies Record<GateView['state'], Tone>;
export const streamGates = mutableStruct({
	stream: streamNameSchema,
	commit: Schema.String,
	version: Schema.optional(Schema.String),
	gates: mutableArray(gateView),
});
export type StreamGates = Decoded<typeof streamGates>;
export const securityChallenge = looseStruct({ id: Schema.String, options: Schema.Unknown });
export const securityProof = looseStruct({ proof: Schema.optional(Schema.String) });
export const acknowledged = looseStruct({ ok: Schema.Boolean });
