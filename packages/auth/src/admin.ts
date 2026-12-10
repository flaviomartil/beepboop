import { Clock, Effect, Schema } from 'effect';
import { cliSubject } from '@/auth/cli-sessions.ts';
import { accessCookie, cookie } from '@/auth/cookies.ts';
import { verified, withinTokenLength } from '@/auth/jwt.ts';
import type { AuthBindings, AuthenticationDependencies } from '@/auth/service.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { forbidden, unauthenticated } from '@/domain/problems/domain-error.ts';
import type { StartOrigin } from '@/domain/release-start.ts';

const administratorClaims = Schema.Struct({
	mode: Schema.Literal('access'),
	type: Schema.Literal('user'),
	sub: Schema.String,
});
const decodeAdministratorClaims = Schema.decodeUnknownEffect(administratorClaims);

export type AdminOrigin = Exclude<StartOrigin, 'action'>;

export function adminOrigin(request: Request): AdminOrigin {
	return request.headers.has('authorization') ? 'cli' : 'dashboard';
}

export function administrator(
	request: Request,
	env:
		& Pick<AuthBindings, 'APPLICATION_ORIGIN' | 'OPENAUTH_ISSUER' | 'OPENAUTH_CLIENT_ID' | 'ADMIN_SUBJECT'>
		& Partial<Pick<AuthBindings, 'DB'>>,
	dependencies: AuthenticationDependencies,
): Effect.Effect<string, DomainError> {
	return Effect.gen(function*() {
		if (adminOrigin(request) === 'cli') return yield* cliSubject(request, env, dependencies.cliSessions);
		const token = cookie(request, accessCookie);
		if (!withinTokenLength(token)) return yield* unauthenticated('Administrator login required');
		const now = yield* Clock.currentTimeMillis;
		const { claims } = yield* verified(token, 'openauth', {
			key: dependencies.administratorKeys,
			algorithms: ['ES256', 'RS256'],
			tokenType: { unchecked: true },
			claims: {
				issuer: env.OPENAUTH_ISSUER,
				now: () => new Date(now),
				audience: env.OPENAUTH_CLIENT_ID,
				requiredClaims: ['exp', 'sub'],
				futureIssuedAt: 'allow',
			},
		});
		const payload = yield* decodeAdministratorClaims(claims).pipe(
			Effect.mapError(() => unauthenticated('Administrator access token required')),
		);
		if (!env.ADMIN_SUBJECT || payload.sub !== env.ADMIN_SUBJECT) {
			return yield* forbidden('Administrator access denied');
		}
		if (request.method !== 'GET' && request.headers.get('origin') !== env.APPLICATION_ORIGIN) {
			return yield* forbidden('Invalid request origin');
		}
		return payload.sub;
	});
}
