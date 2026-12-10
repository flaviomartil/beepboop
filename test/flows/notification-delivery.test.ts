import { expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { call, cliTransport } from '@root/test/support/client.ts';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { testNotifications } from '@root/test/support/notifications.ts';
import { FakeQueueMessage } from '@root/test/support/queues.ts';
import type { World } from '@root/test/support/world.ts';
import { adminSubject, eachWorld, origin } from '@root/test/support/world.ts';
import { experimental_AstroContainer } from 'astro/container';
import { Effect, Layer, Schema } from 'effect';
import { parse as parseToml } from 'smol-toml';
import { routes } from '@/contract/routes.ts';
import type { Actor } from '@/domain/audit.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { notificationQueueMaxRetries, versionChanged } from '@/notifications/notification.ts';
import type { Notifications } from '@/notifications/notifications.ts';
import { loaders } from '@/server/loaders.ts';
import {
	consumeNotificationQueue,
	NotificationQueueConsumer,
	notificationDeadLetterQueue,
} from '@/server/queues/notifications.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const delivered = async () => new Response(null, { status: 204 });

async function staged(
	request: Fetcher,
	reveal: (alias: string, actor: Actor) => Effect.Effect<string> = () => Effect.succeed('https://example.test/hook'),
) {
	const notifications = testNotifications(world, { request, reveal });
	await world.sealCredential('notification-url');
	const destination = await world.run(
		notifications.saveDestination(
			{ name: 'Releases', kind: 'http', credential: 'notification-url', enabled: true, subscribeNew: false },
			{ kind: 'admin', subject: 'admin' },
		),
	);
	await world.run(
		notifications.setSubscription({ destinationId: destination, registry: 'npm', name: 'widget' }, true, {
			kind: 'admin',
			subject: 'admin',
		}),
	);
	await world.run(notifications.stage(versionChanged('event', { registry: 'npm', name: 'widget' }, '1.0.0', '1.1.0')));
	const [message] = world.notificationQueue.take();
	if (!message) throw new Error('Expected a queued delivery');
	return { notifications, destination, id: message.deliveryId, body: message };
}

async function latest(notifications: Notifications, id: string) {
	return (await world.run(notifications.recent())).find(row => row.id === id);
}

test('staging queues every pending row of the event again and nothing once the row is delivered', async () => {
	const { notifications, id, body } = await staged(delivered);
	expect(id).toEndWith(':' + (await latest(notifications, id))?.destinationId);
	const event = versionChanged('event', { registry: 'npm', name: 'widget' }, '1.0.0', '1.1.0');
	await world.run(notifications.stage(event));
	expect(world.notificationQueue.take()).toEqual([{ deliveryId: id }]);
	await world.run(notifications.deliver(new FakeQueueMessage(body)));
	await world.run(notifications.stage(event));
	expect(world.notificationQueue.take()).toEqual([]);
});

test('a queued delivery posts once, records it delivered and acknowledges the message', async () => {
	let sends = 0;
	const { notifications, id, body } = await staged(async () => {
		sends++;
		return new Response(null, { status: 204 });
	});
	const message = new FakeQueueMessage(body);
	await world.run(notifications.deliver(message));
	expect([sends, message.decision]).toEqual([1, { kind: 'acked' }]);
	expect(await latest(notifications, id)).toMatchObject({ state: 'delivered', attempts: 1 });
	expect(await latest(notifications, id)).not.toHaveProperty('problem');
});

test('overlapping copies of a queued delivery cannot post or settle while its lease is held', async () => {
	const sending = Promise.withResolvers<void>();
	const finish = Promise.withResolvers<void>();
	let sends = 0;
	const { notifications, id, body } = await staged(async () => {
		if (++sends === 1) {
			sending.resolve();
			await finish.promise;
		}
		return new Response(null, { status: 204 });
	});
	const original = new FakeQueueMessage(body);
	const active = world.run(notifications.deliver(original));
	await sending.promise;
	const duplicate = new FakeQueueMessage(body);
	const queued = spyOn(world.notificationQueue, 'sendBatch');
	try {
		await world.run(notifications.deliver(duplicate));
		expect([sends, duplicate.decision]).toEqual([1, { kind: 'retried', delaySeconds: 60 }]);
		const dead = new FakeQueueMessage(body, notificationQueueMaxRetries + 1);
		await world.run(notifications.exhausted(dead));
		expect(dead.decision).toEqual({ kind: 'acked' });
		expect(queued).toHaveBeenLastCalledWith([{ body, delaySeconds: 60 }]);
		expect(await latest(notifications, id)).toMatchObject({ state: 'pending', attempts: 1 });
	} finally {
		finish.resolve();
		await active;
		queued.mockRestore();
	}
	expect(original.decision).toEqual({ kind: 'acked' });
	await world.run(notifications.deliver(duplicate));
	expect([sends, duplicate.decision]).toEqual([1, { kind: 'acked' }]);
	expect(await latest(notifications, id)).toMatchObject({ state: 'delivered', attempts: 1 });
});

test('an expired claim cannot post or settle a delivery after a replacement claim', async () => {
	const revealing = Promise.withResolvers<void>();
	const finish = Promise.withResolvers<void>();
	let sends = 0, reveals = 0;
	const { notifications, id, body } = await staged(async () => {
		sends++;
		return new Response(null, { status: 503 });
	}, () => Effect.promise(async () => {
		if (++reveals === 1) {
			revealing.resolve();
			await finish.promise;
		}
		return 'https://example.test/hook';
	}));
	const expired = new FakeQueueMessage(body);
	const active = world.run(notifications.deliver(expired));
	await revealing.promise;
	const replacement = new FakeQueueMessage(body);
	try {
		await world.db.prepare('UPDATE notification_deliveries SET lease_until=? WHERE id=?').bind(1, id).run();
		await world.run(notifications.deliver(replacement));
	} finally {
		finish.resolve();
		await active;
	}
	expect(sends).toBe(1);
	expect(replacement.decision).toEqual({ kind: 'retried', delaySeconds: 60 });
	expect(await latest(notifications, id)).toMatchObject({
		state: 'pending',
		attempts: 2,
		problem: { kind: 'http-status', status: 503 },
	});
});

test('a delivery reads its destination credential as that notification destination', async () => {
	const readers: Actor[] = [];
	const { notifications, destination, body } = await staged(delivered, (_, actor) => {
		readers.push(actor);
		return Effect.succeed('https://example.test/hook');
	});
	await world.run(notifications.deliver(new FakeQueueMessage(body)));
	expect(readers).toEqual([{ kind: 'notification', destination }]);
});

test('a retryable response keeps the row pending and shares the retry budget across queued copies', async () => {
	const { notifications, id, body } = await staged(async () => new Response(null, { status: 503 }));
	const first = new FakeQueueMessage(body, 1);
	await world.run(notifications.deliver(first));
	const second = new FakeQueueMessage(body, 1);
	await world.run(notifications.deliver(second));
	expect([first.decision, second.decision]).toEqual([
		{ kind: 'retried', delaySeconds: 30 },
		{ kind: 'retried', delaySeconds: 60 },
	]);
	expect(await latest(notifications, id)).toMatchObject({
		state: 'pending',
		attempts: 2,
		problem: { kind: 'http-status', status: 503 },
	});
	for (let attempt = 3; attempt <= notificationQueueMaxRetries + 1; attempt++) {
		await world.run(notifications.deliver(new FakeQueueMessage(body, 1)));
	}
	const repeated = new FakeQueueMessage(body);
	await world.run(notifications.deliver(repeated));
	expect(repeated.decision).toEqual({ kind: 'acked' });
	expect(await latest(notifications, id)).toMatchObject({ state: 'failed', attempts: notificationQueueMaxRetries + 1 });
});

test('the final attempt of a retryable delivery records it failed and acknowledges the message', async () => {
	const { notifications, id, body } = await staged(async () => new Response(null, { status: 429 }));
	const message = new FakeQueueMessage(body, notificationQueueMaxRetries + 1);
	await world.run(notifications.deliver(message));
	expect(message.decision).toEqual({ kind: 'acked' });
	expect(await latest(notifications, id)).toMatchObject({
		state: 'failed',
		problem: { kind: 'http-status', status: 429 },
	});
});

test('a permanent response fails the row on its first attempt', async () => {
	const { notifications, id, body } = await staged(async () => new Response(null, { status: 404 }));
	const message = new FakeQueueMessage(body);
	await world.run(notifications.deliver(message));
	expect(message.decision).toEqual({ kind: 'acked' });
	expect(await latest(notifications, id)).toMatchObject({
		state: 'failed',
		attempts: 1,
		problem: { kind: 'http-status', status: 404 },
	});
});

test('a message for a row already delivered or removed is acknowledged without sending', async () => {
	let sends = 0;
	const { notifications, id, body, destination } = await staged(async () => {
		sends++;
		return new Response(null, { status: 204 });
	});
	await world.run(notifications.deliver(new FakeQueueMessage(body)));
	const repeated = new FakeQueueMessage(body, 2);
	await world.run(notifications.deliver(repeated));
	expect([sends, repeated.decision]).toEqual([1, { kind: 'acked' }]);
	expect(await latest(notifications, id)).toMatchObject({ state: 'delivered', attempts: 1 });

	await world.run(notifications.stage(versionChanged('second', { registry: 'npm', name: 'widget' }, '1.1.0', '1.2.0')));
	const [second] = world.notificationQueue.take();
	await world.run(notifications.removeDestination(destination, { kind: 'admin', subject: 'admin' }));
	const removed = new FakeQueueMessage(second);
	await world.run(notifications.deliver(removed));
	expect([sends, removed.decision]).toEqual([1, { kind: 'acked' }]);
	expect(await latest(notifications, second?.deliveryId ?? '')).toMatchObject({
		state: 'failed',
		problem: { kind: 'destination-removed' },
	});
});

test('an invalid message body is acknowledged without touching any delivery', async () => {
	let sends = 0;
	const { notifications, id } = await staged(async () => {
		sends++;
		return new Response(null, { status: 204 });
	});
	for (const body of [undefined, 'event', {}, { deliveryId: '' }, { deliveryId: 'missing' }]) {
		const message = new FakeQueueMessage(body);
		await world.run(notifications.deliver(message));
		expect(message.decision).toEqual({ kind: 'acked' });
	}
	expect(sends).toBe(0);
	expect(await latest(notifications, id)).toMatchObject({ state: 'pending', attempts: 0 });
});

test('the dead-letter consumer fails a pending row and leaves a delivered one alone', async () => {
	const { notifications, id, body } = await staged(delivered);
	const consume = (queue: string, message: FakeQueueMessage) =>
		world.run(
			NotificationQueueConsumer.use(consumer => consumer.consume({ queue, messages: [message] })).pipe(
				Effect.provide(NotificationQueueConsumer.layer.pipe(Layer.provide(world.application))),
			),
		);
	const dead = new FakeQueueMessage(body, notificationQueueMaxRetries + 1);
	await consume(notificationDeadLetterQueue, dead);
	expect(dead.decision).toEqual({ kind: 'acked' });
	expect(await latest(notifications, id)).toMatchObject({ state: 'failed', problem: { kind: 'attempts-exhausted' } });
	const invalid = new FakeQueueMessage('not a delivery');
	await consume('beepboop-notifications', invalid);
	expect(invalid.decision).toEqual({ kind: 'acked' });

	await world.run(notifications.stage(versionChanged('second', { registry: 'npm', name: 'widget' }, '1.1.0', '1.2.0')));
	const [second] = world.notificationQueue.take();
	await world.run(notifications.deliver(new FakeQueueMessage(second)));
	await consume(notificationDeadLetterQueue, new FakeQueueMessage(second));
	expect(await latest(notifications, second?.deliveryId ?? '')).toMatchObject({ state: 'delivered' });
});

for (const change of ['disable', 'retarget'] as const) {
	test(`destination ${change} during credential retrieval sends nothing and retries`, async () => {
		const entered = Promise.withResolvers<void>(), resume = Promise.withResolvers<void>();
		const urls: string[] = [];
		const { notifications, destination, id, body } = await staged(async input => {
			urls.push(String(input));
			return new Response(null, { status: 204 });
		}, alias => Effect.promise(async () => {
			entered.resolve();
			await resume.promise;
			return `https://example.test/${alias}`;
		}));
		await world.sealCredential('replacement-url');
		const message = new FakeQueueMessage(body);
		const pending = world.run(notifications.deliver(message));
		await entered.promise;
		try {
			await world.run(
				notifications.saveDestination(
					{
						id: destination,
						name: 'Releases',
						kind: 'http',
						credential: change === 'retarget' ? 'replacement-url' : 'notification-url',
						enabled: change === 'retarget',
						subscribeNew: false,
					},
					{ kind: 'admin', subject: 'admin' },
				),
			);
		} finally {
			resume.resolve();
		}
		await pending;
		expect([urls, message.decision]).toEqual([[], { kind: 'retried', delaySeconds: 30 }]);
		expect(await latest(notifications, id)).toMatchObject({
			state: 'pending',
			problem: { kind: 'destination-changed' },
		});
	});
}

test.each(['bad json', '{}'])(
	'malformed payload %s fails and stays readable through the API and dashboard',
	async document => {
		const { notifications, id, destination, body } = await staged(delivered);
		await world.db.prepare('UPDATE notification_deliveries SET document=? WHERE id=?').bind(document, id).run();
		await world.run(
			notifications.stage(versionChanged('healthy', { registry: 'npm', name: 'widget' }, '1.1.0', '1.2.0')),
		);
		await world.run(notifications.deliver(new FakeQueueMessage(body)));
		const expected = {
			id,
			destinationId: destination,
			eventId: 'event',
			attempts: 1,
			state: 'failed',
			payload: null,
			payloadError: 'Invalid notification payload',
			problem: { kind: 'invalid-payload' },
		};
		expect(await latest(notifications, id)).toMatchObject(expected);
		const listed = await call(routes.notificationsList, {}, cliTransport(world, await world.cliSession()));
		expect(listed.deliveries).toContainEqual(expect.objectContaining(expected));
		expect(listed.deliveries).toHaveLength(2);
		const data = await world.run(loaders.notifications({ env: world.env, actor: adminSubject, query: {} }));
		type Component = Parameters<experimental_AstroContainer['renderToString']>[0];
		const module = mutableStruct({
			default: Schema.declare<Component>((value): value is Component => typeof value === 'function'),
		});
		const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Notifications.astro'));
		const container = await experimental_AstroContainer.create();
		const html = await container.renderToString(decodeSync(module, loaded).default, {
			props: { data },
			request: new Request(`${origin}/notifications`),
		});
		expect(html).toContain('Unavailable payload');
		expect(html).toContain('Invalid notification payload');
		expect(html).toContain('widget');
	},
);

test('the queue migration types old failures, fails rows staged before it and rejects contradictory states', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < '0023'));
	try {
		const rows: [string, string, string | null][] = [
			['pending', 'pending', null],
			['delivered', 'delivered', null],
			['http', 'failed', 'HTTP 503'],
			['removed', 'failed', 'Destination removed'],
			['exhausted', 'failed', 'Delivery attempts exhausted'],
			['other', 'failed', 'Delivery failed'],
		];
		for (const [id, state, error] of rows) {
			db.execute(
				'INSERT INTO notification_deliveries(id,event_id,destination_id,document,state,attempts,error,updated_at) VALUES(?,?,?,?,?,1,?,1)',
				[id, id, 'destination', '{}', state, error],
			);
		}
		db.execute(
			"INSERT INTO notification_deliveries(id,event_id,destination_id,document,state,attempts,lease,lease_until,updated_at) VALUES('sending','sending','destination','{}','sending',1,'lease',9,1)",
			[],
		);
		db.sqlite.run(readFileSync(join(migrationsDirectory, '0023_queued_notification_deliveries.sql'), 'utf8'));
		const migrated = await db.prepare('SELECT id,state,problem FROM notification_deliveries ORDER BY id').all();
		expect(
			decodeSync(
				mutableArray(mutableStruct({ id: Schema.String, state: Schema.String, problem: Schema.NullOr(Schema.String) })),
				migrated.results,
			),
		).toEqual([
			{ id: 'delivered', state: 'delivered', problem: null },
			{ id: 'exhausted', state: 'failed', problem: '{"kind":"attempts-exhausted"}' },
			{ id: 'http', state: 'failed', problem: '{"kind":"http-status","status":503}' },
			{ id: 'other', state: 'failed', problem: '{"kind":"request-failed"}' },
			{ id: 'pending', state: 'failed', problem: '{"kind":"staged-before-queued-delivery"}' },
			{ id: 'removed', state: 'failed', problem: '{"kind":"destination-removed"}' },
			{ id: 'sending', state: 'failed', problem: '{"kind":"staged-before-queued-delivery"}' },
		]);
		for (const assignment of ["state='sending'", "state='failed',problem=NULL", "problem='not json'", 'attempts=-1']) {
			expect(() => db.execute(`UPDATE notification_deliveries SET ${assignment} WHERE id='other'`, [])).toThrow();
		}
		expect(() => db.execute("UPDATE notification_deliveries SET problem='{}' WHERE id='delivered'", [])).toThrow();
	} finally {
		db.sqlite.close();
	}
});

