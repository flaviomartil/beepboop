import { expect, test } from 'bun:test';
import { TestD1 } from '@root/test/support/d1.ts';
import { Effect, Exit } from 'effect';
import { precondition } from '@/domain/problems/domain-error.ts';
import { WatchedPackageStore } from '@/notifications/adapters/d1/watched-packages.ts';
import { fetchNotificationPoster } from '@/notifications/adapters/http/notification-poster.ts';
import type { DeliveryOutcome, NotificationDelivery, RevisedDestination } from '@/notifications/notification.ts';
import { deliveryDecision, versionChanged } from '@/notifications/notification.ts';
import type { DeliveryStore, DestinationStore } from '@/notifications/notifications.ts';
import { Notifications } from '@/notifications/notifications.ts';
import type { PostResult, Sender } from '@/notifications/send.ts';
import { send } from '@/notifications/send.ts';
import { sql } from '@/persistence/d1/database.ts';
import { packagesPage } from '@/server/views/packages.ts';

const payload = versionChanged('event', { registry: 'npm', name: 'widget' }, '1.0.0', '1.1.0');
const delivery: NotificationDelivery = {
	id: 'event:destination',
	eventId: 'event',
	destinationId: 'destination',
	payload,
	attempts: 0,
	updatedAt: 1,
	state: 'pending',
};
const destination: RevisedDestination = {
	id: 'destination',
	name: 'Releases',
	kind: 'http',
	credential: 'hook',
	subscribeNew: false,
	enabled: true,
	createdAt: 1,
	revision: 0,
};

function sender(credential: string | undefined, result: PostResult): Sender {
	return {
		credentials: {
			reveal: () => credential === undefined ? Effect.fail(precondition('unavailable')) : Effect.succeed(credential),
		},
		poster: { post: () => Effect.succeed(result) },
		remainingLease: () => Effect.succeed(60_000),
	};
}

test('sending maps the credential, the destination and the response to one outcome', async () => {
	const outcome = (from: Sender, to: RevisedDestination = destination) => Effect.runPromise(send(from, delivery, to));
	const responded = (status: number): PostResult => ({ kind: 'responded', status });
	expect(await outcome(sender('https://example.test/hook', responded(204)))).toEqual({ state: 'delivered' });
	expect(await outcome(sender('https://example.test/hook', responded(404)))).toEqual({
		state: 'failed',
		problem: { kind: 'http-status', status: 404 },
	});
	expect(await outcome(sender('https://example.test/hook', responded(503)))).toEqual({
		state: 'retryable',
		problem: { kind: 'http-status', status: 503 },
	});
	expect(await outcome(sender('https://example.test/hook', { kind: 'unreachable' }))).toEqual({
		state: 'retryable',
		problem: { kind: 'request-failed' },
	});
	expect(await outcome(sender(undefined, responded(204)))).toEqual({
		state: 'retryable',
		problem: { kind: 'credential-unavailable' },
	});
	expect(await outcome(sender('http://example.test/hook', responded(204)))).toEqual({
		state: 'failed',
		problem: { kind: 'credential-not-https-url' },
	});
	const slack: RevisedDestination = { ...destination, kind: 'slack' };
	expect(await outcome(sender('https://example.test/hook', responded(204)), slack)).toEqual({
		state: 'failed',
		problem: { kind: 'credential-not-slack-webhook' },
	});
});

test('a retryable outcome retries until the queue budget ends, then fails', () => {
	const retryable: DeliveryOutcome = { state: 'retryable', problem: { kind: 'request-failed' } };
	expect(deliveryDecision(retryable, 1)).toEqual({
		kind: 'retry',
		record: { state: 'pending', problem: { kind: 'request-failed' } },
		delaySeconds: 30,
	});
	expect(deliveryDecision(retryable, 5)).toEqual({
		kind: 'settle',
		record: { state: 'failed', problem: { kind: 'request-failed' } },
	});
	expect(deliveryDecision({ state: 'delivered' }, 5)).toEqual({ kind: 'settle', record: { state: 'delivered' } });
});

