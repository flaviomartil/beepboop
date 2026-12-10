import { expect, test } from 'bun:test';
import { defined } from '@root/test/support/defined.ts';

test('defined returns a present value and throws on undefined or null', () => {
	expect(defined(0)).toBe(0);
	expect(() => defined(undefined)).toThrow('Expected a value, got undefined');
	expect(() => defined(null)).toThrow('Expected a value, got null');
});
