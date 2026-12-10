import type { Actor } from '@/domain/audit.ts';
import { formatActor } from '@/domain/audit.ts';
import { startApprover } from '@/domain/execution-approvers.ts';
import { inState, neverDispatched, reopened, withoutReason } from '@/release/domain/execution/execution.ts';
import type { Execution, ExecutionIn } from '@/release/domain/execution/types.ts';

type Publications = Execution['publications'];

function withoutRun(execution: Execution): Execution {
	return {
		...execution,
		supersededRuns: [...(execution.supersededRuns ?? []), ...(execution.runId ? [execution.runId] : [])],
		runId: undefined,
		runAttempt: undefined,
		github: undefined,
		workflowSha: undefined,
	};
}

export function readyForFreshRun(execution: Execution, workflow: Execution['workflow']): ExecutionIn<'ready'> {
	return inState({
		...withoutRun(execution),
		artifacts: execution.artifacts.filter(artifact => artifact.runId !== execution.runId),
		...(workflow ? { workflow } : {}),
		publications: reopened(execution.publications),
	}, 'ready');
}

export type RedispatchCause =
	| { kind: 'start-requested' }
	| { kind: 'forced-restart' }
	| { kind: 'retry-requested' }
	| { kind: 'automatic-retry'; attempt: number; failure: string };

export function redispatchCauseText(cause: RedispatchCause): string {
	switch (cause.kind) {
		case 'start-requested':
			return 'Start requested';
		case 'forced-restart':
			return 'Forced restart';
		case 'retry-requested':
			return 'Retry requested';
		case 'automatic-retry':
			return `Attempt ${cause.attempt}: ${cause.failure}; retrying open publications`;
	}
}

export type RedispatchTarget =
	| { kind: 'rerun-failed-jobs'; runAttempt: number }
	| { kind: 'new-run' };

export function redispatched(
	execution: Execution,
	publications: Publications,
	cause: RedispatchCause,
	target: RedispatchTarget,
): ExecutionIn<'uncertain'> | ExecutionIn<'ready'> {
	const reason = redispatchCauseText(cause);
	if (target.kind === 'rerun-failed-jobs') {
		return inState({
			...execution,
			github: undefined,
			runAttempt: target.runAttempt,
			reason: `${reason}; re-running the failed jobs`,
			publications,
		}, 'uncertain');
	}
	return inState({ ...withoutRun(execution), reason: `${reason}; dispatching a new run`, publications }, 'ready');
}

export function supersededBy(execution: Execution, newer: string): ExecutionIn<'cancelled'> {
	return inState({ ...execution, reason: `Superseded by ${newer}` }, 'cancelled');
}

export function cancelledBy(execution: Execution, actor: Actor): ExecutionIn<'cancelled'> {
	return { ...inState(execution, 'cancelled'), reason: `Cancelled by ${formatActor(actor)}`, cancelledBy: actor };
}

export function deferredForRateLimit(execution: Execution, runId: number, until: number): ExecutionIn<'ready'> {
	return inState({
		...withoutRun({ ...execution, runId }),
		notBefore: until,
		reason: `Registry rate limit until ${new Date(until).toISOString()}`,
		publications: execution.publications.map(publication =>
			publication.outcome === 'rate-limited' ? { ...publication, outcome: 'pending' } : publication
		),
	}, 'ready');
}

export function admittedToPublish(execution: Execution, approvedAt: number): Execution {
	return withoutReason(inState({ ...execution, approvedAt }, 'ready'));
}

export function withoutApprovalRequest(execution: Execution): Execution {
	if (execution.state !== 'awaiting-approval') return execution;
	const { approvalRequest: _approvalRequest, ...fields } = execution;
	return fields;
}

export function reopenedForApproval(execution: Execution): Execution {
	return withoutReason(inState({ ...execution, publications: reopened(execution.publications) }, 'awaiting-approval'));
}

export type ReleaseRestart =
	| { kind: 'unchanged' }
	| { kind: 'redispatch'; execution: Execution; publications: Publications }
	| { kind: 'fresh-run'; execution: Execution }
	| { kind: 'awaiting-approval'; execution: Execution };

export function restartedRelease(prior: Execution, request: Execution): ReleaseRestart {
	const force = request.started?.force === true;
	if (prior.state !== 'failed' && prior.state !== 'cancelled' && prior.state !== 'awaiting-approval') {
		return { kind: 'unchanged' };
	}
	if (prior.state === 'awaiting-approval' && !force) return { kind: 'unchanged' };
	const { approvalRequest: _approvalRequest, ...fields } = prior;
	const started: Execution = {
		...fields,
		approvedBy: startApprover,
		...(request.started ? { started: request.started } : {}),
		...(request.initiatedBy ? { initiatedBy: request.initiatedBy } : {}),
	};
	if (prior.state === 'awaiting-approval' || neverDispatched(prior)) {
		return { kind: 'awaiting-approval', execution: reopenedForApproval(started) };
	}
	if (!force) return { kind: 'unchanged' };
	if (!prior.workflow) return { kind: 'redispatch', execution: started, publications: reopened(prior.publications) };
	return {
		kind: 'fresh-run',
		execution: {
			...readyForFreshRun(started, prior.workflow),
			reason: `Dispatching ${prior.workflow.file} again for ${prior.sourceSha.slice(0, 12)}`,
		},
	};
}
