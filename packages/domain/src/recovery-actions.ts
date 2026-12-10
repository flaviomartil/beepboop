export const recoveryActions = ['retry', 'reconcile', 'redispatch'] as const;
export type RecoveryAction = (typeof recoveryActions)[number];
export function parseRecoveryAction(value: string | undefined): RecoveryAction | undefined {
	return recoveryActions.find(action => action === value);
}
