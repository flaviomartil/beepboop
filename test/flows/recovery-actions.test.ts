import { expect, test } from 'bun:test';
import { parseRecoveryAction, recoveryActions } from '@/contract/views.ts';

test('a recover form sends each recovery action it names and nothing for any other value', () => {
	expect(recoveryActions.map(parseRecoveryAction)).toEqual(['retry', 'reconcile', 'redispatch']);
	expect([undefined, '', 'rerun', 'constructor'].map(parseRecoveryAction)).toEqual([
		undefined,
		undefined,
		undefined,
		undefined,
	]);
});
