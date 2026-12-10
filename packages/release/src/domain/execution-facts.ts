import { retiredStates, settledStates } from '@/domain/execution-state-groups.ts';
import { matchesPublication } from '@/domain/package-identity.ts';
import { rerunnable, stoppedByGates } from '@/domain/release-gates.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { defaultTagPolicy, semVer, tagFor } from '@/domain/version.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import { currentWorkflowRedispatchable } from '@/release/domain/execution/execution.ts';
import type { Execution, ReleaseReference } from '@/release/domain/execution/types.ts';

type TaggedExecution = Pick<Execution, 'release' | 'publications' | 'version' | 'workflow' | 'operation'>;

export function releaseTag(execution: TaggedExecution): string | undefined {
	const parsed = safeDecode(semVer, execution.version);
	return execution.release?.tag
		?? execution.publications.find(publication =>
			publication.manager === 'github-release' && publication.outcome === 'succeeded'
		)?.version
		?? (parsed.success && (execution.workflow?.refs || execution.operation === releaseOperation)
			? tagFor(execution.workflow?.refs ?? defaultTagPolicy, parsed.data)
			: undefined);
}

export function requiredPublications(
	execution: Pick<Execution, 'releaseSet' | 'configuration' | 'stream'>,
): readonly string[] {
	return execution.releaseSet?.mustPublish ?? execution.configuration.streams[execution.stream]?.mustPublish ?? [];
}

export function missingPublications(execution: Execution): readonly string[] {
	if (
		execution.state === 'awaiting-approval' || execution.state === 'verifying' || execution.state === 'cancelled'
		|| execution.operation === prepareOperation
	) return [];
	return requiredPublications(execution).filter(id =>
		!execution.publications.some(publication =>
			matchesPublication(id, publication) && publication.outcome === 'succeeded'
		)
	);
}

export interface ExecutionActions {
	readonly retryable: boolean;
	readonly checksStop: boolean;
	readonly rerunnable: boolean;
	readonly redispatchable: boolean;
	readonly reconcilable: boolean;
	readonly cancellable: boolean;
}

export function executionActions(execution: Execution): ExecutionActions {
	return {
		retryable: Boolean(execution.workflow) && retiredStates.includes(execution.state)
			&& !(execution.operation === prepareOperation && !execution.preparation),
		checksStop: execution.operation === releaseOperation && stoppedByGates(execution)
			&& (execution.state === 'awaiting-approval'
				|| (execution.state === 'failed' && execution.attempts === 0 && execution.approvedAt === undefined)),
		rerunnable: rerunnable(execution),
		redispatchable: currentWorkflowRedispatchable(execution),
		reconcilable: execution.state === 'uncertain',
		cancellable: !settledStates.includes(execution.state),
	};
}

export type PublishedRelease = ReleaseReference & { readonly tag: string; readonly releaseId: number };

export function backfillSource(execution: Pick<Execution, 'operation' | 'release'>): PublishedRelease | undefined {
	const { release } = execution;
	if (execution.operation !== releaseOperation || !release?.tag || release.releaseId === undefined) return undefined;
	return { ...release, tag: release.tag, releaseId: release.releaseId };
}
