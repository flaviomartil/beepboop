import { Effect } from 'effect';
import type { CliSessionStore } from '@/auth/adapters/d1/cli-sessions.ts';
import type { AuthBindings } from '@/auth/service.ts';
import { cliTokenPattern } from '@/auth/session-secrets.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { unauthenticated } from '@/domain/problems/domain-error.ts';
import { sha256Hex } from '@/kernel/crypto/sha256.ts';

type CliEnvironment = Pick<AuthBindings, 'ADMIN_SUBJECT'> & Partial<Pick<AuthBindings, 'DB'>>;
export function cliBearer(request: Request): string | undefined {
	const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
	return token !== undefined && cliTokenPattern.test(token) ? token : undefined;
}
export function cliSubject(
	request: Request,
	env: CliEnvironment,
	sessions: CliSessionStore,
): Effect.Effect<string, DomainError> {
	return Effect.gen(function*() {
		const token = cliBearer(request);
		if (token === undefined) return yield* unauthenticated('CLI login required');
		const hash = yield* fromPromise(() => sha256Hex(token));
		const subject = yield* sessions.subject(hash);
		if (!subject || !env.ADMIN_SUBJECT || subject !== env.ADMIN_SUBJECT) {
			return yield* unauthenticated('CLI session revoked; run beepboop auth login');
		}
		return subject;
	});
}
