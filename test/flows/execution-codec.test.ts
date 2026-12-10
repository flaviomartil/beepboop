import { expect, test } from 'bun:test';
import { packedRelease } from '@root/test/support/packed-release.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Schema } from 'effect';
import { decodeExecutionV1, executionSchema } from '@/release/adapters/codecs/execution-v1.ts';
import { dispatchingSince, inState } from '@/release/domain/execution/execution.ts';

let world: World;
eachWorld(created => {
	world = created;
});

test('stored execution documents decode and encode back to the same document', async () => {
	const { repository } = await packedRelease(world);
	const journal = await world.coordinator(repository).exportJournal();
	const documents = journal.filter(entry => entry.key.startsWith('execution:')).map(entry => entry.value);
	expect(documents.length).toBeGreaterThan(1);
	for (const document of documents) {
		const decoded = Schema.decodeUnknownSync(executionSchema)(document);
		expect(document).toEqual(decoded);
		expect(document).toEqual(Schema.encodeSync(executionSchema)(decoded));
	}
}, 30_000);

const plan = {
	version: '1.1.0',
	sourceSha: 's'.repeat(40),
	edits: [{ path: 'package.json', before: '{"version":"1.0.0"}', after: '{"version":"1.1.0"}' }],
	packages: [],
	diagnostics: [],
	requiresPreparation: false,
};
const tagged = { _tag: 'Release' as const, ...plan };
const pull = { url: 'https://github.com/octo/widget/pull/1', head: 'h'.repeat(40) };
const commit = { url: 'https://github.com/octo/widget/commit/c', head: 'c'.repeat(40) };

async function storedDocument(): Promise<Record<string, unknown>> {
	const { repository } = await packedRelease(world);
	const journal = await world.coordinator(repository).exportJournal();
	const [document] = journal.filter(entry => entry.key.startsWith('execution:')).map(entry => entry.value);
	if (typeof document !== 'object' || document === null) throw new Error('No stored execution');
	return Object.fromEntries(Object.entries(document).filter(([key]) => key !== 'preparation'));
}

test('stored executions with the old preparation keys decode into one preparation', async () => {
	const document = await storedDocument();
	const delegated = decodeExecutionV1({
		...document,
		plan,
		prepared: { edits: plan.edits, head: commit.head, result: { ...commit, kind: 'commit' } },
	});
	expect(delegated.preparation).toEqual({
		_tag: 'Delegated',
		plan: tagged,
		edits: plan.edits,
		head: commit.head,
		result: { kind: 'commit', ...commit },
	});
	expect(Object.keys(delegated)).not.toContain('prepared');
	expect(Object.keys(delegated)).not.toContain('plan');
	expect(decodeExecutionV1({ ...document, plan }).preparation).toEqual({ _tag: 'Delegated', plan: tagged });
	const managed = decodeExecutionV1({
		...document,
		managed: {
			kind: 'prepare',
			plan,
			branch: 'release/main/p',
			title: 'chore(release): prepare 1.1.0',
			body: 'Body',
			result: { ...pull, autoMerge: { method: 'squash', state: 'enabled' } },
		},
	});
	expect(managed.preparation).toEqual({
		_tag: 'Managed',
		plan: tagged,
		branch: 'release/main/p',
		title: 'chore(release): prepare 1.1.0',
		body: 'Body',
		result: { kind: 'pull-request', ...pull, autoMerge: { method: 'squash', state: 'enabled' } },
	});
	expect(Object.keys(managed)).not.toContain('managed');
	expect(decodeExecutionV1(document).preparation).toBeUndefined();
	expect(() => decodeExecutionV1({ ...document, prepared: { edits: plan.edits } })).toThrow(
		'Stored preparation has no plan',
	);
}, 30_000);

test('stored executions keep only the fields their state can have', async () => {
	const document = await storedDocument();
	const running = decodeExecutionV1({
		...document,
		state: 'running',
		dispatchedAt: 4,
		approvalRequest: { actor: 'octo', sourceSha: 's'.repeat(40) },
		cancelledBy: 'octo',
	});
	expect(running.state).toBe('running');
	expect(['dispatchedAt', 'approvalRequest', 'cancelledBy'].filter(key => key in running)).toEqual([]);
	const dispatching = decodeExecutionV1({ ...document, state: 'dispatching', updatedAt: 9 });
	expect(dispatching.state === 'dispatching' && dispatching.dispatchedAt).toBe(9);
	const waiting = decodeExecutionV1({
		...document,
		state: 'awaiting-approval',
		approvalRequest: { actor: 'octo', sourceSha: 's'.repeat(40) },
		dispatchedAt: 4,
	});
	expect([waiting.approvalRequest?.actor, 'dispatchedAt' in waiting]).toEqual([
		{ kind: 'admin', subject: 'octo' },
		false,
	]);
	const cancelled = decodeExecutionV1({ ...document, state: 'cancelled', cancelledBy: 'octo', dispatchedAt: 4 });
	expect([cancelled.cancelledBy, 'dispatchedAt' in cancelled]).toEqual([{ kind: 'admin', subject: 'octo' }, false]);
}, 30_000);

test('a transition drops the fields the next state cannot have', async () => {
	const document = await storedDocument();
	const waiting = decodeExecutionV1({
		...document,
		state: 'awaiting-approval',
		approvalRequest: { actor: 'octo', sourceSha: 's'.repeat(40) },
		notBefore: 5,
	});
	const dispatching = dispatchingSince(waiting, 7);
	expect([dispatching.dispatchedAt, 'approvalRequest' in dispatching, dispatching.notBefore]).toEqual([7, false, 5]);
	const running = inState(dispatching, 'running');
	expect('dispatchedAt' in running).toBe(false);
	const cancelled = { ...inState(running, 'cancelled'), cancelledBy: { kind: 'admin' as const, subject: 'octo' } };
	expect('cancelledBy' in inState(cancelled, 'failed')).toBe(false);
	expect(inState(waiting, 'awaiting-approval').approvalRequest?.actor).toEqual({ kind: 'admin', subject: 'octo' });
}, 30_000);

test('a stored execution with an event ID string loads with its typed trigger', async () => {
	const { trigger: _trigger, ...document } = await storedDocument();
	expect(decodeExecutionV1({ ...document, eventId: 'observed:5' }).trigger).toEqual({ kind: 'observed', runId: 5 });
	expect(decodeExecutionV1({ ...document, eventId: 'manual' }).trigger).toEqual({ kind: 'legacy', key: 'manual' });
	expect(() => decodeExecutionV1(document)).toThrow('Stored execution has no trigger');
}, 30_000);

test('a stored execution with a reservation loads with its publish kind', async () => {
	const document = await storedDocument();
	const decoded = decodeExecutionV1({ ...document, reservation: 'update' });
	expect([decoded.publishKind, 'reservation' in decoded]).toEqual(['update', false]);
}, 30_000);
