import { expect, test } from 'bun:test';
import {
	buildState,
	executionLookState,
	inventoryState,
	packageTagState,
	publicationLookState,
} from '@/cli/render/states.ts';
import type { BinaryProgress } from '@/contract/views.ts';
import { executionStates, executionTone, publicationTone } from '@/contract/views.ts';

const leg: BinaryProgress['legs'][number] = { build: 'cli', target: 'linux-x64', job: 'build', state: 'running' };

test('the CLI shows every execution state with the tone the dashboard gives it', () => {
	expect(executionStates.map(state => [state, executionTone[state], executionLookState(state)])).toEqual([
		['pending', 'waiting', 'waiting'],
		['awaiting-approval', 'warn', 'attention'],
		['blocked', 'warn', 'attention'],
		['ready', 'active', 'waiting'],
		['dispatching', 'active', 'waiting'],
		['running', 'active', 'waiting'],
		['verifying', 'waiting', 'waiting'],
		['succeeded', 'ok', 'published'],
		['failed', 'error', 'failed'],
		['cancelled', 'error', 'failed'],
		['uncertain', 'warn', 'attention'],
	]);
});

test('the CLI shows every publication outcome with the tone the dashboard gives it', () => {
	const outcomes = [
		'waiting',
		'pending',
		'rate-limited',
		'succeeded',
		'failed',
		'cancelled',
		'uncertain',
		'skipped',
	] as const;
	expect(outcomes.map(outcome => [outcome, publicationTone[outcome], publicationLookState(outcome)])).toEqual([
		['waiting', 'waiting', 'waiting'],
		['pending', 'waiting', 'waiting'],
		['rate-limited', 'waiting', 'waiting'],
		['succeeded', 'ok', 'published'],
		['failed', 'error', 'failed'],
		['cancelled', 'error', 'failed'],
		['uncertain', 'warn', 'attention'],
		['skipped', 'neutral', 'skipped'],
	]);
	expect(buildState({ ...leg, kind: 'cancelled' })).toBe('failed');
});

test('an unknown build waits until GitHub completes it', () => {
	expect(buildState({ ...leg, kind: 'unknown', status: 'in_progress' })).toBe('waiting');
	expect(buildState({ ...leg, kind: 'unknown', status: 'completed' })).toBe('failed');
	expect(buildState({ ...leg, kind: 'neutral' })).toBe('skipped');
});

test('a build without a GitHub job kind takes its state from the leg', () => {
	expect(buildState(leg)).toBe('waiting');
	expect(buildState({ ...leg, state: 'succeeded' })).toBe('published');
	expect(buildState({ ...leg, state: 'failed' })).toBe('failed');
	expect(buildState({ ...leg, state: 'skipped' })).toBe('skipped');
});

test('inventory outcomes map to states, and an unchecked package is skipped', () => {
	expect(inventoryState(undefined)).toBe('skipped');
	expect(inventoryState('unchecked')).toBe('skipped');
	expect(inventoryState('failed')).toBe('skipped');
	expect(inventoryState('missing')).toBe('waiting');
	expect(inventoryState('published')).toBe('published');
	expect(packageTagState('conflict')).toBe('failed');
});
