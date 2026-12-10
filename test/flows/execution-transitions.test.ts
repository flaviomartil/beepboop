import { expect, test } from 'bun:test';
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import {
	admittedToPublish,
	cancelledBy,
	deferredForRateLimit,
	readyForFreshRun,
	redispatchCauseText,
	redispatched,
	reopenedForApproval,
	restartedRelease,
	supersededBy,
} from '@/release/domain/execution/transitions.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import type { GateOutcome } from '@/release/domain/gate-evaluation.ts';
import { commitGateFindings, mergedOutcomes } from '@/release/domain/gate-evaluation.ts';

const publication = {
	id: 'pkg:npm/widget',
	manager: 'npm',
	name: 'widget',
	version: '1.0.0',
	required: true,
	outcome: 'rate-limited',
	retryAfter: '2030-01-01T00:00:00.000Z',
};

function execution(fields: Record<string, unknown>): Execution {
	return decodeExecutionV1({
		id: 'e',
		repositoryId: 1,
		repository: 'octo/widget',
		stream: 'main',
		version: '1.0.0',
		configurationSha: 'configuration',
		sourceSha: 's'.repeat(40),
		trigger: { kind: 'release', version: '1.0.0', sourceSha: 's'.repeat(40) },
		configuration: {
			extends: [],
			managers: ['npm'],
			subscriptions: [],
			streams: {
				main: {
					required: [],
					versioning: 'workspace',
					concurrency: 'queue',
					prepare: { version: 'manual' },
					release: { approval: 'required' },
					workflows: {},
					credentials: [],
					channels: { stable: 'latest', prerelease: 'next' },
				},
			},
		},
		publications: [publication],
		operation: 'release',
		presetShas: {},
		dependencies: [],
		attempts: 1,
		artifacts: [{ id: 1, runId: 7, name: 'dist', digest: 'd', expiresAt: '2030-01-01T00:00:00Z' }],
		workflow: { file: 'release.yml', ref: 'main', required: true, inputs: {} },
		runId: 7,
		runAttempt: 2,
		createdAt: 1,
		updatedAt: 1,
		state: 'failed',
		reason: 'checks failed: test',
		...fields,
	});
}

test('a fresh run forgets the old run, its artifacts and its open publications', () => {
	const fresh = readyForFreshRun(execution({}), undefined);
	expect([fresh.state, fresh.runId, fresh.runAttempt, fresh.supersededRuns, fresh.artifacts]).toEqual([
		'ready',
		undefined,
		undefined,
		[7],
		[],
	]);
	expect(fresh.publications.map(entry => entry.outcome)).toEqual(['pending']);
});

test('a redispatch reruns the failed jobs of the same run or readies a new one', () => {
	const failed = execution({});
	const rerun = redispatched(
		failed,
		failed.publications,
		{ kind: 'retry-requested' },
		{ kind: 'rerun-failed-jobs', runAttempt: 3 },
	);
	expect([rerun.state, rerun.runId, rerun.runAttempt, rerun.reason]).toEqual([
		'uncertain',
		7,
		3,
		'Retry requested; re-running the failed jobs',
	]);
	const fresh = redispatched(failed, [], { kind: 'retry-requested' }, { kind: 'new-run' });
	expect([fresh.state, fresh.runId, fresh.supersededRuns, fresh.reason]).toEqual([
		'ready',
		undefined,
		[7],
		'Retry requested; dispatching a new run',
	]);
});

test('supersede, cancel, rate limit, admit and reopen each build a new execution', () => {
	const failed = execution({});
	expect([supersededBy(failed, 'newer').state, supersededBy(failed, 'newer').reason]).toEqual([
		'cancelled',
		'Superseded by newer',
	]);
	const cancelled = cancelledBy(failed, { kind: 'admin', subject: 'octo' });
	expect([cancelled.state, cancelled.cancelledBy, cancelled.reason]).toEqual([
		'cancelled',
		{ kind: 'admin', subject: 'octo' },
		'Cancelled by octo',
	]);
	const deferred = deferredForRateLimit(execution({ runId: 7 }), 8, 10_000);
	expect([deferred.state, deferred.notBefore, deferred.supersededRuns, deferred.runId]).toEqual([
		'ready',
		10_000,
		[8],
		undefined,
	]);
	expect(deferred.reason).toBe('Registry rate limit until 1970-01-01T00:00:10.000Z');
	expect(deferred.publications.map(entry => entry.outcome)).toEqual(['pending']);
	const admitted = admittedToPublish(execution({ state: 'awaiting-approval' }), 42);
	expect([admitted.state, admitted.approvedAt, admitted.reason]).toEqual(['ready', 42, undefined]);
	const reopened = reopenedForApproval(failed);
	expect([reopened.state, reopened.reason, reopened.publications.map(entry => entry.outcome)]).toEqual([
		'awaiting-approval',
		undefined,
		['pending'],
	]);
	expect(failed.state).toBe('failed');
});

