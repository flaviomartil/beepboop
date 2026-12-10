import { Schema } from 'effect';
import type { ExecutionState } from '@/domain/execution-states.ts';
import { storedActor } from '@/domain/stored-actor.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';

export const settledStates: readonly ExecutionState[] = ['succeeded', 'failed', 'cancelled'];
export const retiredStates: readonly ExecutionState[] = ['failed', 'cancelled'];
export const runningStates: readonly ExecutionState[] = ['dispatching', 'running', 'uncertain'];
export const activeStates: readonly ExecutionState[] = ['running', 'ready', 'dispatching', 'verifying'];
export const unfinishedStates: readonly ExecutionState[] = [
	'pending',
	'ready',
	'dispatching',
	'running',
	'verifying',
	'awaiting-approval',
];
export const statesWaitingForDispatch: readonly ExecutionState[] = ['pending', 'ready'];
export const statesNeedingAttention: readonly ExecutionState[] = ['blocked', 'failed', 'cancelled', 'uncertain'];
export const statesShowingTheGitHubRunLabel: readonly ExecutionState[] = ['running', 'blocked', 'uncertain', 'failed'];
export const statesClearingAnUnchangedReason: readonly ExecutionState[] = ['running', 'succeeded'];
export const undispatchedStates: readonly ExecutionState[] = ['pending', 'ready', 'dispatching'];
export const inFlightStates: readonly ExecutionState[] = ['pending', 'ready', 'dispatching', 'running', 'verifying'];
export const stoppedStates: readonly ExecutionState[] = ['failed', 'blocked', 'cancelled'];
export const statesAfterDispatch: readonly ExecutionState[] = [...runningStates, 'verifying', 'succeeded'];
export const statesAfterApproval: readonly ExecutionState[] = [
	'ready',
	'dispatching',
	'running',
	'verifying',
	'succeeded',
];
export const statesAwaitingTheDispatchedWorkflowRun: readonly ExecutionState[] = ['dispatching', 'uncertain'];
export const statesThatCanRegisterAWorkflowRun: readonly ExecutionState[] = [
	'pending',
	'ready',
	'dispatching',
	'uncertain',
	'running',
];
export const statesWaitingOnReleaseGates: readonly ExecutionState[] = ['pending', 'blocked', 'awaiting-approval'];
export const statesThatANewerReleaseSupersedes: readonly ExecutionState[] = [
	'awaiting-approval',
	'blocked',
	'pending',
	'ready',
	'failed',
];
export const statesTakingACheckChoice: readonly ExecutionState[] = ['failed', 'awaiting-approval'];

export const approvalRequest = mutableStruct({ actor: storedActor, sourceSha: Schema.String });
