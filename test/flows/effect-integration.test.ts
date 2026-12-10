import { expect, spyOn, test } from 'bun:test';
import { call, cliTransport, discoveredWidget } from '@root/test/support/client.ts';
import { durableObjectState } from '@root/test/support/do-storage.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { adminSubject, eachWorld, epoch, issuer, origin } from '@root/test/support/world.ts';
import { Cause, Clock, Deferred, Effect, Exit, Fiber, Layer, Logger, Result, Schema } from 'effect';
import { TestClock } from 'effect/testing';
import { decodeJwt } from 'jose';
import { exchange, failureOf, modeRoutes } from '@/actions/protocol.ts';
import { pullRequestGitHub } from '@/actions/pull-request.ts';
import { workflowIdentity } from '@/auth/actions-oidc.ts';
import { administrator } from '@/auth/admin.ts';
import { Automation, applicationLayerFromUnparsedBindings } from '@/automation/service.ts';
import { routes } from '@/contract/routes.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import { readEach } from '@/domain/problems/decoding.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { logFailure } from '@/domain/problems/failure-log.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { semVer } from '@/domain/version.ts';
import { RepositoryGateway } from '@/github/repository-gateway.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { decodeSync, encodeSync, mapped } from '@/kernel/schema/structs.ts';
import { encodeConfigurationV1, storedConfiguration } from '@/persistence/codecs/configuration.ts';
import { AutomationCoordinator } from '@/server/durable/automation-coordinator.ts';
import { failure } from '@/server/failure.ts';

let world: World;
eachWorld(created => {
	world = created;
});

test('requests and durable release preparation use supplied dependencies with global I/O disabled', async () => {
	const token = await world.cliSession();
	Object.defineProperty(world.env, 'DB', {
		get() {
			throw new Error('Raw database binding must not be used');
		},
	});
	const globalFetch = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(() => {
		throw new Error('Global fetch must not be used');
	}, { preconnect: fetch.preconnect }));
	const repository = await discoveredWidget(world, token);
	const send = cliTransport(world, token);
	const plan = await call(routes.releasesPlan, { repositoryId: repository.id, stream: 'main', version: '1.1.0' }, send);
	const prepared = await call(routes.releasesPrepare, {
		repositoryId: repository.id,
		stream: 'main',
		version: '1.1.0',
		sourceSha: plan.sourceSha,
		planId: plan.planId,
	}, send);
	expect(prepared.state).toBe('ready');
	expect((await call(routes.executionsList, {}, send)).map(execution => execution.id)).toContain(prepared.id);
	expect((await world.coordinator(repository).execution(prepared.id))?.id).toBe(prepared.id);
	const cookie = await world.adminCookie();
	const security = await world.handle(
		new Request(`${origin}${routes.authenticatorsOptions.path}`, {
			method: 'POST',
			headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
			body: JSON.stringify({ kind: 'register' }),
		}),
	);
	expect(security.status).toBe(200);
	const jwks = await (await world.network.fetch(`${issuer}/.well-known/jwks.json`)).json();
	world.network.serve(new URL(issuer).host, request =>
		new URL(request.url).pathname === '/token'
			? Response.json({
				access_token: cookie.slice(cookie.indexOf('=') + 1),
				refresh_token: 'refresh',
				expires_in: 3600,
			})
			: Response.json(jwks));
	const login = await world.handle(new Request(`${origin}/auth/login`));
	expect(login.status).toBe(302);
	const location = new URL(login.headers.get('location') ?? '');
	const flowCookie = login.headers.get('set-cookie')?.split(';')[0] ?? '';
	const callback = await world.handle(
		new Request(`${origin}/auth/callback?code=test&state=${location.searchParams.get('state')}`, {
			headers: { Cookie: flowCookie },
		}),
	);
	expect(callback.status).toBe(302);
	expect(callback.headers.get('location')).toBe('/');
	expect(callback.headers.get('set-cookie')).toContain('__Host-beepboop_access=');
	expect(globalFetch).not.toHaveBeenCalled();
});

