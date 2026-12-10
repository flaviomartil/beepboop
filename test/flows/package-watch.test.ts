import { expect, spyOn, test } from 'bun:test';
import { call, cliTransport } from '@root/test/support/client.ts';
import { testNotifications } from '@root/test/support/notifications.ts';
import { FakeQueueMessage } from '@root/test/support/queues.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import { routes } from '@/contract/routes.ts';
import { WatchedPackageStore } from '@/notifications/adapters/d1/watched-packages.ts';
import { versionChanged } from '@/notifications/notification.ts';
import { addWatch, pollPackages, watchedPackages } from '@/notifications/package-watch.ts';
import { sql } from '@/persistence/d1/database.ts';
import type { AutomationEvent } from '@/release/domain/execution/types.ts';

let world: World;
eachWorld(created => {
	world = created;
});

function watcher() {
	const notifications = testNotifications(world);
	const store = new WatchedPackageStore(sql(world.db));
	const events: AutomationEvent[] = [];
	const poll = () =>
		world.run(
			pollPackages(
				store,
				[],
				world.network.fetch,
				event => Effect.sync(() => void events.push(event)),
				notifications,
			),
		);
	return { notifications, events, poll, store };
}

test('a manual watch subscribes new-package destinations and announces the first release once', async () => {
	const transport = cliTransport(world, await world.cliSession());
	await world.sealCredential('hook');
	const { notifications, events, poll, store } = watcher();
	const destination = await world.run(
		notifications.saveDestination(
			{ name: 'Releases', kind: 'http', credential: 'hook', enabled: true, subscribeNew: true },
			{ kind: 'admin', subject: 'admin' },
		),
	);
	await call(routes.watchedPackagesAdd, { registry: 'npm', name: 'engine' }, transport);
	expect(await world.run(notifications.subscriptions())).toEqual([
		{ destinationId: destination, registry: 'npm', name: 'engine' },
	]);

	await poll();
	expect(await world.run(watchedPackages(store, []))).toMatchObject([
		{
			registry: 'npm',
			name: 'engine',
			manual: true,
			release: { kind: 'awaiting-first-release' },
			lastCheck: { kind: 'failed', reason: 'Not published' },
		},
	]);
	world.npm.publish('engine', '1.0.0');
	await poll();
	await poll();
	expect(events).toEqual([
		{ id: 'package:npm:engine@1.0.0', source: 'npm:engine', event: 'package.version.changed', version: '1.0.0' },
	]);
	expect((await world.run(notifications.recent())).map(delivery => delivery.payload)).toEqual([
		versionChanged('package:npm:engine@1.0.0', { registry: 'npm', name: 'engine' }, null, '1.0.0'),
	]);
	expect(await world.run(watchedPackages(store, []))).toMatchObject([
		{ registry: 'npm', name: 'engine', manual: true, release: { kind: 'seen', version: '1.0.0' } },
	]);

	await call(routes.watchedPackagesRemove, { registry: 'npm', name: 'engine' }, transport);
	expect(await world.run(watchedPackages(store, []))).toEqual([]);
	const audit = await world.db.prepare("SELECT action, target FROM audit WHERE action LIKE 'package.%'").all();
	expect(audit.results).toEqual(expect.arrayContaining([
		{ action: 'package.watch', target: 'npm:engine' },
		{ action: 'package.unwatch', target: 'npm:engine' },
	]));
	expect(audit.results).toHaveLength(2);
});

test('a queue failure after staging leaves the watch unadvanced and the next poll queues the pending delivery', async () => {
	const transport = cliTransport(world, await world.cliSession());
	await world.sealCredential('hook');
	const { notifications, poll, store } = watcher();
	await world.run(
		notifications.saveDestination(
			{ name: 'Releases', kind: 'http', credential: 'hook', enabled: true, subscribeNew: true },
			{ kind: 'admin', subject: 'admin' },
		),
	);
	world.npm.publish('engine', '1.0.0');
	await call(routes.watchedPackagesAdd, { registry: 'npm', name: 'engine' }, transport);
	await poll();
	world.npm.publish('engine', '1.1.0');
	spyOn(world.notificationQueue, 'sendBatch').mockRejectedValueOnce(new Error('Queue unavailable'));
	await expect(poll()).rejects.toThrow();
	expect(world.notificationQueue.take()).toEqual([]);
	expect(await world.run(watchedPackages(store, []))).toMatchObject([{ release: { kind: 'seen', version: '1.0.0' } }]);

	await poll();
	const queued = world.notificationQueue.take();
	const [pending] = await world.run(notifications.recent());
	if (!pending) throw new Error('Expected a pending delivery');
	expect(queued).toEqual([{ deliveryId: pending.id }]);
	expect(await world.run(watchedPackages(store, []))).toMatchObject([{ release: { kind: 'seen', version: '1.1.0' } }]);
	world.network.serve('example.test', () => new Response(null, { status: 204 }));
	await world.run(notifications.deliver(new FakeQueueMessage(queued[0])));
	expect((await world.run(notifications.recent())).map(delivery => delivery.state)).toEqual(['delivered']);
});

test('a manual add marks an existing watch manual and a new version emits one event', async () => {
	const transport = cliTransport(world, await world.cliSession());
	const { notifications, events, poll, store } = watcher();
	world.npm.publish('engine', '1.0.0');
	await world.run(addWatch(store, notifications, { registry: 'npm', name: 'engine' }, false));
	expect(await world.run(watchedPackages(store, []))).toEqual([]);
	await call(routes.watchedPackagesAdd, { registry: 'npm', name: 'engine' }, transport);
	await poll();
	expect(events).toEqual([]);
	world.npm.publish('engine', '1.1.0');
	await poll();
	expect(events).toEqual([
		{ id: 'package:npm:engine@1.1.0', source: 'npm:engine', event: 'package.version.changed', version: '1.1.0' },
	]);
	expect(await world.run(watchedPackages(store, []))).toMatchObject([
		{ registry: 'npm', name: 'engine', manual: true, release: { kind: 'seen', version: '1.1.0' } },
	]);
});
