import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { checkRunsSchema, commitSchema, commitStatusSchema, comparisonSchema } from '@/github/resources.ts';
import type { GitHubRequests } from '@/github/transport.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';

export type CommitComparison = Decoded<typeof comparisonSchema>;
export type GitHubCommit = Decoded<typeof commitSchema>;
export type CommitCheckRuns = Decoded<typeof checkRunsSchema>;
export type CombinedCommitStatus = Decoded<typeof commitStatusSchema>;

export function compareCommits(
	github: GitHubRequests,
	repository: string,
	base: string,
	head: string,
	token: string,
): Effect.Effect<CommitComparison, DomainError> {
	return github.read(comparisonSchema, `/repos/${repository}/compare/${base}...${head}`, token);
}

export function readCommitAtRef(
	github: GitHubRequests,
	repository: string,
	ref: string,
	token: string,
): Effect.Effect<GitHubCommit | undefined, DomainError> {
	return github.read(Schema.NullOr(commitSchema), `/repos/${repository}/commits/${encodeURIComponent(ref)}`, token)
		.pipe(Effect.map(found => found ?? undefined));
}

export function readExistingCommit(
	github: GitHubRequests,
	repository: string,
	sha: string,
	token: string,
): Effect.Effect<GitHubCommit, DomainError> {
	return github.read(commitSchema, `/repos/${repository}/commits/${sha}`, token);
}

export function listLatestCommitCheckRuns(
	github: GitHubRequests,
	repository: string,
	sha: string,
	token: string,
): Effect.Effect<CommitCheckRuns, DomainError> {
	return github.read(
		checkRunsSchema,
		`/repos/${repository}/commits/${sha}/check-runs?per_page=100&filter=latest`,
		token,
	);
}

export function readCombinedCommitStatus(
	github: GitHubRequests,
	repository: string,
	sha: string,
	token: string,
): Effect.Effect<CombinedCommitStatus, DomainError> {
	return github.read(commitStatusSchema, `/repos/${repository}/commits/${sha}/status`, token);
}