test('Action response readers cancel and release their locks on interruption', async () => {
	for (const path of ['success', 'failure', 'pull-request'] as const) {
		await Effect.runPromise(Effect.gen(function*() {
			const started = yield* Deferred.make<void>();
			let cancelled = false;
			const stream = new ReadableStream<Uint8Array>(
				{
					pull() {
						Deferred.doneUnsafe(started, Exit.void);
					},
					cancel() {
						cancelled = true;
					},
				},
				{ highWaterMark: 0 },
			);
			const response = new Response(stream, {
				status: path === 'failure' ? 502 : 200,
				headers: { 'Content-Type': 'application/json' },
			});
			const read = path === 'success'
				? exchange(modeRoutes.begin, Effect.succeed(response))
				: path === 'failure'
				? failureOf(response)
				: pullRequestGitHub('token', () => Promise.resolve(response)).send('GET', '/test', undefined);
			const fiber = yield* Effect.forkChild(read);
			yield* Deferred.await(started);
			yield* Fiber.interrupt(fiber);
			expect(cancelled).toBe(true);
			expect(stream.locked).toBe(false);
		}));
	}
});

test('the pull-request Action aborts an in-flight request on interruption', async () => {
	await Effect.runPromise(Effect.gen(function*() {
		const started = yield* Deferred.make<void>();
		let signal: AbortSignal | null | undefined;
		const request = pullRequestGitHub('token', (_url, init) => {
			signal = init?.signal;
			Deferred.doneUnsafe(started, Exit.void);
			return new Promise<Response>(() => {});
		}).send('GET', '/test', undefined);
		const fiber = yield* Effect.forkChild(request);
		yield* Deferred.await(started);
		yield* Fiber.interrupt(fiber);
		expect(signal?.aborted).toBe(true);
	}));
});

test('GitHub JWT issuance and both authentication paths follow the supplied clock', async () => {
	const repository = widget(world.github);
	const workflowToken = await world.runToken({ repository, runId: 1, sha: 'a'.repeat(40), file: 'publish.yml' });
	const cookie = await world.adminCookie();
	const workflowRequest = new Request(origin, { headers: { Authorization: `Bearer ${workflowToken}` } });
	const adminRequest = new Request(origin, { headers: { Cookie: cookie } });
	const issued: ReturnType<typeof decodeJwt>[] = [];
	const gateway = new RepositoryGateway(world.env, Number(world.env.OWNER_ID), (_url, init) => {
		issued.push(decodeJwt(new Headers(init?.headers).get('authorization')?.slice(7) ?? ''));
		return Promise.resolve(Response.json({ message: 'Stop after inspecting the JWT' }, { status: 401 }));
	});
	await Effect.runPromise(
		Effect.gen(function*() {
			const service = yield* Automation;
			yield* TestClock.setTime(epoch);
			expect(yield* administrator(adminRequest, world.env, service.authentication)).toBe(adminSubject);
			expect(
				(yield* workflowIdentity(
					workflowRequest,
					origin,
					Number(world.env.OWNER_ID),
					service.authentication.workflowKeys,
				)).runId,
			).toBe(1);
			yield* gateway.token(repository.name, repository.id).pipe(Effect.result);
			yield* TestClock.adjust('61 minutes');
			for (
				const check of [
					administrator(adminRequest, world.env, service.authentication).pipe(Effect.asVoid),
					workflowIdentity(workflowRequest, origin, Number(world.env.OWNER_ID), service.authentication.workflowKeys)
						.pipe(Effect.asVoid),
				]
			) {
				const result = yield* Effect.result(check.pipe(Effect.asVoid));
				expect(Result.isFailure(result) && result.failure.problem.code).toBe('unauthenticated');
			}
			yield* gateway.token(repository.name, repository.id).pipe(Effect.result);
		}).pipe(Effect.provide(Layer.merge(world.application, TestClock.layer()))),
	);
	expect(issued.map(token => [token.iat, token.exp])).toEqual([
		[epoch / 1000 - 60, epoch / 1000 + 540],
		[epoch / 1000 + 3660 - 60, epoch / 1000 + 3660 + 540],
	]);
});