test('a release restart decides between waiting, a fresh run, a redispatch and nothing', () => {
	const forced = execution({ started: { via: 'cli', actor: 'octo', force: true } });
	const plain = execution({ started: { via: 'cli', actor: 'octo' } });
	expect(restartedRelease(execution({ state: 'running' }), forced).kind).toBe('unchanged');
	expect(restartedRelease(execution({ state: 'awaiting-approval' }), plain).kind).toBe('unchanged');
	expect(restartedRelease(execution({}), plain).kind).toBe('unchanged');
	const fresh = restartedRelease(execution({}), forced);
	expect(fresh.kind === 'fresh-run' && [fresh.execution.state, fresh.execution.approvedBy, fresh.execution.reason])
		.toEqual(['ready', 'start', `Dispatching release.yml again for ${'s'.repeat(12)}`]);
	const managed = restartedRelease(execution({ workflow: undefined }), forced);
	expect(managed.kind).toBe('redispatch');
	const waiting = restartedRelease(execution({ attempts: 0 }), plain);
	expect(waiting.kind === 'awaiting-approval' && [waiting.execution.state, waiting.execution.approvedBy]).toEqual([
		'awaiting-approval',
		'start',
	]);
});

test('commit gate findings keep skipped gates out and name what they skipped', () => {
	const outcomes: GateOutcome[] = [
		{ gate: { kind: 'check', name: 'test' }, state: 'failed', fact: 'failure' },
		{ gate: { kind: 'check', name: 'lint' }, state: 'failed', fact: 'cancelled' },
		{ gate: { kind: 'check', name: 'build' }, state: 'waiting', fact: 'running' },
		{ gate: { kind: 'signature' }, state: 'failed', fact: 'unverified' },
		{ gate: { kind: 'status' }, state: 'waiting', fact: 'pending' },
	];
	const skip = { gate: { kind: 'signature' as const }, actor: { kind: 'admin' as const, subject: 'octo' }, at: 1 };
	const metadata = { gate: { kind: 'metadata' as const }, actor: { kind: 'admin' as const, subject: 'octo' }, at: 1 };
	expect(
		commitGateFindings(
			{ manifest: ['widget lacks a version'], truncated: true, runs: 5, outcomes },
			[skip, metadata],
			true,
		),
	)
		.toEqual({
			failed: [
				{ kind: 'manifest-problem', problem: 'widget lacks a version' },
				{ kind: 'too-many-check-runs' },
				{ kind: 'checks-failed', checks: ['test', 'lint (cancelled)'] },
			],
			pending: [
				{ kind: 'checks-running', checks: ['build'] },
				{ kind: 'commit-status', state: 'pending', waiting: true },
			],
			skipped: ['commit signature unverified, skipped by octo', 'package metadata incomplete, skipped by octo'],
		});
	expect(commitGateFindings({ manifest: [], truncated: false, runs: 0, outcomes: [] }, [], false).pending).toEqual([
		{ kind: 'no-checks-yet' },
	]);
	expect(
		commitGateFindings(
			{
				manifest: [],
				truncated: false,
				runs: 1,
				outcomes: [{ gate: { kind: 'status' }, state: 'failed', fact: 'error' }],
			},
			[],
			false,
		),
	).toEqual({
		failed: [{ kind: 'commit-status', state: 'error', waiting: false }],
		pending: [{ kind: 'no-verification-check-yet' }],
		skipped: [],
	});
	const building: GateOutcome = { gate: { kind: 'check', name: 'build' }, state: 'waiting', fact: 'running' };
	const broken: GateOutcome = { ...building, state: 'failed', fact: 'failure' };
	expect(mergedOutcomes([building, broken, building])).toEqual([broken]);
});

test('a redispatch names its cause in the execution reason', () => {
	expect([
		redispatchCauseText({ kind: 'start-requested' }),
		redispatchCauseText({ kind: 'forced-restart' }),
		redispatchCauseText({ kind: 'retry-requested' }),
		redispatchCauseText({ kind: 'automatic-retry', attempt: 2, failure: 'test failed' }),
	]).toEqual([
		'Start requested',
		'Forced restart',
		'Retry requested',
		'Attempt 2: test failed; retrying open publications',
	]);
	const retried = redispatched(
		execution({}),
		[],
		{ kind: 'automatic-retry', attempt: 2, failure: 'test failed' },
		{ kind: 'new-run' },
	);
	expect(retried.reason).toBe('Attempt 2: test failed; retrying open publications; dispatching a new run');
});
