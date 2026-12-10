import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { sha256Hex } from '@/kernel/crypto/sha256.ts';
import type { ExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import { executionId, subscriptionIssueId } from '@/release/domain/identity-keys.ts';

const sha = 'a'.repeat(40);

test.each<[string, ExecutionTrigger]>([
	[`plan:${'p'.repeat(64)}`, { kind: 'plan', planId: 'p'.repeat(64) }],
	[`release:1.2.3:${sha}`, { kind: 'release', version: '1.2.3', sourceSha: sha }],
	['observed:9001', { kind: 'observed', runId: 9001 }],
	[`backfill:parent:${sha}`, { kind: 'backfill', parentId: 'parent', sourceSha: sha }],
	['schedule:1700000000000', { kind: 'schedule', tick: 1_700_000_000_000 }],
	[`release-set:prep:${sha}`, { kind: 'release-set', preparationId: 'prep', sourceSha: sha }],
	['downstream:release:1:main:c:s:1.0.0', {
		kind: 'subscription',
		subscriptionId: 'downstream',
		eventId: 'release:1:main:c:s:1.0.0',
	}],
	['release:1', { kind: 'legacy', key: 'release:1' }],
	['observed:push:1', { kind: 'legacy', key: 'observed:push:1' }],
	['observed:007', { kind: 'legacy', key: 'observed:007' }],
	['manual-run', { kind: 'legacy', key: 'manual-run' }],
])('the stored event ID %p parses into a trigger that encodes back to it', (key, trigger) => {
	expect(parseExecutionTrigger(key)).toEqual(trigger);
	expect(executionTriggerKey(trigger)).toBe(key);
});

test('execution IDs hash the same key as the stored event ID they replace', async () => {
	const legacy = (key: string) => sha256Hex(JSON.stringify([1, 'main', 'build', key]));
	for (const key of ['observed:9001', `release:1.2.3:${sha}`, 'manual-run']) {
		expect(await Effect.runPromise(executionId(1, defaultStreamName, 'build', parseExecutionTrigger(key)))).toBe<
			string
		>(
			await legacy(key),
		);
	}
	expect(await Effect.runPromise(subscriptionIssueId(1, 'downstream', 'event'))).toBe(
		await sha256Hex(JSON.stringify([1, 'downstream', 'issue', 'package:event'])),
	);
});
