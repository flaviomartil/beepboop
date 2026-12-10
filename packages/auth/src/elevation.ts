import { Duration, Effect } from 'effect';
import type { EphemeralDocumentStore } from '@/auth/adapters/d1/ephemeral-documents.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { forbidden } from '@/domain/problems/domain-error.ts';

export const elevationLifetime = Duration.minutes(1);

export const grantElevation = Effect.fnUntraced(function*(
	documents: EphemeralDocumentStore,
	subject: string,
): Effect.fn.Return<string, DomainError> {
	const proof = crypto.randomUUID();
	yield* documents.open('elevation', proof, { subject }, elevationLifetime);
	return proof;
});

export const consumeElevation = Effect.fnUntraced(function*(
	documents: EphemeralDocumentStore,
	subject: string,
	proof: string,
): Effect.fn.Return<void, DomainError> {
	const elevation = yield* documents.take('elevation', proof);
	if (elevation === undefined) return yield* forbidden('Fresh authenticator verification required');
	if (elevation.subject !== subject) return yield* forbidden('Invalid authentication proof');
});
