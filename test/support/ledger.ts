import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tokenHost, tokenRequest } from '@root/test/support/actions.ts';
import { withConsoleLog, withEnvironment } from '@root/test/support/process.ts';
import type { FakeWorkflowRunIdentity, World } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import type { Invalid } from '@/actions/protocol.ts';
import { call } from '@/actions/session.ts';
import type { Command, Runner } from '@/publication/runner/publish.ts';
import { publishPackages } from '@/publication/runner/publish.ts';

export interface Publishing {
	run: Runner<Invalid>['run'];
	scratch: string;
	credentials?: Record<string, string>;
	provenance?: boolean;
	tarballs?: string;
	exists?: Runner<Invalid>['exists'];
	answer?: (path: `/api/workflow/${string}`, value: unknown) => unknown;
}

export async function withIdentity<A>(
	world: World,
	identity: FakeWorkflowRunIdentity,
	work: () => Promise<A>,
	variables: Record<string, string> = {},
): Promise<A> {
	world.network.serve(tokenHost, async () => Response.json({ value: await world.runToken(identity) }));
	return withEnvironment({ ...tokenRequest, ...variables }, () => withConsoleLog(() => undefined, work));
}

export function workflowCall(world: World, path: `/api/workflow/${string}`, body: unknown) {
	return call(new URL(world.env.APPLICATION_ORIGIN), path, body);
}

export async function publishWith(
	world: World,
	identity: FakeWorkflowRunIdentity,
	executionId: string,
	options: Publishing,
) {
	const logs: string[] = [];
	const runner: Runner<Invalid> = {
		executionId,
		credentials: options.credentials ?? {},
		provenance: options.provenance === true,
		...(options.tarballs ? { tarballs: options.tarballs } : {}),
		call: (path, body) =>
			workflowCall(world, path, body).pipe(Effect.map(value => options.answer ? options.answer(path, value) : value)),
		run: options.run,
		sleep: milliseconds => Effect.sync(() => world.advance(milliseconds)),
		exists: options.exists ?? (() => false),
		now: () => Date.now(),
		log: line => logs.push(line),
	};
	const result = await withIdentity(
		world,
		identity,
		() => Effect.runPromise(Effect.result(publishPackages(runner))),
		{ RUNNER_TEMP: options.scratch },
	);
	return { result, logs };
}

export const crateFields = {
	description: 'A test crate',
	license: 'MIT',
	repository: 'https://github.com/octo/example',
};

export function cargoMetadata(target: string, fields: Record<string, unknown> = crateFields): Command {
	const packages = ['lint-core', 'lint'].map(name => ({ name, ...fields }));
	const metadata = JSON.stringify({ target_directory: target, packages });
	return { code: 0, stdout: metadata, output: metadata };
}

export function crateListing(omitted: readonly string[] = []): Command {
	const files = ['Cargo.toml', 'Cargo.toml.orig', 'LICENSE', 'README.md', 'src/lib.rs'];
	const listing = files.filter(file => !omitted.includes(file)).map(file => `${file}\n`).join('');
	return { code: 0, stdout: listing, output: listing };
}

export function crateBytes(name: string, version: string): string {
	return `${name} ${version}\n`;
}

export function crateArchive(target: string, name: string, version: string): string {
	return join(target, 'package', `${name}-${version}.crate`);
}

export function packCrate(target: string, name: string, version: string): void {
	mkdirSync(join(target, 'package'), { recursive: true });
	writeFileSync(crateArchive(target, name, version), crateBytes(name, version));
}

export function crateChecksum(target: string, name: string, version: string): string {
	return createHash('sha256').update(readFileSync(crateArchive(target, name, version))).digest('hex');
}
