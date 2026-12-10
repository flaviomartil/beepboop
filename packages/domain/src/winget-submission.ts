import { Schema } from 'effect';
import { mutableRecord, mutableStruct } from '@/kernel/schema/structs.ts';

export interface WinGetPlan {
	id: string;
	repositoryId: number;
	repository: string;
	releaseId: number;
	tag: string;
	version: string;
	packageIdentifier: string;
	sourceSha: string;
	configurationSha: string;
	files: Record<string, string>;
	digest: string;
	releaseUrl: string;
}

export const winGetSubmissionStates = ['pending', 'open', 'merged', 'closed', 'failed'] as const;
export type WinGetSubmissionState = (typeof winGetSubmissionStates)[number];
const [pendingState, openState, mergedState, closedState, failedState] = winGetSubmissionStates;
export const openWinGetSubmissionStates = [pendingState, openState] as const;
const pullRequestWinGetSubmissionStates = [openState, mergedState, closedState] as const;
export type PullRequestWinGetSubmissionState = (typeof pullRequestWinGetSubmissionStates)[number];

export const winGetSubmissionCheckOutcomes = ['pending', 'failed', 'passed'] as const;
export type WinGetSubmissionCheckOutcome = (typeof winGetSubmissionCheckOutcomes)[number];
export const winGetSubmissionReviewOutcomes = ['changes-requested', 'awaiting-review'] as const;
export type WinGetSubmissionReviewOutcome = (typeof winGetSubmissionReviewOutcomes)[number];

export interface WinGetSubmissionPullRequest {
	number: number;
	url: string;
	head: string;
}
export interface PendingWinGetSubmission {
	plan: WinGetPlan;
	state: typeof pendingState;
	updatedAt: number;
}
export interface PullRequestWinGetSubmission extends WinGetSubmissionPullRequest {
	plan: WinGetPlan;
	state: PullRequestWinGetSubmissionState;
	checks?: WinGetSubmissionCheckOutcome;
	reviews?: WinGetSubmissionReviewOutcome;
	updatedAt: number;
}
export interface FailedWinGetSubmissionWithoutPullRequest {
	plan: WinGetPlan;
	state: typeof failedState;
	reason: string;
	updatedAt: number;
}
export interface FailedWinGetSubmissionWithPullRequest extends WinGetSubmissionPullRequest {
	plan: WinGetPlan;
	state: typeof failedState;
	reason: string;
	updatedAt: number;
}
export type FailedWinGetSubmission = FailedWinGetSubmissionWithoutPullRequest | FailedWinGetSubmissionWithPullRequest;
export type WinGetSubmission = PendingWinGetSubmission | PullRequestWinGetSubmission | FailedWinGetSubmission;

export const winGetPlanSchema: Schema.Codec<WinGetPlan, unknown> = mutableStruct({
	id: Schema.String,
	repositoryId: Schema.Finite,
	repository: Schema.String,
	releaseId: Schema.Finite,
	tag: Schema.String,
	version: Schema.String,
	packageIdentifier: Schema.String,
	sourceSha: Schema.String,
	configurationSha: Schema.String,
	files: mutableRecord(Schema.String, Schema.String),
	releaseUrl: Schema.String,
	digest: Schema.String,
});
const winGetSubmissionPullRequestFields = { number: Schema.Finite, url: Schema.String, head: Schema.String };
export const winGetSubmissionSchema: Schema.Codec<WinGetSubmission, unknown> = Schema.Union([
	mutableStruct({ plan: winGetPlanSchema, state: Schema.Literal(pendingState), updatedAt: Schema.Finite }),
	mutableStruct({
		plan: winGetPlanSchema,
		state: Schema.Literals(pullRequestWinGetSubmissionStates),
		...winGetSubmissionPullRequestFields,
		checks: Schema.optional(Schema.Literals(winGetSubmissionCheckOutcomes)),
		reviews: Schema.optional(Schema.Literals(winGetSubmissionReviewOutcomes)),
		updatedAt: Schema.Finite,
	}),
	mutableStruct({
		plan: winGetPlanSchema,
		state: Schema.Literal(failedState),
		...winGetSubmissionPullRequestFields,
		reason: Schema.String,
		updatedAt: Schema.Finite,
	}),
	mutableStruct({
		plan: winGetPlanSchema,
		state: Schema.Literal(failedState),
		reason: Schema.String,
		updatedAt: Schema.Finite,
	}),
]);
