import { Data, Effect, Schema } from 'effect';
import type { Method, Route } from '@/contract/routes.ts';
import type { ApiError } from '@/domain/problems/domain-error.ts';
import { errorEnvelope } from '@/domain/problems/domain-error.ts';
import { awaitWith } from '@/kernel/errors/refusal.ts';
import { responseJson } from '@/kernel/http/body.ts';
import { isJson } from '@/kernel/http/json-requests.ts';
import type { Contract, Decoded, Encoded } from '@/kernel/schema/structs.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';

export interface Outgoing {
	method: Method;
	path: string;
	body: string | undefined;
}

export class ApiFailure extends Data.TaggedError('ApiFailure')<{
	readonly status: number;
	readonly problem: ApiError | undefined;
	readonly message: string;
}> {}

export class Unreachable extends Data.TaggedError('Unreachable')<{
	readonly message: string;
	readonly cause: unknown;
}> {}

export class InvalidRequest extends Data.TaggedError('InvalidRequest')<{
	readonly path: string;
	readonly message: string;
}> {}

export type Transport = (request: Outgoing) => Effect.Effect<Response, Unreachable>;

const reach = awaitWith((message, cause) => new Unreachable({ message, cause }));

export function send(run: (signal: AbortSignal) => Promise<Response>): Effect.Effect<Response, Unreachable> {
	return reach(run);
}

export function failureOf(response: Response): Effect.Effect<ApiFailure> {
	const fallback = new ApiFailure({
		status: response.status,
		problem: undefined,
		message: `Beepboop request failed (${response.status})`,
	});
	if (!isJson(response)) return Effect.succeed(fallback);
	return responseJson(response).pipe(
		Effect.orElseSucceed(() => undefined),
		Effect.map(body => {
			const parsed = safeDecode(errorEnvelope, body);
			return parsed.success
				? new ApiFailure({ status: response.status, problem: parsed.data.problem, message: parsed.data.error })
				: fallback;
		}),
	);
}

const queryParameters = Schema.Record(
	Schema.String,
	Schema.UndefinedOr(Schema.Union([Schema.String, Schema.Finite, Schema.Boolean])),
);

function encodedQueryString<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	input: Encoded<Q>,
): Effect.Effect<string, InvalidRequest> {
	return Schema.decodeUnknownEffect(route.request)(input).pipe(
		Effect.flatMap(Schema.encodeUnknownEffect(route.request)),
		Effect.flatMap(Schema.decodeUnknownEffect(queryParameters)),
		Effect.map(parameters => {
			const search = new URLSearchParams();
			for (const [name, value] of Object.entries(parameters)) {
				if (value !== undefined) search.set(name, String(value));
			}
			const encoded = search.toString();
			return encoded ? `?${encoded}` : '';
		}),
		Effect.mapError(error => new InvalidRequest({ path: route.path, message: error.message })),
	);
}

export function outgoing<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	input: Encoded<Q>,
): Effect.Effect<Outgoing, InvalidRequest> {
	if (route.method !== 'GET') {
		return Effect.succeed({ method: route.method, path: route.path, body: JSON.stringify(input) });
	}
	return encodedQueryString(route, input).pipe(
		Effect.map(query => ({ method: route.method, path: `${route.path}${query}`, body: undefined })),
	);
}

export function call<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	input: Encoded<Q>,
	transport: Transport,
): Effect.Effect<Decoded<S>, ApiFailure | Unreachable | InvalidRequest> {
	return Effect.gen(function*() {
		const response = yield* transport(yield* outgoing(route, input));
		if (!response.ok) return yield* yield* failureOf(response);
		if (!isJson(response)) {
			return yield* new ApiFailure({
				status: response.status,
				problem: undefined,
				message: 'Beepboop answered without JSON',
			});
		}
		const invalid = () =>
			new ApiFailure({
				status: response.status,
				problem: undefined,
				message: 'Beepboop answered with invalid JSON or an invalid response',
			});
		const body = yield* responseJson(response).pipe(Effect.mapError(invalid));
		const parsed = safeDecode(route.response, body);
		return parsed.success ? parsed.data : yield* invalid();
	});
}
export function elevatedCall<Q extends Contract, S extends Contract, E>(
	route: Route<Q, S>,
	input: (proof: string | undefined) => Encoded<Q>,
	transport: Transport,
	prove: Effect.Effect<string, E>,
): Effect.Effect<Decoded<S>, ApiFailure | Unreachable | InvalidRequest | E> {
	return call(route, input(undefined), transport).pipe(
		Effect.catchIf(
			(error): error is ApiFailure => error._tag === 'ApiFailure' && error.problem?.code === 'security-key-required',
			() => Effect.flatMap(prove, proof => call(route, input(proof), transport)),
		),
	);
}
