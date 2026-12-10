import { expect, test } from 'bun:test';
import { inAnyState } from '@root/test/support/executions.ts';
import { bearer } from '@root/test/support/http.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import { Store } from '@/automation/store.ts';
import { mergeApprover, startApprover } from '@/domain/execution-approvers.ts';
import { requireReady } from '@/domain/repository.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import { parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { ReleaseStarted } from '@/release/domain/execution/types.ts';
import type { PushReleaseApprovalFacts } from '@/release/domain/planning/push-release-start-rules.ts';
import {
	preparedCommitHasARetiredReleaseExecution,
	registriesHaveNotAnsweredDiagnostic,
	releaseExecutionApprovedByThePush,
	releaseExecutionApprovedForThePreparedTag,
	releaseExecutionsThatMayHoldTheVersionCommit,
} from '@/release/domain/planning/push-release-start-rules.ts';

let world: World;
eachWorld(created => {
	world = created;
});

async function releaseExecution() {
	const repository = widget(world.github);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('Repository missing');
	const ready = await world.run(requireReady(record));
	return world.run(createExecution(ready, {
		stream: defaultStreamName,
		operation: 'release',
		trigger: parseExecutionTrigger('push-release-rules'),
		sourceSha: world.github.head(repository),
		version: '1.0.0',
	}));
}

test('a pushed release takes the start or the version PR merge as approval only while the prepared commit holds it', async () => {
	const execution = await releaseExecution();
	const started: ReleaseStarted = { via: 'dashboard', actor: { kind: 'admin', subject: 'admin' } };
	const facts: PushReleaseApprovalFacts = {
		startedPreparation: started,
		mergedVersionPr: false,
		preparedCommitStillHoldsTheRelease: true,
		publishWhen: 'approved-in-beepboop',
	};
	expect(releaseExecutionApprovedByThePush(execution, facts)).toEqual({
		...execution,
		approvedBy: startApprover,
		started,
	});
	expect(releaseExecutionApprovedByThePush(execution, { ...facts, preparedCommitStillHoldsTheRelease: false }))
		.toBe(execution);
	const merged = { ...facts, startedPreparation: undefined, mergedVersionPr: true };
	expect(releaseExecutionApprovedByThePush(execution, merged)).toBe(execution);
	expect(releaseExecutionApprovedByThePush(execution, { ...merged, publishWhen: 'version-pr-merged' })).toEqual({
		...execution,
		approvedBy: mergeApprover,
	});
	expect(releaseExecutionApprovedForThePreparedTag(execution, facts)).toEqual({
		...execution,
		approvedBy: startApprover,
		started,
		initiatedBy: started.actor,
	});
	expect(releaseExecutionApprovedForThePreparedTag(execution, { ...merged, publishWhen: 'version-pr-merged' }))
		.toEqual({ ...execution, approvedBy: mergeApprover });
	expect(releaseExecutionApprovedForThePreparedTag(execution, merged)).toBe(execution);
});

test('retired release executions neither block nor hold a prepared commit', async () => {
	const execution = await releaseExecution();
	const failed = inAnyState(execution, 'failed');
	const running = inAnyState(execution, 'running');
	expect(preparedCommitHasARetiredReleaseExecution([failed], execution.sourceSha)).toBe(true);
	expect(preparedCommitHasARetiredReleaseExecution([running], execution.sourceSha)).toBe(false);
	expect(preparedCommitHasARetiredReleaseExecution([failed], undefined)).toBe(false);
	const stream = execution.configuration.streams[execution.stream];
	if (!stream) throw new Error('Stream missing');
	expect(releaseExecutionsThatMayHoldTheVersionCommit([failed, running], execution.stream, stream)).toEqual([running]);
	expect(
		releaseExecutionsThatMayHoldTheVersionCommit([running], execution.stream, { ...stream, packages: ['other'] }),
	).toEqual([]);
	expect(registriesHaveNotAnsweredDiagnostic(execution.stream, ['pkg:npm/a', 'pkg:npm/b'])).toEqual({
		code: 'release-unchecked',
		severity: 'warning',
		subject: { kind: 'stream', name: execution.stream },
		message:
			'Beepboop starts no release of stream main until its registries answer for pkg:npm/a, pkg:npm/b. The next push or discovery asks again.',
	});
});
