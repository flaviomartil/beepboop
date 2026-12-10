import { expect, test } from 'bun:test';
import { bearer } from '@root/test/support/http.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import { Store } from '@/automation/store.ts';
import { requireReady } from '@/domain/repository.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import { parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';

let world: World;
eachWorld(created => {
	world = created;
});

test('a stored release set reads its must-publish packages under the current and the earlier name', async () => {
	const repository = widget(world.github);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('Repository missing');
	const ready = await world.run(requireReady(record));
	const execution = await world.run(createExecution(ready, {
		stream: defaultStreamName,
		operation: 'release',
		trigger: parseExecutionTrigger('must-publish'),
		sourceSha: world.github.head(repository),
		version: '1.0.0',
	}));
	const stored = (releaseSet: Record<string, unknown>) =>
		JSON.parse(
			JSON.stringify({ ...execution, releaseSet: { preparationId: execution.id, group: 'main', ...releaseSet } }),
		);
	const mustPublish = ['pkg:npm/widget'];
	expect(decodeExecutionV1(stored({ required: mustPublish })).releaseSet).toEqual({
		preparationId: execution.id,
		group: 'main',
		mustPublish,
	});
	expect(decodeExecutionV1(stored({ mustPublish })).releaseSet).toEqual({
		preparationId: execution.id,
		group: 'main',
		mustPublish,
	});
	expect(() => decodeExecutionV1(stored({}))).toThrow('Stored release set has no mustPublish');
});
