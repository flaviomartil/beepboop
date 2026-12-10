import { CLIError } from '@kjanat/dreamcli';
import { Context, Effect } from 'effect';
import { failure, signIn } from '@/cli/render/output.ts';
import type { ApiFailure, InvalidRequest, Unreachable } from '@/contract/client.ts';
import { failureOf } from '@/contract/client.ts';
import type { ErrorCode } from '@/domain/problems/domain-error.ts';

const codes = {
	unauthenticated: 'SESSION_REVOKED',
	forbidden: 'FORBIDDEN',
	'security-key-required': 'SECURITY_KEY_REQUIRED',
	'not-found': 'NOT_FOUND',
	'method-not-allowed': 'UNSUPPORTED',
	invalid: 'INVALID_REQUEST',
	conflict: 'CONFLICT',
	precondition: 'PRECONDITION',
	upstream: 'UPSTREAM_UNAVAILABLE',
	internal: 'SERVER_ERROR',
} as const satisfies Record<ErrorCode, string>;

export function reportOutageOnce(write: (warning: string) => void): (notice: string) => void {
	let warned = false;
	return notice => {
		if (warned) return;
		warned = true;
		write(`warning: ${notice}`);
	};
}

export const ReportOutage = Context.Reference<(notice: string) => void>('beepboop/cli/ReportOutage', {
	defaultValue: () => reportOutageOnce(warning => process.stderr.write(`${warning}\n`)),
});

export const warnOutage = Effect.fnUntraced(function*(response: Response) {
	const notice = response.headers.get('beepboop-github-status');
	if (notice) (yield* ReportOutage)(notice);
});
export function localFailure(error: unknown): CLIError {
	return failure(error instanceof Error ? error.message : String(error), 'LOCAL_IO');
}
export function local<A>(run: (signal: AbortSignal) => Promise<A>): Effect.Effect<A, CLIError> {
	return Effect.tryPromise({
		try: run,
		catch: localFailure,
	});
}
export function refusal(error: ApiFailure): CLIError {
	return error.status === 401
		? failure('Session revoked', 'SESSION_REVOKED', signIn)
		: new CLIError(error.message, {
			code: error.problem ? codes[error.problem.code] : `HTTP_${error.status}`,
			details: { status: error.status, ...(error.problem ? { problem: error.problem } : {}) },
		});
}
export function invalidRequest(error: InvalidRequest): Effect.Effect<never, CLIError> {
	return Effect.fail(failure(`Invalid ${error.path} request: ${error.message}`, 'INVALID_REQUEST'));
}
export function unreachable(error: Unreachable): Effect.Effect<never, CLIError> {
	return Effect.fail(failure(error.message, 'UNREACHABLE'));
}
export function reached<A>(effect: Effect.Effect<A, Unreachable>): Effect.Effect<A, CLIError> {
	return Effect.catch(effect, unreachable);
}
export function rejected(response: Response): Effect.Effect<never, CLIError> {
	return failureOf(response).pipe(
		Effect.flatMap(problem => Effect.fail(refusal(problem))),
	);
}
