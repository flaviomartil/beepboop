import type { ExecutionState } from '@/domain/execution-states.ts';

export interface DispatchedExecution {
	readonly repositoryId: number;
	readonly state: ExecutionState;
	readonly runId?: number;
	readonly workflow?: { readonly file: string; readonly ref: string };
	readonly runTitle: string;
}
