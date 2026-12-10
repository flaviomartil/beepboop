import { Result, Schema } from 'effect';
import type { Parsed } from '@/domain/parsing/schema-result.ts';
import { record } from '@/domain/parsing/schema-result.ts';
import type {
	FailedWinGetSubmission,
	PullRequestWinGetSubmission,
	WinGetPlan,
	WinGetSubmission,
	WinGetSubmissionCheckOutcome,
	WinGetSubmissionPullRequest,
	WinGetSubmissionReviewOutcome,
} from '@/domain/winget-submission.ts';
import {
	openWinGetSubmissionStates,
	winGetPlanSchema,
	winGetSubmissionCheckOutcomes,
	winGetSubmissionReviewOutcomes,
	winGetSubmissionSchema,
	winGetSubmissionStates,
} from '@/domain/winget-submission.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { decodeSync, mutableStruct } from '@/kernel/schema/structs.ts';

const [pendingState, openState, mergedState, closedState, failedState] = winGetSubmissionStates;

const legacyWinGetSubmissionReviewLabels = ['Changes requested', 'Awaiting review'] as const;
type LegacyWinGetSubmissionReviewLabel = (typeof legacyWinGetSubmissionReviewLabels)[number];

export interface WinGetRelease {
	id: number;
	tag: string;
	name: string;
	publishedAt: number;
}

export interface WinGetPullRequestSnapshot {
	number: number;
	html_url: string;
	head: { sha: string };
	merged_at?: unknown;
	state?: unknown;
}
export interface WinGetCommitCheckRuns {
	total_count: number;
	check_runs: readonly { status: string; conclusion: string | null }[];
}
export interface WinGetCommitStatus {
	state: string;
	total_count: number;
}
export interface WinGetPullRequestReview {
	state?: unknown;
	user?: unknown;
}

const storedWinGetSubmissionSchema = mutableStruct({
	plan: winGetPlanSchema,
	state: Schema.Literals(winGetSubmissionStates),
	number: Schema.optional(Schema.Finite),
	url: Schema.optional(Schema.String),
	head: Schema.optional(Schema.String),
	checks: Schema.optional(Schema.Literals(winGetSubmissionCheckOutcomes)),
	reviews: Schema.optional(
		Schema.Literals([...winGetSubmissionReviewOutcomes, ...legacyWinGetSubmissionReviewLabels]),
	),
	reason: Schema.optional(Schema.String),
	updatedAt: Schema.Finite,
});
type StoredWinGetSubmission = Decoded<typeof storedWinGetSubmissionSchema>;
const storedWinGetSubmissionDocument = Schema.fromJsonString(storedWinGetSubmissionSchema);

function currentWinGetSubmissionReviewOutcome(
	stored: WinGetSubmissionReviewOutcome | LegacyWinGetSubmissionReviewLabel,
): WinGetSubmissionReviewOutcome {
	return stored === 'Changes requested'
		? 'changes-requested'
		: stored === 'Awaiting review'
		? 'awaiting-review'
		: stored;
}

function currentWinGetSubmissionFields(stored: StoredWinGetSubmission): unknown {
	const { plan, state, number, url, head, checks, reviews, reason, updatedAt } = stored;
	if (state === pendingState) return { plan, state, updatedAt };
	if (state === failedState) {
		return number !== undefined && url !== undefined && head !== undefined
			? { plan, state, number, url, head, reason, updatedAt }
			: { plan, state, reason, updatedAt };
	}
	return {
		plan,
		state,
		number,
		url,
		head,
		...(checks === undefined ? {} : { checks }),
		...(reviews === undefined ? {} : { reviews: currentWinGetSubmissionReviewOutcome(reviews) }),
		updatedAt,
	};
}

export function parseSubmission(document: string): WinGetSubmission {
	return decodeSync(
		winGetSubmissionSchema,
		currentWinGetSubmissionFields(decodeSync(storedWinGetSubmissionDocument, document)),
	);
}

export function submissionBranch(plan: WinGetPlan): string {
	return `winget/${plan.packageIdentifier}/${plan.version}/${plan.digest.slice(0, 16)}`;
}

export function winGetSubmissionId(repositoryId: number, releaseId: number): string {
	return `${repositoryId}:${releaseId}`;
}

export function winGetSubmissionRetryable(submission: WinGetSubmission): boolean {
	return submission.state === failedState || submission.state === pendingState;
}

export function winGetSubmissionOpen(submission: WinGetSubmission): boolean {
	return openWinGetSubmissionStates.some(state => state === submission.state);
}

export function winGetSubmissionPullRequest(submission: WinGetSubmission): WinGetSubmissionPullRequest | undefined {
	return 'number' in submission ? { number: submission.number, url: submission.url, head: submission.head } : undefined;
}

export function failedWinGetSubmission(
	attempted: WinGetSubmission,
	reason: string,
	updatedAt: number,
): FailedWinGetSubmission {
	const pullRequest = winGetSubmissionPullRequest(attempted);
	return pullRequest
		? { plan: attempted.plan, state: failedState, ...pullRequest, reason, updatedAt }
		: { plan: attempted.plan, state: failedState, reason, updatedAt };
}

export function winGetSubmissionFromPullRequest(
	plan: WinGetPlan,
	pullRequest: WinGetPullRequestSnapshot,
	updatedAt: number,
): PullRequestWinGetSubmission {
	return {
		plan,
		number: pullRequest.number,
		url: pullRequest.html_url,
		head: pullRequest.head.sha,
		state: pullRequest.merged_at ? mergedState : pullRequest.state === 'closed' ? closedState : openState,
		updatedAt,
	};
}

const passingCheckRunConclusions = ['success', 'neutral', 'skipped'];

export function winGetSubmissionCheckOutcomeOfCommit(
	checkRuns: WinGetCommitCheckRuns,
	commitStatus: WinGetCommitStatus,
): WinGetSubmissionCheckOutcome {
	const runs = checkRuns.check_runs;
	if (checkRuns.total_count > 100 || commitStatus.state === 'pending' && commitStatus.total_count > 0) return 'pending';
	if (commitStatus.state === 'failure' || commitStatus.state === 'error') return 'failed';
	if (runs.some(run => run.status !== 'completed')) return 'pending';
	if (runs.some(run => !passingCheckRunConclusions.some(conclusion => conclusion === run.conclusion))) return 'failed';
	return runs.length || commitStatus.state === 'success' && commitStatus.total_count > 0 ? 'passed' : 'pending';
}

const decidingReviewStates = ['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'];

export function winGetSubmissionReviewOutcomeOfPullRequestReviews(
	reviews: readonly WinGetPullRequestReview[],
): Parsed<WinGetSubmissionReviewOutcome> {
	const decidingReviews = reviews.filter(review => decidingReviewStates.some(state => state === review.state));
	return Result.all(
		decidingReviews.map(review =>
			record(review.user).pipe(Result.map((user): [string, string] => [String(user.login), String(review.state)]))
		),
	).pipe(
		Result.map(latestReviewStateByReviewer =>
			[...new Map(latestReviewStateByReviewer).values()].includes('CHANGES_REQUESTED')
				? 'changes-requested'
				: 'awaiting-review'
		),
	);
}