test('authentication caches JWKS across application layers, isolates transports, and refreshes expired keys', async () => {
	const repository = widget(world.github);
	const token = await world.runToken({ repository, runId: 1, sha: 'a'.repeat(40), file: 'publish.yml' });
	const adminRequest = new Request(origin, { headers: { Cookie: await world.adminCookie() } });
	const workflowRequest = new Request(origin, { headers: { Authorization: `Bearer ${token}` } });
	let unavailable = false;
	const fetched: string[] = [];
	const transport: Fetcher = (input, init) => {
		fetched.push(String(input));
		return unavailable ? Promise.reject(new Error('Issuer unavailable')) : world.network.fetch(input, init);
	};
	const admin = Effect.flatMap(Automation, service => administrator(adminRequest, world.env, service.authentication));
	const workflow = Effect.flatMap(Automation, service =>
		workflowIdentity(
			workflowRequest,
			origin,
			Number(world.env.OWNER_ID),
			service.authentication.workflowKeys,
		));
	const run = <A, E>(effect: Effect.Effect<A, E, Automation>, http = transport) =>
		Effect.runPromise(effect.pipe(Effect.provide(applicationLayerFromUnparsedBindings(world.env, undefined, http))));
	expect(await run(admin)).toBe(adminSubject);
	expect((await run(workflow)).runId).toBe(1);
	unavailable = true;
	expect(await run(admin)).toBe(adminSubject);
	expect((await run(workflow)).runId).toBe(1);
	expect(fetched).toEqual([
		`${issuer}/.well-known/jwks.json`,
		'https://token.actions.githubusercontent.com/.well-known/jwks',
	]);
	const isolated = await run(admin.pipe(Effect.result), (input, init) => transport(input, init));
	expect(Result.isFailure(isolated)).toBe(true);
	expect(fetched).toHaveLength(3);
	world.advance(600001);
	const expired = await run(admin.pipe(Effect.result));
	expect(Result.isFailure(expired)).toBe(true);
	expect(fetched).toHaveLength(4);
	unavailable = false;
	expect(await run(admin)).toBe(adminSubject);
	expect(fetched).toHaveLength(5);
	expect(await run(admin)).toBe(adminSubject);
	expect(fetched).toHaveLength(5);
});

test('concurrent JWKS fetches retain independent cancellation and successful keys remain cached', async () => {
	const repository = widget(world.github);
	const token = await world.runToken({ repository, runId: 1, sha: 'a'.repeat(40), file: 'publish.yml' });
	const adminRequest = new Request(origin, { headers: { Cookie: await world.adminCookie() } });
	const workflowRequest = new Request(origin, { headers: { Authorization: `Bearer ${token}` } });
	for (const kind of ['administrator', 'workflow'] as const) {
		const url = kind === 'administrator'
			? `${issuer}/.well-known/jwks.json`
			: 'https://token.actions.githubusercontent.com/.well-known/jwks';
		const jwks = await (await world.network.fetch(url)).json();
		await Effect.runPromise(Effect.gen(function*() {
			const first = yield* Deferred.make<void>();
			const second = yield* Deferred.make<void>();
			const pending: { signal: AbortSignal | null | undefined; complete: (response: Response) => void }[] = [];
			const transport: Fetcher = (_input, init) => new Promise<Response>((resolve, reject) => {
				const signal = init?.signal;
				signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
				pending.push({ signal, complete: resolve });
				Deferred.doneUnsafe(pending.length === 1 ? first : second, Exit.void);
			});
			const verify = Effect.flatMap(Automation, service =>
				kind === 'administrator'
					? administrator(adminRequest, world.env, service.authentication).pipe(Effect.asVoid)
					: workflowIdentity(workflowRequest, origin, Number(world.env.OWNER_ID), service.authentication.workflowKeys)
						.pipe(Effect.asVoid));
			const check = verify.pipe(Effect.provide(applicationLayerFromUnparsedBindings(world.env, undefined, transport)));
			const interrupted = yield* Effect.forkChild(check);
			yield* Deferred.await(first);
			const successful = yield* Effect.forkChild(check);
			yield* Deferred.await(second);
			yield* Fiber.interrupt(interrupted);
			expect(pending[0]?.signal?.aborted).toBe(true);
			expect(pending[1]?.signal?.aborted).toBe(false);
			pending[1]?.complete(Response.json(jwks));
			yield* Fiber.join(successful);
			yield* check;
			expect(pending).toHaveLength(2);
		}));
	}
});

