import { Schema } from 'effect';
import { DomainError } from '@/domain/problems/domain-error.ts';

export type Readable<T> = { kind: 'readable'; value: T };

export function readOne<R, T, U>(
	row: R,
	decode: (row: R) => T,
	unreadable: (row: R, error: string) => U,
): Readable<T> | U {
	try {
		return { kind: 'readable', value: decode(row) };
	} catch (error) {
		if (!isDecodingFailure(error)) throw error;
		return unreadable(row, decodeError(error));
	}
}
export function readEach<R, T, U>(
	rows: R[],
	decode: (row: R) => T,
	unreadable: (row: R, error: string) => U,
): (Readable<T> | U)[] {
	return rows.map(row => readOne(row, decode, unreadable));
}
export function isDecodingFailure(error: unknown): boolean {
	return error instanceof Schema.SchemaError || error instanceof SyntaxError
		|| (error instanceof DomainError && (error.problem.code === 'invalid' || error.problem.code === 'precondition'));
}
export function decodeError(error: unknown): string {
	if (error instanceof DomainError) return error.detail ?? error.message;
	if (error instanceof Schema.SchemaError) return error.message;
	return error instanceof Error ? error.message : 'Unreadable document';
}
export function readableValues<T>(entries: (Readable<T> | { kind: 'unreadable' })[]): T[] {
	return entries.flatMap(entry => entry.kind === 'readable' ? [entry.value] : []);
}