test('stored secret problems become credential problems after the migration', async () => {
	const migration = '0029_notification_credential_problems.sql';
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	try {
		for (const kind of ['secret-unavailable', 'secret-not-https-url', 'secret-not-slack-webhook', 'request-failed']) {
			db.execute(
				"INSERT INTO notification_deliveries(id,event_id,destination_id,document,state,attempts,problem,updated_at) VALUES(?,?,?,'{}','failed',1,?,1)",
				[kind, kind, 'destination', JSON.stringify({ kind })],
			);
		}
		db.sqlite.run(readFileSync(join(migrationsDirectory, migration), 'utf8'));
		const migrated = await db.prepare('SELECT id,problem FROM notification_deliveries ORDER BY id').all();
		expect(
			decodeSync(mutableArray(mutableStruct({ id: Schema.String, problem: Schema.String })), migrated.results),
		).toEqual([
			{ id: 'request-failed', problem: '{"kind":"request-failed"}' },
			{ id: 'secret-not-https-url', problem: '{"kind":"credential-not-https-url"}' },
			{ id: 'secret-not-slack-webhook', problem: '{"kind":"credential-not-slack-webhook"}' },
			{ id: 'secret-unavailable', problem: '{"kind":"credential-unavailable"}' },
		]);
	} finally {
		db.sqlite.close();
	}
});