test('normalization codecs validate their output and round-trip canonical persisted configuration', () => {
	const version = decodeSync(semVer, 'v1.2.3');
	expect(encodeSync(semVer, version)).toBe('1.2.3');
	expect(Schema.encodeUnknownResult(semVer)('not a version')._tag).toBe('Failure');
	const broken = mapped(Schema.String, Schema.String, () => JSON.parse('42'), value => value);
	expect(() => decodeSync(broken, 'input')).toThrow();
	const configuration = decodeSync(configurationSchema, {
		streams: {
			main: {
				release: {
					workflow: {
						file: 'publish.yml',
						setup: { existingTriggers: 'replace-with-dispatch', commands: 'npm publish' },
					},
				},
			},
		},
	});
	const stored = encodeConfigurationV1(configuration);
	expect(decodeSync(storedConfiguration, stored)).toEqual(configuration);
	expect(decodeSync(configurationSchema, encodeSync(configurationSchema, configuration))).toEqual(configuration);
	expect(
		Schema.encodeUnknownResult(storedConfiguration)({ ...configuration, streams: { main: { versioning: 42 } } })._tag,
	).toBe('Failure');
});

test('unreadable stored data stays recoverable while decoder defects escape', async () => {
	const read = (decode: (source: string) => unknown) =>
		Effect.sync(() => readEach(['{'], decode, (_row, error) => ({ kind: 'unreadable', error })));
	expect(await Effect.runPromise(read(JSON.parse))).toEqual([expect.objectContaining({ kind: 'unreadable' })]);
	const bug = new TypeError('decoder bug');
	const exit = await Effect.runPromiseExit(read(() => {
		throw bug;
	}));
	expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
	const repository = widget(world.github);
	const instance = world.coordinators.instance(String(repository.id));
	await instance.startupFinished();
	const value = {
		get id() {
			throw bug;
		},
	};
	spyOn(instance.storage, 'list').mockResolvedValue(new Map([['execution:broken', value]]));
	const rejected: unknown = await instance.object.preparationResults(defaultStreamName, '1.0.0').catch(error => error);
	expect(rejected).toBeInstanceOf(Error);
	expect(rejected instanceof Error && Cause.isCause(rejected.cause) && Cause.hasDies(rejected.cause)).toBe(true);
});

test('failure logs preserve causes and use the supplied application logger', async () => {
	const events: unknown[][] = [];
	const logger = Logger.make(({ message, cause }) => {
		events.push([...(Array.isArray(message) ? message : [message]), cause]);
	});
	const defect = new Error('decoder failed', { cause: new Error('root cause') });
	const response = await Effect.runPromise(
		Effect.gen(function*() {
			yield* logFailure('retry.exhausted', precondition('expected failure'), { repositoryId: 1 });
			return yield* failure(new Request(`${origin}/api/test`), defect, Cause.die(defect));
		}).pipe(Effect.provide(Logger.layer([logger]))),
	);
	expect(response.status).toBe(500);
	expect(events.map(event => event[0])).toEqual(['retry.exhausted', 'request.failed']);
	expect(events[1]?.some(value => Cause.isCause(value) && Cause.pretty(value).includes('root cause'))).toBe(true);
	expect(await response.text()).not.toContain('root cause');
});

test('durable inbox timestamps and alarms use the supplied clock across RPC calls', async () => {
	const storage = world.storage('AutomationCoordinator:1');
	await Effect.runPromise(
		Effect.gen(function*() {
			const clock = yield* Clock.Clock;
			const coordinator = new AutomationCoordinator(
				durableObjectState('1', storage),
				world.env,
				Layer.merge(world.application, Layer.succeed(Clock.Clock, clock)),
			);
			yield* TestClock.setTime(5000);
			yield* Effect.promise(() => coordinator.receive('first', 1, { kind: 'push', ref: 'refs/heads/main' }));
			expect(storage.alarm).toBe(5000);
			yield* TestClock.adjust(1000);
			yield* Effect.promise(() => coordinator.receive('second', 1, { kind: 'push', ref: 'refs/heads/main' }));
			expect(storage.snapshot().get('inbox:first')).toMatchObject({ due: 5000 });
			expect(storage.snapshot().get('inbox:second')).toMatchObject({ due: 6000 });
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
