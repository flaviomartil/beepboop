import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Scope } from 'effect';
import { Data, Effect } from 'effect';
import type { HostFailure } from '@/host/files.ts';
import { readJson as readHostJson } from '@/host/files.ts';
import { runMain } from '@/host/main.ts';
import { terminate } from '@/host/process.ts';
import { awaitWith, errorMessage, failWith } from '@/kernel/errors/refusal.ts';
import { parseWith } from '@/kernel/schema/decode.ts';

export class ToolFailure
	extends Data.TaggedError('ToolFailure')<{ readonly message: string; readonly cause?: unknown }>
{}

function toolFailure(cause: unknown): ToolFailure {
	return new ToolFailure({ message: errorMessage(cause), cause });
}

function fromHost(failure: HostFailure): ToolFailure {
	return new ToolFailure({ message: failure.message, cause: failure.cause });
}

export const refuse = failWith(text => new ToolFailure({ message: text }));

export function attempt<A>(run: () => A): Effect.Effect<A, ToolFailure> {
	return Effect.try({ try: run, catch: toolFailure });
}

export const attemptPromise = awaitWith((message, cause) => new ToolFailure({ message, cause }));

export const parse = parseWith(toolFailure);

export function readJson(path: string): Effect.Effect<unknown, ToolFailure> {
	return readHostJson(path).pipe(Effect.mapError(fromHost));
}

export function readText(path: string): Effect.Effect<string | undefined, ToolFailure> {
	return attemptPromise(async () => {
		const file = Bun.file(path);
		return await file.exists() ? file.text() : undefined;
	});
}

export interface Command {
	readonly cwd?: string;
	readonly env?: Record<string, string | undefined>;
	readonly stdin?: string;
}

function spawn(args: string[], options: Command, stdin: 'inherit' | 'ignore', stdout: 'inherit' | 'pipe') {
	return Bun.spawn(args, {
		cwd: options.cwd,
		env: options.env,
		stdin: options.stdin === undefined ? stdin : new Blob([options.stdin]),
		stdout,
		stderr: 'inherit',
	});
}

function command<A>(
	args: string[],
	options: Command,
	stdin: 'inherit' | 'ignore',
	stdout: 'inherit' | 'pipe',
	read: (child: ReturnType<typeof spawn>) => Promise<A>,
): Effect.Effect<A, ToolFailure> {
	return Effect.acquireUseRelease(
		attempt(() => spawn(args, options, stdin, stdout)),
		child => attemptPromise(async () => {
			const [value, code] = await Promise.all([read(child), child.exited]);
			if (code !== 0) throw new Error(`${args[0]} failed (exit ${code})`);
			return value;
		}),
		terminate,
	);
}

export function run(args: string[], options: Command = {}): Effect.Effect<void, ToolFailure> {
	return command(args, options, 'inherit', 'inherit', () => Promise.resolve());
}

export function capture(args: string[], options: Command = {}): Effect.Effect<string, ToolFailure> {
	return command(args, options, 'ignore', 'pipe', child => new Response(child.stdout).text());
}

export function captureMatches(args: string[], options: Command = {}): Effect.Effect<string, ToolFailure> {
	return Effect.acquireUseRelease(
		attempt(() =>
			Bun.spawn(args, { cwd: options.cwd, env: options.env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
		),
		child => attemptPromise(async () => {
			const [stdout, stderr, code] = await Promise.all([
				new Response(child.stdout).text(),
				new Response(child.stderr).text(),
				child.exited,
			]);
			const errors = [...new Set(stderr.split('\n').map(line => line.trim()).filter(Boolean))];
			if (code > 1 || errors.length) throw new Error(errors.join('; ') || `${args[0]} failed (exit ${code})`);
			return stdout;
		}),
		terminate,
	);
}

export function checkArguments(allowPositionals: boolean) {
	return attempt(() =>
		parseArgs({ args: Bun.argv.slice(2), options: { check: { type: 'boolean' } }, allowPositionals, strict: true })
	);
}

export function format(path: string, source: string): Effect.Effect<string, ToolFailure> {
	return capture(['bunx', 'kfmt', '--stdin', path], { stdin: source });
}

export function temporaryDirectory(prefix: string): Effect.Effect<string, ToolFailure, Scope.Scope> {
	return Effect.acquireRelease(
		attemptPromise(() => mkdtemp(join(tmpdir(), prefix))),
		directory => Effect.promise(() => rm(directory, { recursive: true, force: true })),
	);
}

export { runMain as main };
