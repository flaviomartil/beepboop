import { expect, test } from 'bun:test';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';

test('structural equality ignores key order and undefined properties', () => {
	expect(structurallyEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
	expect(structurallyEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
	expect(structurallyEqual({ a: 1 }, { a: 1, b: undefined })).toBe(true);
	expect(structurallyEqual('x', 'x')).toBe(true);
	expect(structurallyEqual(null, null)).toBe(true);
});

test('structural equality tells apart values, array order, shapes and kinds', () => {
	expect(structurallyEqual({ a: 1 }, { a: 2 })).toBe(false);
	expect(structurallyEqual({ a: 1 }, { b: 1 })).toBe(false);
	expect(structurallyEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
	expect(structurallyEqual([1, 2], [2, 1])).toBe(false);
	expect(structurallyEqual([1], [1, 2])).toBe(false);
	expect(structurallyEqual([], {})).toBe(false);
	expect(structurallyEqual({}, [])).toBe(false);
	expect(structurallyEqual(null, {})).toBe(false);
	expect(structurallyEqual({}, undefined)).toBe(false);
	expect(structurallyEqual('1', 1)).toBe(false);
});
