export const executionStates = [
	'pending',
	'awaiting-approval',
	'blocked',
	'ready',
	'dispatching',
	'running',
	'verifying',
	'succeeded',
	'failed',
	'cancelled',
	'uncertain',
] as const;
export type ExecutionState = (typeof executionStates)[number];
