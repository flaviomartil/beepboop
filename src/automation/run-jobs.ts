import { Effect } from 'effect';
import type { RepositoryGateway } from '@/github/repository-gateway.ts';
import type { GitHubWorkflowRun } from '@/github/resources.ts';
import type { RunJob } from '@/github/run-state.ts';
import { listWorkflowRunAttemptJobs } from '@/github/workflow-run-resources.ts';

export const runJobs = Effect.fnUntraced(function*(
	gateway: RepositoryGateway,
	repository: string,
	run: Pick<GitHubWorkflowRun, 'id' | 'run_attempt'>,
	token: string,
) {
	const jobs: RunJob[] = [];
	for (let page = 1;; page++) {
		const listed = yield* listWorkflowRunAttemptJobs(gateway, repository, run, page, token);
		jobs.push(...listed.jobs);
		if (!listed.jobs.length || jobs.length >= listed.total_count) return jobs;
	}
});
