import { beforeEach, expect, spyOn, test } from 'bun:test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gitOutput } from '@root/test/support/actions.ts';
import { runCli, savedClient } from '@root/test/support/cli.ts';
import { discoveredWidget } from '@root/test/support/client.ts';
import { eachDirectory } from '@root/test/support/directories.ts';
import { executionIdOf } from '@root/test/support/execution-ids.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { ProjectionBackfill } from '@/automation/projection-backfill.ts';
import type { Client } from '@/cli/client/api.ts';
import { executionSummary } from '@/cli/commands/executions.ts';
import { app } from '@/cli/main.ts';
import type { executionFilter, InputOf } from '@/contract/routes.ts';
import { routes } from '@/contract/routes.ts';
import type { ExecutionView } from '@/contract/views.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableRecord,
	mutableStruct,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';

let world: World, directory: string, client: Client, token: string;
eachWorld(created => {
	world = created;
});
eachDirectory('beepboop-runs-', created => {
	directory = created;
});
beforeEach(async () => {
	({ client, token } = await savedClient(world, directory));
});

async function checkout(name: string) {
	const dir = join(directory, name.replace('/', '-'));
	await mkdir(dir);
	gitOutput(dir, ['init']);
	gitOutput(dir, ['remote', 'add', 'origin', `https://github.com/${name}.git`]);
	return dir;
}
async function listed(args: string[], cwd: string) {
	const spy = spyOn(process, 'cwd').mockReturnValue(cwd);
	try {
		return await runCli(['executions', 'list', '--json', ...args]);
	} finally {
		spy.mockRestore();
	}
}
const ids = (result: { stdout: readonly string[] }) =>
	decodeSync(mutableArray(looseStruct({ id: Schema.String })), JSON.parse(result.stdout.join(''))).map(entry =>
		entry.id
	);

async function prepared() {
	const repository = await discoveredWidget(world, token);
	const request: InputOf<typeof routes.releasesPlan> = {
		repositoryId: repository.id,
		stream: 'main',
		version: { bump: 'patch' },
	};
	const plan = await Effect.runPromise(client.call(routes.releasesPlan, request));
	return Effect.runPromise(
		client.call(routes.releasesPrepare, { ...request, sourceSha: plan.sourceSha, planId: plan.planId }),
	);
}

test('executions list defaults to the checkout repository, and --all, --repository and the environment override it', async () => {
	const run = await prepared();
	const here = await checkout('octo/widget');
	const elsewhere = await checkout('octo/other');
	const outside = join(directory, 'plain');
	await mkdir(outside);
	expect(ids(await listed([], here))).toEqual([run.id]);
	expect(ids(await listed([], elsewhere))).toEqual([]);
	expect(ids(await listed(['--all'], elsewhere))).toEqual([run.id]);
	expect(ids(await listed([], outside))).toEqual([run.id]);
	expect(ids(await listed(['--repository', 'octo/widget'], elsewhere))).toEqual([run.id]);
	expect(ids(await listed(['--repository', 'octo/other'], here))).toEqual([]);
	expect(ids(await listed(['--repository', 'widget'], elsewhere))).toEqual([run.id]);
	expect(ids(await listed(['--repository', 'octo/other', '--all'], here))).toEqual([run.id]);
	const spy = spyOn(process, 'cwd').mockReturnValue(elsewhere);
	try {
		const result = await app.execute(['executions', 'list', '--json'], {
			isTTY: true,
			color: false,
			env: { BEEPBOOP_REPOSITORY: 'octo/widget' },
		});
		expect(ids(result)).toEqual([run.id]);
	} finally {
		spy.mockRestore();
	}
});

test('executions list filters by stream, operation, state, version and limit', async () => {
	const run = await prepared();
	const outside = join(directory, 'plain');
	await mkdir(outside);
	const only = async (...args: string[]) => ids(await listed(args, outside));
	expect(await only('--stream', 'main', '--operation', 'prepare', '--release-version', '1.0.1')).toEqual([run.id]);
	expect(await only('--stream', 'other')).toEqual([]);
	expect(await only('--operation', 'release')).toEqual([]);
	expect(await only('--release-version', '9.9.9')).toEqual([]);
	expect(await only('--state', run.state, '--state', 'failed')).toEqual([run.id]);
	expect(await only('--state', 'failed')).toEqual([]);
	expect(await only('--limit', '1')).toEqual([run.id]);
	for (const limit of ['0', '-1', '1.5', '201', 'many']) {
		const refused = await runCli(['executions', 'list', `--limit=${limit}`, '--server', 'http://127.0.0.1:1']);
		expect([limit, refused.exitCode === 0]).toEqual([limit, false]);
		expect(refused.stderr.join('')).toContain(`Invalid number value '${limit}' for flag --limit`);
	}
	const bad = await runCli(['executions', 'list', '--state', 'sideways']);
	expect(bad.exitCode).not.toBe(0);
	expect(bad.stderr.join('')).toContain('sideways');
	for (
		const args of [
			['executions', 'list', '--operation', 'Not an operation'],
			['executions', 'backfill', 'abc', 'Not an operation'],
		]
	) {
		const refused = await runCli([...args, '--server', 'http://127.0.0.1:1']);
		expect([args, refused.exitCode === 0]).toEqual([args, false]);
		expect(refused.stderr.join('')).toContain(
			'Expected prepare, release or a configured operation name, got Not an operation',
		);
	}
});

