import { readFile } from 'node:fs/promises';
import type { Effect } from 'effect';
import { Data } from 'effect';
import { awaitWith, errorMessage } from '@/kernel/errors/refusal.ts';
import { parseWith } from '@/kernel/schema/decode.ts';

export class HostFailure
	extends Data.TaggedError('HostFailure')<{ readonly message: string; readonly cause?: unknown }>
{}

function hostFailure(message: string, cause: unknown): HostFailure {
	return new HostFailure({ message, cause });
}

export const attemptPromise = awaitWith(hostFailure);

export const parse = parseWith(cause => hostFailure(errorMessage(cause), cause));

export function readJson(path: string): Effect.Effect<unknown, HostFailure> {
	return attemptPromise((): Promise<unknown> => Bun.file(path).json());
}

export function readText(path: string): Effect.Effect<string, HostFailure> {
	return attemptPromise(() => readFile(path, 'utf8'));
}
