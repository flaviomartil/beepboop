import { Clock, Context, Data, Effect, Layer } from 'effect';
import { decode } from '@/domain/parsing/schema-result.ts';
import { preconditionDiagnostic } from '@/domain/problems/diagnostics.ts';
import type { ApiError } from '@/domain/problems/domain-error.ts';
import { DomainError, domainError, invalid, upstream } from '@/domain/problems/domain-error.ts';
import { githubApiOrigin, githubUserAgent } from '@/github/origins.ts';
import { responseJson, responseText, scopedResponse } from '@/kernel/http/body.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { parseRetryAfter } from '@/kernel/http/http-date.ts';
import { retryTransient } from '@/kernel/http/retry.ts';
import type { Contract, Decoded } from '@/kernel/schema/structs.ts';

export type GitHubMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export const githubApiVersion = '2026-03-10';

export interface GitHubRequests {
	call(
		path: string,
		token: string,
		method?: GitHubMethod,
		body?: unknown,
		readOnlyGraphql?: boolean,
	): Effect.Effect<unknown, DomainError>;
	read<S extends Contract>(
		schema: S,
		path: string,
		token: string,
		method?: GitHubMethod,
		body?: unknown,
	): Effect.Effect<Decoded<S>, DomainError>;
}

// GitHub signals a rate limit by GraphQL error type RATE_LIMITED with HTTP 200, or by HTTP 403 or 429 naming the limit.
export function rateLimited(message: string, type?: string): boolean {
	return type === 'RATE_LIMITED' || /rate limit|HTTP 429/i.test(message);
}
function detailOf(body: string): string {
	try {
		const parsed: unknown = JSON.parse(body);
		return typeof parsed === 'object' && parsed !== null && 'message' in parsed
			? String(parsed.message)
			: body.slice(0, 200);
	} catch {
		return body.slice(0, 200);
	}
}

class ServerError extends Data.TaggedError('ServerError')<{ readonly message: string }> {}

function githubRejectionProblem(status: number, message: string, retryAt: number | undefined): ApiError {
	if (retryAt !== undefined) return { code: 'upstream', service: 'github', retryable: true };
	if (status === 401 || status === 403) return { code: 'forbidden', reason: message };
	return { code: 'precondition', diagnostics: [preconditionDiagnostic(message)] };
}

export class GitHubRejection extends DomainError {
	constructor(readonly status: number, message: string, readonly retryAt?: number) {
		super({ problem: githubRejectionProblem(status, message, retryAt), message });
	}
}

export const githubRequest = Effect.fn('GitHub.request')(function*(
	transport: Fetcher,
	path: string,
	token: string,
	method: GitHubMethod = 'GET',
	body?: unknown,
	readOnlyGraphql = false,
) {
	const clock = yield* Clock.Clock;

	if (!path.startsWith('/')) {
		return yield* invalid('Invalid API path');
	}
	if (
		readOnlyGraphql
		&& !(method === 'POST' && path === '/graphql' && typeof body === 'object' && body !== null && 'query' in body
			&& typeof body.query === 'string' && /^\s*query\b/.test(body.query))
	) {
		return yield* invalid('Read-only retries require a GraphQL query');
	}
	const route = `${method} ${path.split('?')[0]}`;
	const reach = Effect.tryPromise({
		try: signal =>
			transport(`${githubApiOrigin}${path}`, {
				method,
				redirect: 'manual',
				signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
				headers: {
					...(token ? { Authorization: `Bearer ${token}` } : {}),
					Accept: 'application/vnd.github+json',
					'X-GitHub-Api-Version': githubApiVersion,
					'User-Agent': githubUserAgent,
					'Content-Type': 'application/json',
				},
				...(body === undefined ? {} : { body: JSON.stringify(body) }),
			}),
		catch: error =>
			upstream('github', `GitHub unreachable on ${route}: ${error instanceof Error ? error.message : String(error)}`),
	});
	const failed = (response: Response) =>
		responseText(response, { maxBytes: 8192 }).pipe(
			Effect.timeout('2 seconds'),
			Effect.map(detailOf),
			Effect.orElseSucceed(() => ''),
			Effect.map(detail => {
				const accepted = response.headers.get('x-accepted-github-permissions');
				return `GitHub HTTP ${response.status} on ${route}${detail ? `: ${detail}` : ''}${
					accepted ? ` (GitHub accepts ${accepted})` : ''
				}`;
			}),
		);
	const safeRead = method === 'GET' || readOnlyGraphql;
	const maxAttempts = 3;
	let attempt = 0;
	const answered = Effect.gen(function*() {
		attempt++;
		const response = yield* scopedResponse(reach);
		if (response.status === 404 && method === 'GET') return null;
		if (!response.ok) {
			if (safeRead && response.status >= 500 && attempt < maxAttempts) {
				return yield* new ServerError({ message: `GitHub HTTP ${response.status} on ${route}` });
			}
			const message = yield* failed(response);
			if (response.status >= 400 && response.status < 500 && response.status !== 408) {
				const retryAt = response.status === 429 || response.status === 403 && rateLimited(message)
					? parseRetryAfter(response.headers.get('retry-after') ?? '', clock.currentTimeMillisUnsafe())
						?? clock.currentTimeMillisUnsafe() + 60_000
					: undefined;
				return yield* new GitHubRejection(response.status, message, retryAt);
			}
			if (response.status >= 500 && safeRead) return yield* new ServerError({ message });
			return yield* response.status >= 500
				? upstream('github', message)
				: domainError({ code: 'precondition', diagnostics: [preconditionDiagnostic(message)] }, message);
		}
		if (response.status === 204) return null;
		return yield* responseJson(response).pipe(
			Effect.mapError(() => upstream('github', `GitHub sent invalid JSON on ${route}`)),
		);
	}).pipe(Effect.scoped);
	return yield* answered.pipe(
		retryTransient<ServerError | DomainError>({
			attempts: maxAttempts,
			delay: 500,
			while: failure => failure._tag === 'ServerError',
		}),
		Effect.catchTag('ServerError', ({ message }) => upstream('github', message)),
	);
});

export class GitHubTransport extends Context.Service<GitHubTransport, GitHubRequests>()(
	'beepboopbot/github/GitHubTransport',
) {}

export function readGitHubResource<S extends Contract>(
	call: GitHubRequests['call'],
	schema: S,
	path: string,
	token: string,
	method?: GitHubMethod,
	body?: unknown,
): Effect.Effect<Decoded<S>, DomainError> {
	return call(path, token, method, body).pipe(Effect.flatMap(value => Effect.fromResult(decode(schema, value))));
}

export function githubRequests(transport: Fetcher): GitHubRequests {
	const call: GitHubRequests['call'] = (path, token, method, body, readOnlyGraphql) =>
		githubRequest(transport, path, token, method, body, readOnlyGraphql);
	return {
		call,
		read: (schema, path, token, method, body) => readGitHubResource(call, schema, path, token, method, body),
	};
}

export function githubTransportLayer(transport: Fetcher): Layer.Layer<GitHubTransport> {
	return Layer.succeed(GitHubTransport, githubRequests(transport));
}