test('executions list --json prints a summary, and --full prints the whole record', async () => {
	const run = await prepared();
	const outside = join(directory, 'plain');
	await mkdir(outside);
	const [slim] = decodeSync(
		mutableArray(mutableRecord(Schema.String, Schema.Unknown)),
		JSON.parse((await listed([], outside)).stdout.join('')),
	);
	expect(Object.keys(slim ?? {}).sort()).toEqual(
		['id', 'operation', 'publications', 'repository', 'sourceSha', 'state', 'stream', 'updatedAt', 'version'],
	);
	expect(slim).toMatchObject({ id: run.id, repository: 'octo/widget', operation: 'prepare', version: '1.0.1' });
	const [full] = decodeSync(
		mutableArray(mutableRecord(Schema.String, Schema.Unknown)),
		JSON.parse((await listed(['--full'], outside)).stdout.join('')),
	);
	expect(full).toHaveProperty('requiredPublications');
	expect(full).not.toHaveProperty('configuration');
	expect(full).toHaveProperty('id', run.id);
});

test('executions list matches a renamed repository by identity, whatever name its old executions carry', async () => {
	const run = await prepared();
	await world.db.prepare('UPDATE repositories SET name=? WHERE name=?').bind('octo/renamed', 'octo/widget').run();
	const outside = join(directory, 'plain');
	await mkdir(outside);
	const [listedRun] = decodeSync(
		mutableArray(looseStruct({ id: Schema.String, repository: Schema.String })),
		JSON.parse((await listed(['--repository', 'octo/renamed'], outside)).stdout.join('')),
	);
	expect(listedRun).toMatchObject({ id: run.id, repository: 'octo/widget' });
	expect(ids(await listed(['--repository', 'octo/widget'], outside))).toEqual([]);
});

test('executionSummary keeps only publication ids and outcomes', () => {
	const id = executionIdOf('d');
	const run: ExecutionView = {
		id,
		repositoryId: 1,
		repository: 'octo/tool',
		stream: defaultStreamName,
		operation: 'release',
		state: 'succeeded',
		version: '1.0.0',
		sourceSha: 'a'.repeat(40),
		updatedAt: 1,
		runId: 7,
		publications: [{ id: 'pkg:npm/tool', name: 'tool', manager: 'npm', version: '1.0.0', outcome: 'succeeded' }],
		requiredPublications: 1,
	};
	expect(executionSummary(run)).toEqual({
		id,
		repository: 'octo/tool',
		stream: defaultStreamName,
		operation: 'release',
		state: 'succeeded',
		version: '1.0.0',
		sourceSha: 'a'.repeat(40),
		updatedAt: 1,
		publications: [{ id: 'pkg:npm/tool', outcome: 'succeeded' }],
	});
});

async function crowded() {
	const run = await prepared();
	const row = decodeSync(
		mutableStruct({ document: Schema.String, updated_at: Schema.Finite, state: Schema.String }),
		await world.db.prepare('SELECT document, updated_at, state FROM executions WHERE id=?').bind(run.id).first(),
	);
	const statement = world.db.prepare(
		'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?)',
	);
	await world.db.batch(
		Array.from({ length: 205 }, (_, index) => {
			const stored = decodeSync(mutableStruct({ createdAt: Schema.Finite }), JSON.parse(row.document));
			const document = JSON.stringify({
				...JSON.parse(row.document),
				id: `decoy-${index}`,
				repositoryId: 777,
				repository: 'octo/other',
				state: row.state,
				createdAt: stored.createdAt + 1 + index,
			});
			return statement.bind(`decoy-${index}`, 777, row.state, document, row.updated_at + 1 + index);
		}),
	);
	await Effect.runPromise(new ProjectionBackfill(world.db).drain());
	return run;
}

test('the server filters before its 200-row limit, so busy repositories cannot hide a quiet one', async () => {
	const run = await crowded();
	const everything = await Effect.runPromise(client.call(routes.executionsList, {}));
	expect(everything).toHaveLength(200);
	expect(everything.map(entry => entry.id)).not.toContain(run.id);
	const chosen = await Effect.runPromise(client.call(routes.executionsList, { repository: 'OCTO/Widget' }));
	expect(chosen.map(entry => entry.id)).toEqual([run.id]);
	const other = await Effect.runPromise(client.call(routes.executionsList, { stream: 'main', limit: 3 }));
	expect(other).toHaveLength(3);
	const outside = join(directory, 'plain');
	await mkdir(outside);
	expect(ids(await listed(['--repository', 'octo/widget'], outside))).toEqual([run.id]);
	expect(ids(await listed(['--repository', 'octo/widget', '--state', 'succeeded'], outside))).toEqual([]);
});

test('the server applies stream, operation, state and version filters in SQL and rejects unknown states', async () => {
	const run = await crowded();
	const list = (input: Encoded<typeof executionFilter>) =>
		Effect.runPromise(client.call(routes.executionsList, input)).then(rows => rows.map(entry => entry.id));
	expect(await list({ repository: 'octo/widget', stream: 'main', operation: run.operation, version: '1.0.1' })).toEqual(
		[
			run.id,
		],
	);
	expect(await list({ repository: 'octo/widget', stream: 'nope' })).toEqual([]);
	expect(await list({ repository: 'octo/widget', operation: 'release' })).toEqual([]);
	expect(await list({ repository: 'octo/widget', version: '9.9.9' })).toEqual([]);
	expect(await list({ repository: 'octo/widget', states: `failed,${run.state}` })).toEqual([run.id]);
	expect(await list({ repository: 'octo/widget', states: 'failed' })).toEqual([]);
	expect(await list({ stream: 'main', states: run.state, limit: 2 })).toHaveLength(2);
	await expect(list({ states: 'sideways' })).rejects.toThrow();
});