test('the queue consumer configuration matches the retry budget and the dead-letter queue name', async () => {
	const configuration = decodeSync(
		mutableStruct({
			queues: mutableStruct({
				consumers: mutableArray(mutableStruct({
					queue: Schema.String,
					max_retries: Schema.Int,
					dead_letter_queue: Schema.optional(Schema.String),
				})),
			}),
		}),
		parseToml(await Bun.file(join(import.meta.dir, '../../wrangler.toml')).text()),
	);
	expect(configuration.queues.consumers).toEqual([
		{
			queue: 'beepboop-notifications',
			max_retries: notificationQueueMaxRetries,
			dead_letter_queue: notificationDeadLetterQueue,
		},
		{ queue: notificationDeadLetterQueue, max_retries: 0 },
	]);
});

test('the Worker queue handler routes dead letters to the dead-letter consumer', async () => {
	const { notifications, id, body } = await staged(delivered);
	const message = new FakeQueueMessage(body, notificationQueueMaxRetries + 1);
	await consumeNotificationQueue({ queue: notificationDeadLetterQueue, messages: [message] }, world.env);
	expect(message.decision).toEqual({ kind: 'acked' });
	expect(await latest(notifications, id)).toMatchObject({ state: 'failed', problem: { kind: 'attempts-exhausted' } });
});

