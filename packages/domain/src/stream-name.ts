import { Schema } from 'effect';
import { identifierPattern } from '@/kernel/schema/ids.ts';
import { decodeSync, matchesPattern } from '@/kernel/schema/structs.ts';

export const streamNameSchema = Schema.String.check(matchesPattern(identifierPattern)).pipe(
	Schema.brand('StreamName'),
);
export type StreamName = typeof streamNameSchema.Type;
export const isStreamName = Schema.is(streamNameSchema);
export const defaultStreamName: StreamName = decodeSync(streamNameSchema, 'main');
export function parseStreamName(name: string): StreamName | undefined {
	return isStreamName(name) ? name : undefined;
}
export function streamEntries<S>(streams: Readonly<Record<StreamName, S>>): [StreamName, S][] {
	return Object.entries(streams).flatMap(([name, stream]): [StreamName, S][] =>
		isStreamName(name) ? [[name, stream]] : []
	);
}
