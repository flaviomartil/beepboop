import { Effect } from 'effect';
import type { RunExpectation, RunIdentity } from '@/auth/actions-oidc.ts';
import type { ExecutionState } from '@/domain/execution-states.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';

export interface RunBinding {
	readonly state: ExecutionState;
	readonly repositoryId: number;
	readonly repository: string;
	readonly runId?: number | undefined;
	readonly runAttempt?: number | undefined;
	readonly workflowSha?: string | undefined;
}

export const WorkflowRunGuard = {
	require: Effect.fnUntraced(function*(
		binding: RunBinding,
		identity: RunIdentity,
		expectation: RunExpectation,
	): Effect.fn.Return<void, DomainError> {
		if (
			binding.state !== 'running' || binding.repositoryId !== identity.repositoryId
			|| (expectation._tag === 'SameRunAndName' && binding.repository !== identity.repository)
			|| binding.runId !== identity.runId || binding.runAttempt !== identity.runAttempt
			|| binding.workflowSha !== identity.workflowSha
		) return yield* precondition(expectation.mismatch);
	}),
};
