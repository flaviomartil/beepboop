import { Effect } from 'effect';
import type { VerifiedJwt, VerifyJwtOptions } from 'micro509/jose';
import { verifyJwt } from 'micro509/jose';
import { fromPromise, toDomainError } from '@/domain/problems/classify.ts';
import type { DomainError, IdentityIssuer } from '@/domain/problems/domain-error.ts';
import { unauthenticated, upstream } from '@/domain/problems/domain-error.ts';

export const maximumTokenLength = 20_000;

export function verified(
	token: string,
	issuer: IdentityIssuer,
	options: Omit<VerifyJwtOptions, 'signal'>,
): Effect.Effect<VerifiedJwt, DomainError> {
	return fromPromise(signal => verifyJwt(token, { ...options, signal })).pipe(Effect.flatMap(result => {
		if (result.ok) return Effect.succeed(result.value);
		switch (result.code) {
			case 'aborted':
				return Effect.interrupt;
			case 'invalid_options':
			case 'key_resolution_failed':
				return Effect.fail(toDomainError(new Error(result.message)));
			case 'jwks_unavailable':
				return Effect.fail(upstream(issuer, result.message));
			default:
				return Effect.fail(unauthenticated(result.message));
		}
	}));
}

export function withinTokenLength(token: string | undefined): token is string {
	return !!token && token.length <= maximumTokenLength;
}
