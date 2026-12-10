import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { attemptPromise, HostFailure } from '@/host/files.ts';
import { outputEntry, writeOutput } from '@/host/github-output.ts';
import { hostEnvironment } from '@/host/host-environment.ts';

export interface Rendered {
	name: string;
	content: string;
}

export function writeRendered(
	directory: string,
	rendered: Effect.Effect<Rendered, DomainError>,
	log: (line: string) => void,
): Effect.Effect<void, HostFailure> {
	return Effect.gen(function*() {
		const { name, content } = yield* rendered.pipe(
			Effect.mapError(error => new HostFailure({ message: error.detail ?? error.message, cause: error })),
		);
		const path = join(resolve(directory), name);
		yield* attemptPromise(() => writeFile(path, content, { flag: 'wx' }));
		log(path);
		const entry = hostEnvironment().GITHUB_OUTPUT
			? writeOutput('file', path)
			: Effect.fromResult(outputEntry('file', path)).pipe(Effect.flatMap(text =>
				Effect.sync(() => {
					process.stderr.write(text);
				})
			));
		yield* entry.pipe(Effect.mapError(error => new HostFailure({ message: error.message, cause: error })));
	});
}
