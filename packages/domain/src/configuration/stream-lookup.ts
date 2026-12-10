import { Effect } from 'effect';
import type { Configuration, Stream } from '@/domain/configuration/schema.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { notFound } from '@/domain/problems/domain-error.ts';
import type { StreamName } from '@/domain/stream-name.ts';

export function configuredStream(
	configuration: Configuration | undefined,
	name: StreamName,
): Effect.Effect<Stream, DomainError> {
	const stream = configuration && Object.hasOwn(configuration.streams, name) ? configuration.streams[name] : undefined;
	return stream ? Effect.succeed(stream) : Effect.fail(notFound('stream', `Unknown stream ${name}`, name));
}
