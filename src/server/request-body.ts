import { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { boundedBytes } from '@/kernel/http/body.ts';

const maxRequestBytes = 1_048_576;

export function requestBody(request: Request): Effect.Effect<Uint8Array<ArrayBuffer>, DomainError> {
	if (!request.body) return precondition('Missing body');
	return boundedBytes(request, maxRequestBytes).pipe(
		Effect.mapError(error => precondition(error._tag === 'BodyTooLarge' ? 'Body too large' : 'Unreadable body')),
	);
}
