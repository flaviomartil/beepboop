import { dispatchingSince, inState } from '@/release/domain/execution/execution.ts';
import type { Execution, ExecutionCommonFields, ExecutionState } from '@/release/domain/execution/types.ts';

export type ExecutionChanges = Partial<ExecutionCommonFields> & { state?: ExecutionState };

export function inAnyState(execution: Execution, state: ExecutionState): Execution {
	return state === 'dispatching' ? dispatchingSince(execution, execution.updatedAt) : inState(execution, state);
}
