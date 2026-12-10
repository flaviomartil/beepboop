import type { CLIError } from '@kjanat/dreamcli';
import { Effect, Schema } from 'effect';
import { elevate } from '@/cli/client/elevation.ts';
import {
	invalidRequest,
	localFailure,
	reached,
	refusal,
	rejected,
	unreachable,
	warnOutage,
} from '@/cli/client/errors.ts';
import { login } from '@/cli/client/login.ts';
import type { Session, SessionStore } from '@/cli/client/session-store.ts';
import { readSession, removeSession, saveSession } from '@/cli/client/session-store.ts';
import { stateDirectory } from '@/cli/config.ts';
import type { SecurityKeyPrompts } from '@/cli/fido2/index.ts';
import { failure, signIn } from '@/cli/render/output.ts';
import type { Transport } from '@/contract/client.ts';
import { call, elevatedCall, send } from '@/contract/client.ts';
import type { Route } from '@/contract/routes.ts';
import { responseJson } from '@/kernel/http/body.ts';
import { bearerHeaders } from '@/kernel/http/json-requests.ts';
import type { Contract, Decoded, Encoded } from '@/kernel/schema/structs.ts';
import { looseStruct, safeDecode } from '@/kernel/schema/structs.ts';

export const sessionStatus = looseStruct({ subject: Schema.String });
export type SessionStatus = Decoded<typeof sessionStatus>;

function serverOrigin(value: string): Effect.Effect<string, CLIError> {
	return Effect.gen(function*() {
		const url = yield* Effect.try({
			try: () => new URL(value),
			catch: () => failure('Server must be a URL', 'INVALID_SERVER'),
		});
		if (
			url.protocol !== 'https:'
			&& !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
		) {
			return yield* Effect.fail(failure('Use HTTPS, or HTTP on localhost for development', 'INVALID_SERVER'));
		}
		if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
			return yield* Effect.fail(failure('Server must be an origin, without credentials or a path', 'INVALID_SERVER'));
		}
		return url.origin;
	});
}

export class Client {
	private constructor(
		readonly origin: string,
		private directory: string,
	) {}
	static at(server: string, directory = stateDirectory()): Effect.Effect<Client, CLIError> {
		return serverOrigin(server).pipe(Effect.map(origin => new Client(origin, directory)));
	}
	private store(): SessionStore {
		return { directory: this.directory, origin: this.origin };
	}
	pause(millis: number): Effect.Effect<void> {
		return Effect.sleep(millis);
	}
	save(session: Session): Effect.Effect<void, CLIError> {
		return saveSession(this.store(), session);
	}
	session(): Effect.Effect<Session, CLIError> {
		return readSession(this.store());
	}
	logout(): Effect.Effect<void, CLIError> {
		return Effect.gen({ self: this }, function*() {
			yield* Effect.gen({ self: this }, function*() {
				const session = yield* this.session();
				const response = yield* reached(
					this.transport(session)({ method: 'POST', path: '/auth/cli/logout', body: '{}' }),
				);
				if (response.status !== 401 && !response.ok) return yield* rejected(response);
			}).pipe(Effect.catchIf(error => error.code === 'NOT_SIGNED_IN', () => Effect.void));
			yield* removeSession(this.store());
		});
	}
	private transport(session: Session): Transport {
		return request =>
			send(signal =>
				fetch(`${this.origin}${request.path}`, {
					method: request.method,
					headers: bearerHeaders(session.token),
					...(request.body === undefined ? {} : { body: request.body }),
					redirect: 'error',
					signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
				})
			).pipe(Effect.tap(warnOutage));
	}
	call<Q extends Contract, S extends Contract>(
		route: Route<Q, S>,
		input: Encoded<Q>,
	): Effect.Effect<Decoded<S>, CLIError> {
		return Effect.gen({ self: this }, function*() {
			const transport = this.transport(yield* this.session());
			return yield* call(route, input, transport).pipe(
				Effect.catchTags({
					Unreachable: unreachable,
					InvalidRequest: invalidRequest,
					ApiFailure: error => Effect.fail(refusal(error)),
				}),
			);
		});
	}
	elevatedCall<Q extends Contract, S extends Contract>(
		route: Route<Q, S>,
		input: (proof: string | undefined) => Encoded<Q>,
		prompts: SecurityKeyPrompts<CLIError>,
	): Effect.Effect<Decoded<S>, CLIError> {
		return Effect.gen({ self: this }, function*() {
			const transport = this.transport(yield* this.session());
			return yield* elevatedCall(route, input, transport, Effect.suspend(() => this.elevated(prompts))).pipe(
				Effect.catchTags({
					Unreachable: unreachable,
					InvalidRequest: invalidRequest,
					ApiFailure: error => Effect.fail(refusal(error)),
				}),
			);
		});
	}
	status(): Effect.Effect<SessionStatus, CLIError> {
		return Effect.gen({ self: this }, function*() {
			const session = yield* this.session();
			const response = yield* reached(
				this.transport(session)({ method: 'GET', path: '/auth/cli/status', body: undefined }),
			);
			if (response.status === 401) return yield* Effect.fail(failure('Session revoked', 'SESSION_REVOKED', signIn));
			if (!response.ok) return yield* rejected(response);
			const body = yield* responseJson(response).pipe(Effect.mapError(({ cause }) => localFailure(cause)));
			const parsed = safeDecode(sessionStatus, body);
			if (!parsed.success) return yield* Effect.fail(failure('Invalid session status response', 'INVALID_RESPONSE'));
			return parsed.data;
		});
	}
	elevated(prompts: SecurityKeyPrompts<CLIError>): Effect.Effect<string, CLIError> {
		return elevate(this, prompts);
	}
	login(
		show: (url: string, code: string) => Effect.Effect<void>,
		pending: () => Effect.Effect<void> = () => Effect.void,
		signal = AbortSignal.timeout(300000),
	): Effect.Effect<void, CLIError> {
		return login(this, show, pending, signal);
	}
}