test('the queue consumer retries a message whose delivery could not be recorded', async () => {
	const { body } = await staged(delivered);
	const message = new FakeQueueMessage(body);
	world.db.failWrites = new Error('D1 unavailable');
	try {
		await consumeNotificationQueue({ queue: 'beepboop-notifications', messages: [message] }, world.env);
	} finally {
		world.db.failWrites = undefined;
	}
	expect(message.decision).toEqual({ kind: 'retried', delaySeconds: 30 });
});

test('destination revisions migrate existing settings without losing deliveries', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < '0017'));
	try {
		db.execute(
			"INSERT INTO notification_destinations(id,name,kind,credential,subscribe_new,enabled,created_at) VALUES('existing','Releases','http','hook',0,1,123)",
			[],
		);
		db.execute(
			"INSERT INTO notification_deliveries(id,event_id,destination_id,document,state,attempts,updated_at) VALUES('delivery','event','existing','{}','pending',0,123)",
			[],
		);
		db.sqlite.run(readFileSync(join(migrationsDirectory, '0017_notification_destination_revision.sql'), 'utf8'));
		expect(await db.prepare('SELECT id,credential,enabled,revision FROM notification_destinations').first()).toEqual({
			id: 'existing',
			credential: 'hook',
			enabled: 1,
			revision: 0,
		});
		expect(await db.prepare('SELECT state,attempts FROM notification_deliveries').first()).toEqual({
			state: 'pending',
			attempts: 0,
		});
		expect(() => db.execute('UPDATE notification_destinations SET revision=-1', [])).toThrow();
	} finally {
		db.sqlite.close();
	}
});
