import { expect, test } from 'bun:test';
import { bearer } from '@root/test/support/http.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Exit } from 'effect';
import { Store } from '@/automation/store.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { requireReady } from '@/domain/repository.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import { parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';

let world: World;
eachWorld(created => {
	world = created;
});

test('an execution refuses an operation name that is not an operation identifier', async () => {
	const repository = widget(world.github);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('Repository missing');
	const ready = await world.run(requireReady(record));
	const request = {
		stream: defaultStreamName,
		trigger: parseExecutionTrigger('operation-name'),
		sourceSha: world.github.head(repository),
		version: '1.0.0',
	};
	const refused = await Effect.runPromiseExit(createExecution(ready, { ...request, operation: 'Not An Operation' }));
	expect(refused).toEqual(Exit.fail(precondition('Unknown operation Not An Operation')));
	const created = await world.run(createExecution(ready, { ...request, operation: 'release' }));
	expect(created.operation).toBe('release');
});
