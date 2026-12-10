import { retiredStates } from '@/domain/execution-state-groups.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import type { PublishWhen } from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import { approvedByMerge, approvedByStart } from '@/release/domain/execution/execution.ts';
import type { Execution, ReleaseStarted, Stream } from '@/release/domain/execution/types.ts';

export interface PushReleaseApprovalFacts {
	readonly startedPreparation: ReleaseStarted | undefined;
	readonly mergedVersionPr: boolean;
	readonly preparedCommitStillHoldsTheRelease: boolean;
	readonly publishWhen: PublishWhen;
}

export function releaseExecutionApprovedByThePush(execution: Execution, facts: PushReleaseApprovalFacts): Execution {
	if (!facts.preparedCommitStillHoldsTheRelease) return execution;
	if (facts.startedPreparation) return approvedByStart(execution, facts.startedPreparation);
	return facts.mergedVersionPr && facts.publishWhen === 'version-pr-merged' ? approvedByMerge(execution) : execution;
}

export function releaseExecutionApprovedForThePreparedTag(
	execution: Execution,
	facts: Omit<PushReleaseApprovalFacts, 'preparedCommitStillHoldsTheRelease'>,
): Execution {
	if (facts.startedPreparation) {
		return { ...approvedByStart(execution, facts.startedPreparation), initiatedBy: facts.startedPreparation.actor };
	}
	return facts.mergedVersionPr && facts.publishWhen === 'version-pr-merged' ? approvedByMerge(execution) : execution;
}

export function preparedCommitHasARetiredReleaseExecution(
	releaseExecutions: readonly Execution[],
	preparedCommit: string | undefined,
): boolean {
	return releaseExecutions.some(releaseExecution =>
		releaseExecution.sourceSha === preparedCommit && retiredStates.includes(releaseExecution.state)
	);
}

export function releaseExecutionsThatMayHoldTheVersionCommit(
	releaseExecutions: readonly Execution[],
	streamName: StreamName,
	stream: Stream,
): Execution[] {
	return releaseExecutions.filter(releaseExecution =>
		!retiredStates.includes(releaseExecution.state)
		&& structurallyEqual(releaseExecution.configuration.streams[streamName], stream)
	);
}

export function registriesHaveNotAnsweredDiagnostic(streamName: StreamName, packageIds: readonly string[]): Diagnostic {
	return {
		code: 'release-unchecked',
		severity: 'warning',
		subject: { kind: 'stream', name: streamName },
		message: `Beepboop starts no release of stream ${streamName} until its registries answer for ${
			packageIds.join(', ')
		}. The next push or discovery asks again.`,
	};
}
