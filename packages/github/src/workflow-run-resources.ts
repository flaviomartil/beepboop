import type { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { GitHubWorkflowRun } from '@/github/resources.ts';
import { dispatchSchema, workflowJobsSchema, workflowRunSchema, workflowRunsSchema } from '@/github/resources.ts';
import type { GitHubRequests } from '@/github/transport.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';

export type WorkflowRunList = Decoded<typeof workflowRunsSchema>;
export type WorkflowRunJobPage = Decoded<typeof workflowJobsSchema>;
export type WorkflowDispatchReceipt = Decoded<typeof dispatchSchema>;

export interface WorkflowDispatchRequest {
	readonly ref: string | undefined;
	readonly inputs: Record<string, string>;
}

export function readWorkflowRunById(
	github: GitHubRequests,
	repository: string,
	runId: number,
	token: string,
): Effect.Effect<GitHubWorkflowRun, DomainError> {
	return github.read(workflowRunSchema, `/repos/${repository}/actions/runs/${runId}`, token);
}

export function listWorkflowRunsForCommit(
	github: GitHubRequests,
	repository: string,
	headSha: string,
	token: string,
	page?: number,
): Effect.Effect<WorkflowRunList, DomainError> {
	const pageQuery = page === undefined ? '' : `&page=${page}`;
	return github.read(
		workflowRunsSchema,
		`/repos/${repository}/actions/runs?head_sha=${headSha}&per_page=100${pageQuery}`,
		token,
	);
}

export function listWorkflowDispatchRuns(
	github: GitHubRequests,
	repository: string,
	workflowFile: string,
	token: string,
): Effect.Effect<WorkflowRunList, DomainError> {
	return github.read(
		workflowRunsSchema,
		`/repos/${repository}/actions/workflows/${workflowFile}/runs?event=workflow_dispatch&per_page=100`,
		token,
	);
}

export function dispatchWorkflowRun(
	github: GitHubRequests,
	repository: string,
	workflowFile: string,
	token: string,
	request: WorkflowDispatchRequest,
): Effect.Effect<WorkflowDispatchReceipt, DomainError> {
	return github.read(
		dispatchSchema,
		`/repos/${repository}/actions/workflows/${workflowFile}/dispatches`,
		token,
		'POST',
		request,
	);
}

export function cancelWorkflowRun(
	github: GitHubRequests,
	repository: string,
	runId: number,
	token: string,
): Effect.Effect<unknown, DomainError> {
	return github.call(`/repos/${repository}/actions/runs/${runId}/cancel`, token, 'POST');
}

export function rerunFailedWorkflowRunJobs(
	github: GitHubRequests,
	repository: string,
	runId: number,
	token: string,
): Effect.Effect<unknown, DomainError> {
	return github.call(`/repos/${repository}/actions/runs/${runId}/rerun-failed-jobs`, token, 'POST');
}

export function listWorkflowRunAttemptJobs(
	github: GitHubRequests,
	repository: string,
	run: { readonly id: number; readonly run_attempt: number },
	page: number,
	token: string,
): Effect.Effect<WorkflowRunJobPage, DomainError> {
	return github.read(
		workflowJobsSchema,
		`/repos/${repository}/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100&page=${page}`,
		token,
	);
}
