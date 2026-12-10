import { expect, test } from 'bun:test';
import { TestD1 } from '@root/test/support/d1.ts';
import { Effect } from 'effect';
import { gateSkip } from '@/domain/release-gates.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { GateSkipStore } from '@/persistence/d1/gate-skips.ts';

test('a stored gate skip reads its actor text as an Actor and a new skip stores the formatted actor', async () => {
	const db = new TestD1();
	db.sqlite.run(
		"INSERT INTO gate_skips(repository_id,stream,kind,name,actor,created_at) VALUES(1,'main','signature','','octo',1)",
	);
	db.sqlite.run(
		"INSERT INTO gate_skips(repository_id,stream,kind,name,actor,created_at) VALUES(1,'main','check','lint','run:12:7:2',2)",
	);
	const store = new GateSkipStore(db);
	await Effect.runPromise(store.skip(1, defaultStreamName, { kind: 'status' }, { kind: 'merge', login: 'octo' }));
	expect(await Effect.runPromise(store.list(1, defaultStreamName))).toEqual([
		{ gate: { kind: 'signature' }, actor: { kind: 'admin', subject: 'octo' }, at: 1 },
		{ gate: { kind: 'check', name: 'lint' }, actor: { kind: 'run', runId: 7, repositoryId: 12, runAttempt: 2 }, at: 2 },
		{ gate: { kind: 'status' }, actor: { kind: 'merge', login: 'octo' }, at: expect.any(Number) },
	]);
	expect(db.sqlite.query("SELECT actor FROM gate_skips WHERE kind='status'").all()).toEqual([{ actor: 'merge:octo' }]);
});

test('a skipped gate stored in an execution reads actor text or an Actor', () => {
	const gate = { kind: 'signature' };
	expect(decodeSync(gateSkip, { gate, actor: 'octo', at: 1 }).actor).toEqual({ kind: 'admin', subject: 'octo' });
	const actor = { kind: 'setup' as const, execution: 'exec-1' };
	expect(decodeSync(gateSkip, { gate, actor, at: 1 }).actor).toEqual(actor);
});
