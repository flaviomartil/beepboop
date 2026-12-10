import type { StreamName } from '@/domain/stream-name.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

export function streamName(name: string): StreamName {
	return decodeSync(streamNameSchema, name);
}
