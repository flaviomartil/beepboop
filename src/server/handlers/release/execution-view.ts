import { versionLandingOfPreparationResult } from '@/domain/preparation-result.ts';
import { githubHref } from '@/publication/domain/links.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { requiredPublications } from '@/release/domain/execution-facts.ts';

export function executionViewOf(execution: Execution) {
	const tag = execution.state === 'succeeded'
		? execution.release?.tag ?? execution.draftRelease?.tag
		: undefined;
	const result = execution.preparation?.result;
	return {
		id: execution.id,
		repositoryId: execution.repositoryId,
		repository: execution.repository,
		stream: execution.stream,
		operation: execution.operation,
		state: execution.state,
		version: execution.version,
		sourceSha: execution.sourceSha,
		updatedAt: execution.updatedAt,
		reason: execution.reason,
		approvalRequest: execution.approvalRequest,
		approvedBy: execution.approvedBy,
		started: execution.started && { via: execution.started.via, force: execution.started.force },
		gateFindings: execution.gateFindings,
		runId: execution.runId,
		runUrl: execution.runId === undefined
			? undefined
			: githubHref(execution.repository, 'actions', 'runs', String(execution.runId)),
		releaseUrl: tag === undefined ? undefined : githubHref(execution.repository, 'releases', 'tag', tag),
		workflowFile: execution.workflow?.file,
		preparationResult: result && {
			kind: versionLandingOfPreparationResult[result.kind],
			url: result.url,
			head: result.head,
		},
		publications: execution.publications.map(({ id, name, manager, version, outcome }) => ({
			id,
			name,
			manager,
			version,
			outcome,
		})),
		requiredPublications: requiredPublications(execution).length,
	};
}

export function executionViewsOf(executions: readonly Execution[]) {
	return executions.map(executionViewOf);
}
