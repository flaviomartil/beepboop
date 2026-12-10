import { Schema } from 'effect';
import { workflowEventNames } from '@/github/events.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

const unknownGitHubValue = Schema.String.pipe(Schema.brand('UnknownGitHubValue'));
export type UnknownGitHubValue = typeof unknownGitHubValue.Type;

function knownOrUnknown<const Known extends readonly [string, ...string[]]>(known: Known) {
	return Schema.Union([Schema.Literals(known), unknownGitHubValue]);
}

export const githubRunStatuses = ['requested', 'in_progress', 'completed', 'queued', 'pending', 'waiting'] as const;
export const githubRunStatus = knownOrUnknown(githubRunStatuses);
export type GitHubRunStatus = typeof githubRunStatus.Type;

export const githubRunConclusions = [
	'success',
	'failure',
	'neutral',
	'cancelled',
	'skipped',
	'timed_out',
	'action_required',
	'stale',
	'startup_failure',
] as const;
export const githubRunConclusion = knownOrUnknown(githubRunConclusions);
export type GitHubRunConclusion = typeof githubRunConclusion.Type;

export const githubWorkflowRunActions = ['requested', 'in_progress', 'completed'] as const;
export const githubWorkflowRunAction = knownOrUnknown(githubWorkflowRunActions);
export type GitHubWorkflowRunAction = typeof githubWorkflowRunAction.Type;

export const githubRunEvent = knownOrUnknown(workflowEventNames);
export type GitHubRunEvent = typeof githubRunEvent.Type;

export function parseGitHubRunStatus(raw: string): GitHubRunStatus {
	return decodeSync(githubRunStatus, raw);
}

export function parseGitHubRunConclusion(raw: string): GitHubRunConclusion {
	return decodeSync(githubRunConclusion, raw);
}