test('the HTTP poster renders Slack messages and reports an unreachable endpoint', async () => {
	const bodies: unknown[] = [];
	const poster = fetchNotificationPoster(async (_input, init) => {
		bodies.push(JSON.parse(String(init?.body)));
		return new Response(null, { status: 204 });
	});
	const url = new URL('https://hooks.slack.com/services/x');
	expect(await Effect.runPromise(poster.post('slack', url, payload))).toEqual({ kind: 'responded', status: 204 });
	expect(await Effect.runPromise(poster.post('http', url, payload))).toEqual({ kind: 'responded', status: 204 });
	expect(bodies[0]).toMatchObject({ text: 'Beepboop: npm package widget changed from 1.0.0 to 1.1.0.' });
	expect(bodies[1]).toEqual(payload);
	const unreachable = fetchNotificationPoster(() => Promise.reject(new Error('offline')));
	expect(await Effect.runPromise(unreachable.post('http', url, payload))).toEqual({ kind: 'unreachable' });
});

test('saving a destination that changed meanwhile is a stale-revision conflict', async () => {
	const destinations: DestinationStore = {
		list: Effect.succeed([]),
		current: () => Effect.succeed(destination),
		subscriptions: Effect.succeed([]),
		save: () => Effect.succeed(false),
		remove: () => Effect.void,
		setSubscription: () => Effect.void,
		subscribeNew: () => Effect.void,
	};
	const deliveries: DeliveryStore = {
		recent: Effect.succeed([]),
		claim: () => Effect.succeed({ kind: 'settled' }),
		stage: () => Effect.succeed([]),
		remainingLease: () => Effect.succeed(0),
		record: () => Effect.succeed(false),
		exhaust: () => Effect.undefined,
	};
	const notifications = new Notifications({
		audit: { record: () => Effect.void },
		destinations,
		deliveries,
		credentials: { reveal: () => Effect.succeed('https://example.test/hook') },
		credentialStored: () => Effect.succeed(true),
		poster: { post: () => Effect.succeed({ kind: 'unreachable' }) },
		queue: { sendBatch: () => Promise.resolve() },
	});
	const exit = await Effect.runPromiseExit(
		notifications.saveDestination(
			{ id: 'destination', name: 'Releases', kind: 'http', credential: 'hook', subscribeNew: false, enabled: false },
			{ kind: 'admin', subject: 'admin' },
		),
	);
	expect(Exit.isFailure(exit) && String(exit.cause)).toContain('The destination changed while saving');
});

test('watched packages name their release and last check, and the page shows them', async () => {
	const db = new TestD1();
	const rows: [string, string | null, number | null, string | null, number][] = [
		['found', '1.0.0', 5, null, 0],
		['failing', '1.0.0', 6, 'registry down', 0],
		['awaiting', null, 7, 'Not published', 1],
		['unseen', null, null, null, 0],
	];
	for (const [name, version, checkedAt, error, awaiting] of rows) {
		db.sqlite.run(
			'INSERT INTO watched_packages(registry,name,manual,added_at,version,checked_at,changed_at,error,awaiting_release) VALUES(?,?,1,1,?,?,?,?,?)',
			['npm', name, version, checkedAt, version === null ? null : 4, error, awaiting],
		);
	}
	const states = await Effect.runPromise(new WatchedPackageStore(sql(db)).list());
	expect(states.map(state => [state.name, state.release, state.lastCheck])).toEqual([
		['awaiting', { kind: 'awaiting-first-release' }, { kind: 'failed', checkedAt: 7, reason: 'Not published' }],
		[
			'failing',
			{ kind: 'seen', version: '1.0.0', changedAt: 4 },
			{ kind: 'failed', checkedAt: 6, reason: 'registry down' },
		],
		['found', { kind: 'seen', version: '1.0.0', changedAt: 4 }, { kind: 'found', checkedAt: 5 }],
		['unseen', { kind: 'unseen' }, { kind: 'never' }],
	]);
	const page = packagesPage({
		section: 'packages',
		packages: states.map(state => ({ ...state, publishers: [], dependents: [] })),
		destinations: [],
		subscriptions: [],
	});
	expect(page.map(pkg => [pkg.name, pkg.version, pkg.checkedAt, pkg.error])).toEqual([
		['awaiting', undefined, 7, 'Not published'],
		['failing', '1.0.0', 6, 'registry down'],
		['found', '1.0.0', 5, undefined],
		['unseen', undefined, undefined, undefined],
	]);
});
