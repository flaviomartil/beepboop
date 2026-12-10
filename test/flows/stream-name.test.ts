import { expect, expectTypeOf, test } from 'bun:test';
import { streamName } from '@root/test/support/streams.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { defaultStreamName, parseStreamName, streamEntries, streamNameSchema } from '@/domain/stream-name.ts';
import { decodeSync, encodeSync } from '@/kernel/schema/structs.ts';

test('a stream name is a branded identifier that encodes as plain text', () => {
	expectTypeOf<string>().not.toExtend<StreamName>();
	expectTypeOf(decodeSync(streamNameSchema, 'docs')).toEqualTypeOf<StreamName>();
	expect(decodeSync(streamNameSchema, 'docs-site')).toBe(streamName('docs-site'));
	expect(encodeSync(streamNameSchema, streamName('docs'))).toBe('docs');
	expect(defaultStreamName).toBe(streamName('main'));
	for (const invalid of ['', 'Main', '1st', 'two words', 'under_score', `a${'b'.repeat(64)}`]) {
		expect(() => decodeSync(streamNameSchema, invalid)).toThrow();
		expect(parseStreamName(invalid)).toBeUndefined();
	}
	expect(parseStreamName('cli')).toBe(streamName('cli'));
});

test('stream entries keep only keys that are stream names', () => {
	const streams: Record<string, number> = { main: 1, 'Not A Stream': 2, docs: 3 };
	expect(streamEntries(streams)).toEqual([[defaultStreamName, 1], [streamName('docs'), 3]]);
});
