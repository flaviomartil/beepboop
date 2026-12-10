import { expect, test } from 'bun:test';
import { begin, configuredOperationNamed } from '@root/test/support/actions.ts';
import { defined } from '@root/test/support/defined.ts';
import { executionIdOf, operationOf } from '@root/test/support/execution-ids.ts';
import type { Repository } from '@root/test/support/github.ts';
import { bearer, field } from '@root/test/support/http.ts';
import { runWorkflow } from '@root/test/support/repositories.ts';
import { applyChoices, applySetup, discoverSetup, previewSetup } from '@root/test/support/setup.ts';
import { streamName } from '@root/test/support/streams.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { Automation } from '@/automation/service.ts';
import { requireReady } from '@/domain/repository.ts';
import { updateBranch } from '@/domain/setup-branches.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { parseSetupPlan } from '@/domain/setup-plan.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { sha256Hex } from '@/kernel/crypto/sha256.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableRecord,
	mutableStruct,
	preserveUnknown,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';
import { migrateStoredExecutionsToReleaseStageName } from '@/persistence/durable/release-stage-name.ts';
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import { Keys } from '@/release/adapters/do/keys.ts';
import { runFailedNote } from '@/release/domain/execution/execution.ts';
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

let world: World;
eachWorld(created => {
	world = created;
});

function workflow(on: string, run: string): string {
	return `name: Release\n${runWorkflow(on, run)}`;
}

function npmRelease(name: string, version: string, on: string, run = 'npm publish'): Repository {
	return world.github.create(`octo/${name}`, {
		'package.json': JSON.stringify({ name, version }),
		'.github/workflows/release.yml': workflow(on, run),
	});
}

function observedOnly(choices: SetupChoices): SetupChoices {
	return {
		...choices,
		streams: choices.streams.map(({ prepare: _prepare, release: _release, ...stream }) => ({
			...stream,
			...(stream.observe ? { observe: stream.observe.map(({ needs: _needs, ...binding }) => binding) } : {}),
		})),
	};
}

async function adopt(repository: Repository, observed = false) {
	const api = bearer(world, await world.cliSession());
	const plan = await discoverSetup(api, repository.name);
	expect(plan.blockers).toEqual([]);
	const choices = observed ? observedOnly(plan.choices) : plan.choices;
	const reviewed = observed ? await previewSetup(api, repository.name, choices) : plan;
	expect(reviewed.blockers).toEqual([]);
	const applied = await applySetup(api, repository.name, reviewed, choices);
	expect(applied.status).toBe(200);
	world.github.merge(repository, 1);
	const reopened = await discoverSetup(api, repository.name);
	return { plan, reopened };
}

async function observe(
	repository: Repository,
	event: string,
	branch: string,
	path = '.github/workflows/release.yml',
): Promise<Execution[]> {
	const run = {
		id: 9000 + repository.runs.length,
		createdAt: '2026-01-01T00:00:00Z',
		path,
		event,
		headSha: world.github.head(repository),
		headBranch: branch,
		status: 'completed' as const,
		conclusion: 'success',
		attempt: 1,
		title: 'Release',
		inputs: {},
	};
	repository.runs.push(run);
	await world.workflowRun(repository, run, 'success', event);
	await world.wait(2_000);
	const journal = await world.coordinator(repository).exportJournal();
	return journal.filter(entry => entry.key.startsWith('execution:')).map(entry => decodeExecutionV1(entry.value));
}

test('an adopted prefixed tag family is observed with its version and publication', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan, reopened } = await adopt(repository, true);
	const binding = {
		name: 'observe-release',
		file: 'release.yml',
		ref: 'refs/tags/widget-v*',
		publications: ['pkg:npm/widget'],
	};
	expect(plan.choices.streams[0]?.observe).toEqual([{ ...binding, needs: ['release'] }]);
	expect(reopened.choices.streams[0]?.observe).toEqual([binding]);
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const [execution, ...rest] = await observe(repository, 'push', 'widget-v1.2.0');
	expect(rest).toEqual([]);
	expect(execution?.version).toBe('1.2.0');
	expect(execution?.publications.map(publication => [publication.id, publication.outcome])).toEqual([
		['pkg:npm/widget', 'succeeded'],
	]);
});

test('a manually dispatched release takes its version from the manifest', async () => {
	const repository = npmRelease('cli', '2.0.0', '{ workflow_dispatch: {} }');
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe).toEqual([
		{ name: 'observe-release', file: 'release.yml', publications: ['pkg:npm/cli'] },
	]);
	world.npm.publish('cli', '2.0.0');
	const [dispatched] = await observe(repository, 'workflow_dispatch', 'main');
	expect(dispatched?.version).toBeUndefined();
	expect(dispatched?.publications.map(publication => [publication.id, publication.version, publication.outcome]))
		.toEqual([['pkg:npm/cli', '2.0.0', 'succeeded']]);
	const executions = await observe(repository, 'workflow_run', 'main');
	expect(executions).toHaveLength(2);
	const triggered = executions.find(execution => execution.id !== dispatched?.id);
	expect(triggered?.publications.map(publication => [publication.id, publication.version, publication.outcome]))
		.toEqual([['pkg:npm/cli', '2.0.0', 'succeeded']]);
	expect(triggered?.state).toBe('succeeded');
});

test('a tag prefix with a directory is proposed, applied and restored', async () => {
	const repository = world.github.create('octo/tools', {
		'Cargo.toml': '[package]\nname = "tools"\nversion = "0.1.0"\npublish = false\n',
		'.github/workflows/release.yml': workflow(
			"{ push: { tags: 'tools/v*' } }",
			'gh release create "$GITHUB_REF_NAME" plugin.wasm',
		),
	});
	const { plan, reopened } = await adopt(repository);
	expect(plan.choices.streams[0]?.versionSource).toEqual({ kind: 'tags', prefix: 'tools/v' });
	expect(plan.choices.streams[0]?.observe?.[0]?.ref).toBe('refs/tags/tools/v*');
	expect(reopened.choices.streams).toEqual(plan.choices.streams);
	expect(reopened.blockers).toEqual([]);
	repository.refs.set('tags/tools/v0.2.0', world.github.head(repository));
	const [execution] = await observe(repository, 'push', 'tools/v0.2.0');
	expect(execution?.version).toBe('0.2.0');
});

test('a dispatch at a prefixed tag is observed as that release', async () => {
	const repository = world.github.create('octo/tools', {
		'Cargo.toml': '[package]\nname = "tools"\nversion = "0.1.0"\npublish = false\n',
		'.github/workflows/release.yml': workflow(
			"{ push: { tags: 'tools/v*' }, workflow_dispatch: {} }",
			'gh release create "$GITHUB_REF_NAME" plugin.wasm',
		),
	});
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe?.map(binding => binding.ref)).toContain('refs/tags/tools/v*');
	repository.refs.set('tags/tools/v0.2.0', world.github.head(repository));
	const executions = await observe(repository, 'workflow_dispatch', 'tools/v0.2.0');
	expect(executions.map(execution => execution.version)).toEqual(['0.2.0']);
});

test('a workflow with tag and dispatch triggers is observed once, on its tags', async () => {
	const repository = npmRelease(
		'widget',
		'1.2.0',
		"{ push: { tags: ['widget-v*'] }, workflow_dispatch: { inputs: { registry: { type: string } } } }",
	);
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe).toEqual([
		{
			name: 'observe-release',
			file: 'release.yml',
			ref: 'refs/tags/widget-v*',
			publications: ['pkg:npm/widget'],
			needs: ['release'],
		},
	]);
});

test('reopening setup keeps the implicit coverage of an observe binding', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan } = await adopt(repository);
	const [stream] = plan.choices.streams;
	if (!stream) throw new Error('Expected an adopted stream');
	const path = ['.github', 'beepboop.json'].join('/');
	const stored = decodeSync(
		mutableStruct({
			streams: mutableRecord(
				Schema.String,
				mutableStruct({ workflows: mutableRecord(Schema.String, mutableRecord(Schema.String, Schema.Unknown)) }).pipe(
					preserveUnknown,
				),
			),
		}).pipe(preserveUnknown),
		JSON.parse(world.github.file(repository, path) ?? '{}'),
	);
	const current = stored.streams[stream.name];
	if (!current) throw new Error('Expected the stored stream');
	const { packages: _packages, ...rest } = current;
	const workflows = Object.fromEntries(
		Object.entries(current.workflows).map(([name, { publications: _publications, ...binding }]) => [name, binding]),
	);
	world.github.push(
		repository,
		{ [path]: JSON.stringify({ ...stored, streams: { ...stored.streams, [stream.name]: { ...rest, workflows } } }) },
		'Drop explicit coverage',
	);
	const api = bearer(world, await world.cliSession());
	const reopened = await discoverSetup(api, repository.name);
	expect(reopened.choices.streams[0]?.packages).toEqual(['pkg:npm/widget']);
	expect(reopened.choices.streams[0]?.observe?.map(binding => binding.publications)).toEqual([['pkg:npm/widget']]);
});

test('a manual dispatch of a branch publisher verifies its publications', async () => {
	const repository = npmRelease('branch', '3.0.0', '{ push: { branches: [main] }, workflow_dispatch: {} }');
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe).toEqual([
		{ name: 'observe-release', file: 'release.yml', ref: 'refs/heads/main', publications: ['pkg:npm/branch'] },
	]);
	world.npm.publish('branch', '3.0.0');
	const [execution] = await observe(repository, 'workflow_dispatch', 'main');
	expect(execution?.runCreatedAt).toBe(Date.UTC(2026, 0, 1));
	expect(execution?.publications.map(publication => [publication.id, publication.version, publication.outcome]))
		.toEqual([['pkg:npm/branch', '3.0.0', 'succeeded']]);
	const pushed = (await observe(repository, 'push', 'main')).find(candidate => candidate.id !== execution?.id);
	expect(pushed?.publications.map(publication => [publication.id, publication.version, publication.outcome]))
		.toEqual([['pkg:npm/branch', '3.0.0', 'succeeded']]);
	expect(pushed?.state).toBe('succeeded');
});

test('setup accepts the shorthand refs that configuration accepts', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { reopened } = await adopt(repository);
	const [stream] = reopened.choices.streams;
	if (!stream?.observe) throw new Error('Expected an observed stream');
	const choices: SetupChoices = {
		streams: [{ ...stream, observe: stream.observe.map(binding => ({ ...binding, ref: 'widget-v*' })) }],
	};
	const api = bearer(world, await world.cliSession());
	const preview = await api('/api/repositories/setup/preview', { repository: repository.name, choices });
	expect(preview.status).toBe(200);
	const plan = await Effect.runPromise(parseSetupPlan(preview.body));
	expect(plan.blockers).toEqual([]);
	expect(plan.choices.streams[0]?.observe?.map(binding => binding.ref)).toEqual(['widget-v*']);
});

async function pin(
	repository: Repository,
	plan: { choices: SetupChoices },
	ref: string,
): Promise<void> {
	const [stream] = plan.choices.streams;
	if (!stream) throw new Error('Expected an adopted stream');
	const path = ['.github', 'beepboop.json'].join('/');
	const stored = decodeSync(
		mutableStruct({
			streams: mutableRecord(
				Schema.String,
				mutableStruct({ workflows: mutableRecord(Schema.String, mutableRecord(Schema.String, Schema.Unknown)) }).pipe(
					preserveUnknown,
				),
			),
		}).pipe(preserveUnknown),
		JSON.parse(world.github.file(repository, path) ?? '{}'),
	);
	const current = stored.streams[stream.name];
	if (!current) throw new Error('Expected the stored stream');
	const workflows = Object.fromEntries(
		Object.entries(current.workflows).map(([name, binding]) => [name, { ...binding, ref }]),
	);
	world.github.push(
		repository,
		{ [path]: JSON.stringify({ ...stored, streams: { ...stored.streams, [stream.name]: { ...current, workflows } } }) },
		'Pin the release tag',
	);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
}

test('an observe binding on an exact tag keeps the tag version', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan } = await adopt(repository);
	await pin(repository, plan, 'refs/tags/widget-v1.2.0');
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const execution = (await observe(repository, 'push', 'widget-v1.2.0')).find(entry =>
		entry.operation === 'observe-release'
	);
	expect(execution?.version).toBe('1.2.0');
	expect(execution?.publications.map(publication => [publication.id, publication.outcome])).toEqual([
		['pkg:npm/widget', 'succeeded'],
	]);
});

test('an observe binding on a shorthand tag glob keeps the tag version', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan } = await adopt(repository);
	await pin(repository, plan, 'widget-v*');
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const [execution] = await observe(repository, 'push', 'widget-v1.2.0');
	expect(execution?.version).toBe('1.2.0');
	expect(execution?.publications.map(publication => [publication.id, publication.outcome])).toEqual([
		['pkg:npm/widget', 'succeeded'],
	]);
});

test('an observe binding on a numbered tag glob keeps every version component', async () => {
	const repository = npmRelease('widget', '1.2.3', "{ push: { tags: ['v*'] } }");
	const { plan } = await adopt(repository, true);
	await pin(repository, plan, 'refs/tags/v1.*');
	world.npm.publish('widget', '1.2.3');
	repository.refs.set('tags/v1.2.3', world.github.head(repository));
	const [execution] = await observe(repository, 'push', 'v1.2.3');
	expect(execution?.version).toBe('1.2.3');
	expect(execution?.state).toBe('succeeded');
});

test('a placeholder manifest version is verified at the release version', async () => {
	const repository = npmRelease('widget', '0.0.0', "{ push: { tags: ['v*'] } }");
	await adopt(repository);
	world.npm.publish('widget', '1.2.3');
	repository.refs.set('tags/v1.2.3', world.github.head(repository));
	const [execution] = await observe(repository, 'push', 'v1.2.3');
	expect(execution?.version).toBe('1.2.3');
	expect(execution?.state).toBe('succeeded');
	expect(execution?.publications.map(publication => [publication.id, publication.version, publication.outcome]))
		.toEqual([['pkg:npm/widget', '1.2.3', 'succeeded']]);
});

async function complete(
	repository: Repository,
	run: { id: number; event: string; branch: string; conclusion: string; attempt: number; path?: string },
): Promise<Execution[]> {
	const path = run.path ?? '.github/workflows/release.yml';
	const existing = repository.runs.find(entry => entry.id === run.id);
	if (existing) {
		existing.status = 'completed';
		existing.conclusion = run.conclusion;
		existing.attempt = run.attempt;
	} else {
		repository.runs.push({
			id: run.id,
			path,
			event: run.event,
			headSha: world.github.head(repository),
			headBranch: run.branch,
			status: 'completed',
			conclusion: run.conclusion,
			attempt: run.attempt,
			title: 'Release',
			inputs: {},
		});
	}
	await world.workflowRun(repository, { id: run.id, path }, run.conclusion, run.event);
	await world.wait(2_000);
	const journal = await world.coordinator(repository).exportJournal();
	return journal.filter(entry => entry.key.startsWith('execution:')).map(entry => decodeExecutionV1(entry.value));
}

test.each([
	['both historical executions', true],
	['only the historical release execution', false],
])(
	'replaying observed workflows after a release name collision with %s preserves execution IDs',
	async (_, seedSibling) => {
		const release = { file: 'release.yml', mode: 'observe', inputs: {}, required: true, publications: [] };
		const configuration = {
			extends: [],
			managers: ['npm'],
			subscriptions: [],
			streams: {
				main: {
					prepare: { version: 'manual' },
					promote: {},
					concurrency: 'queue',
					credentials: [],
					workflows: { release, 'observe-release': release },
				},
			},
		};
		const repository = world.github.create('octo/widget', {
			'package.json': '{"name":"widget","version":"1.0.0"}',
			'.github/beepboop.json': JSON.stringify(configuration),
			'.github/workflows/release.yml': workflow('{ workflow_dispatch: {} }', 'echo release'),
		});
		await world.run(
			Automation.use(automation =>
				automation.catalog.discover(repository.name, repository.id).pipe(Effect.flatMap(requireReady))
			),
		);
		const coordinator = world.coordinators.instance(String(repository.id));
		await coordinator.startupFinished();
		const sha = world.github.head(repository);
		const runId = 9001;
		const trigger = { kind: 'observed', runId } as const;
		const expected = [];
		for (
			const [operation, renamed] of [['release', 'observe-release-2'], ['observe-release', 'observe-release']] as const
		) {
			const id = await sha256Hex(
				JSON.stringify([repository.id, defaultStreamName, operation, executionTriggerKey(trigger)]),
			);
			expected.push({
				id: executionIdOf(id),
				operation: operationOf(renamed),
				runId,
				runAttempt: 2,
				state: 'succeeded' as const,
			});
			if (operation === 'observe-release' && !seedSibling) continue;
			await coordinator.storage.put(Keys.execution.prefix + id, {
				id,
				repositoryId: repository.id,
				repository: repository.name,
				stream: defaultStreamName,
				operation,
				trigger,
				configuration,
				configurationSha: sha,
				sourceSha: sha,
				presetShas: {},
				dependencies: [],
				workflow: { ...release, ref: repository.defaultBranch },
				attempts: 0,
				publications: [],
				artifacts: [],
				runId,
				runAttempt: 1,
				state: 'failed',
				createdAt: Date.now(),
				updatedAt: Date.now(),
			});
		}
		await migrateStoredExecutionsToReleaseStageName(coordinator.storage, Keys.execution.prefix);
		const executions = await complete(repository, {
			id: runId,
			event: 'workflow_dispatch',
			branch: repository.defaultBranch,
			conclusion: 'success',
			attempt: 2,
		});
		expect(
			executions.map(({ id, operation, runId, runAttempt, state }) => ({ id, operation, runId, runAttempt, state }))
				.sort((left, right) => left.id.localeCompare(right.id)),
		).toEqual(expected.sort((left, right) => left.id.localeCompare(right.id)));
	},
);

test('a re-run attempt records its own outcome', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const [first] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'failure',
		attempt: 1,
	});
	expect(first?.state).toBe('failed');
	world.npm.publish('widget', '1.2.0');
	const after = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'success',
		attempt: 2,
	});
	expect(after.map(execution => [execution.runAttempt, execution.state])).toEqual([[2, 'succeeded']]);
});

test('a failed run counts as succeeded once every required publication is on the registry', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const failure = { id: 9001, event: 'push', branch: 'widget-v1.2.0', conclusion: 'failure', attempt: 1 };
	const [first] = await complete(repository, failure);
	expect([first?.state, first?.reason]).toEqual(['failed', 'GitHub workflow failed']);
	world.npm.publish('widget', '1.2.0');
	await world.coordinator(repository).recover(defined(first).id, 'reconcile', { kind: 'admin', subject: 'test' });
	await world.wait(2_000);
	const journal = await world.coordinator(repository).exportJournal();
	const late = journal.filter(entry => entry.key.startsWith('execution:')).map(entry => decodeExecutionV1(entry.value));
	expect(late.map(execution => [execution.state, execution.reason])).toEqual([['succeeded', runFailedNote]]);
});

test('a run that fails after publishing every required package counts as succeeded', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	world.npm.publish('widget', '1.2.0');
	const [published] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'failure',
		attempt: 1,
	});
	expect([published?.state, published?.reason]).toEqual(['succeeded', runFailedNote]);
	expect(published?.publications.map(publication => publication.outcome)).toEqual(['succeeded']);
});

test('retrying a failed observed tag release by its short ID re-runs the failed jobs', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const [failed] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'failure',
		attempt: 1,
	});
	if (!failed) throw new Error('Expected the failed release');
	const api = bearer(world, await world.cliSession());
	const retried = await api('/api/executions/recover', { id: failed.id.slice(0, 12), recovery: 'retry' });
	expect([retried.status, field(retried.body, 'id'), field(retried.body, 'state')]).toEqual([
		200,
		failed.id,
		'uncertain',
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(2);
	world.npm.publish('widget', '1.2.0');
	const after = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'success',
		attempt: 2,
	});
	expect(after.map(execution => [execution.runAttempt, execution.state])).toEqual([[2, 'succeeded']]);
});

async function failedTagRelease(conclusion: string, tag: string, ref?: string) {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan } = await adopt(repository, true);
	if (ref !== undefined) await pin(repository, plan, ref);
	repository.refs.set(`tags/${tag}`, world.github.head(repository));
	const [failed] = await complete(repository, { id: 9001, event: 'push', branch: tag, conclusion, attempt: 1 });
	if (failed?.state !== 'failed') throw new Error('Expected the failed release');
	const api = bearer(world, await world.cliSession());
	const retry = () => api('/api/executions/recover', { id: failed.id, recovery: 'retry' });
	return { repository, failed, retry };
}

test('a retry refuses an observed release whose tag moved to a later commit', async () => {
	const { repository, failed, retry } = await failedTagRelease('failure', 'widget-v1.2.0');
	const later = world.github.push(repository, { 'README.md': '# widget\n' }, 'Document widget');
	repository.refs.set('tags/widget-v1.2.0', later.sha);
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		`Tag widget-v1.2.0 moved to ${later.sha.slice(0, 12)}; this release builds ${failed.sourceSha.slice(0, 12)}`,
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a retry refuses a moved tag of a shorthand tag pattern', async () => {
	const { repository, failed, retry } = await failedTagRelease('failure', 'widget-v1.2.0', 'widget-v*');
	const later = world.github.push(repository, { 'README.md': '# widget\n' }, 'Document widget');
	repository.refs.set('tags/widget-v1.2.0', later.sha);
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		`Tag widget-v1.2.0 moved to ${later.sha.slice(0, 12)}; this release builds ${failed.sourceSha.slice(0, 12)}`,
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a retry refuses an observed release whose tag was deleted while a branch has its name', async () => {
	const { repository, retry } = await failedTagRelease('failure', 'widget-v1.2.0');
	repository.refs.set('heads/widget-v1.2.0', world.github.head(repository));
	repository.refs.delete('tags/widget-v1.2.0');
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		'Workflow ref widget-v1.2.0 no longer exists',
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a retry refuses a shorthand tag pattern whose tag was deleted while a branch has its name', async () => {
	const { repository, failed, retry } = await failedTagRelease('failure', 'widget-v1.2.0', 'widget-v*');
	expect(failed.refNamespace).toBe('tags');
	repository.refs.set('heads/widget-v1.2.0', world.github.head(repository));
	repository.refs.delete('tags/widget-v1.2.0');
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		'Workflow ref widget-v1.2.0 no longer exists',
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a retry of a branch run under a shorthand pattern ignores a tag created with the branch name', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan } = await adopt(repository, true);
	await pin(repository, plan, 'widget-v*');
	repository.refs.set('heads/widget-v1.2.0', world.github.head(repository));
	const [failed] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'failure',
		attempt: 1,
	});
	expect([failed?.state, failed?.version, failed?.refNamespace]).toEqual(['failed', undefined, 'heads']);
	const later = world.github.push(repository, { 'README.md': '# widget\n' }, 'Document widget');
	repository.refs.set('tags/widget-v1.2.0', later.sha);
	const api = bearer(world, await world.cliSession());
	const retried = await api('/api/executions/recover', { id: failed?.id ?? '', recovery: 'retry' });
	expect([retried.status, field(retried.body, 'state')]).toEqual([200, 'uncertain']);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(2);
});

test('an execution stored without its ref namespace still probes tags and then branches', async () => {
	const { repository, failed, retry } = await failedTagRelease('failure', 'widget-v1.2.0', 'widget-v*');
	const storage = world.coordinators.instance(String(repository.id)).storage;
	const key = `execution:${failed.id}`;
	const stored = decodeSync(looseStruct({ refNamespace: Schema.Unknown }), await storage.get(key));
	delete stored.refNamespace;
	await storage.put(key, stored);
	repository.refs.set('heads/widget-v1.2.0', world.github.head(repository));
	repository.refs.delete('tags/widget-v1.2.0');
	expect((await retry()).status).toBe(200);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(2);
});

test('a run that registers itself records the namespace of the ref it ran on', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { plan } = await adopt(repository, true);
	await pin(repository, plan, 'widget-v*');
	const [stream] = plan.choices.streams;
	const operation = stream?.observe?.[0]?.name;
	if (!stream || operation === undefined) throw new Error('Expected an observed stream');
	const sha = world.github.head(repository);
	repository.refs.set('tags/widget-v1.2.0', sha);
	repository.refs.set('heads/widget-v1.3.0', sha);
	const registered: [string, string | undefined][] = [];
	for (const [id, namespace, name] of [[9001, 'tags', 'widget-v1.2.0'], [9002, 'heads', 'widget-v1.3.0']] as const) {
		repository.runs.push({
			id,
			path: '.github/workflows/release.yml',
			event: 'push',
			headSha: sha,
			headBranch: name,
			status: 'in_progress',
			conclusion: null,
			attempt: 1,
			title: 'Release',
			inputs: {},
		});
		const identity = {
			repository,
			runId: id,
			sha,
			file: 'release.yml',
			ref: `refs/${namespace}/${name}`,
			event: 'push',
		};
		await begin(world, identity, '', stream.name, configuredOperationNamed(operation));
	}
	const journal = await world.coordinator(repository).exportJournal();
	for (const entry of journal.filter(candidate => candidate.key.startsWith('execution:'))) {
		const execution = decodeExecutionV1(entry.value);
		registered.push([executionTriggerKey(execution.trigger), execution.refNamespace]);
	}
	expect(registered.sort()).toEqual([['observed:9001', 'tags'], ['observed:9002', 'heads']]);
});

test('a retry refuses an exact tag ref whose tag was deleted while a branch has its name', async () => {
	const { repository, retry } = await failedTagRelease('failure', 'widget-v1.2.0', 'refs/tags/widget-v1.2.0');
	repository.refs.set('heads/widget-v1.2.0', world.github.head(repository));
	repository.refs.delete('tags/widget-v1.2.0');
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		'Workflow ref widget-v1.2.0 no longer exists',
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a retry of an exact tag ref reads the tag while a branch with its name sits at another commit', async () => {
	const { repository, retry } = await failedTagRelease('failure', 'widget-v1.2.0', 'refs/tags/widget-v1.2.0');
	const later = world.github.push(repository, { 'README.md': '# widget\n' }, 'Document widget');
	repository.refs.set('heads/widget-v1.2.0', later.sha);
	const retried = await retry();
	expect([retried.status, field(retried.body, 'state')]).toEqual([200, 'uncertain']);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(2);
});

test('a retry refuses an exact tag ref whose tag moved to a later commit', async () => {
	const { repository, failed, retry } = await failedTagRelease('failure', 'widget-v1.2.0', 'refs/tags/widget-v1.2.0');
	const later = world.github.push(repository, { 'README.md': '# widget\n' }, 'Document widget');
	repository.refs.set('tags/widget-v1.2.0', later.sha);
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		`Tag widget-v1.2.0 moved to ${later.sha.slice(0, 12)}; this release builds ${failed.sourceSha.slice(0, 12)}`,
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a retry refuses an observed release whose run succeeded', async () => {
	const { repository, retry } = await failedTagRelease('success', 'widget-v1.3.0');
	const refused = await retry();
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		'Workflow run 9001 succeeded, so it has no failed jobs to re-run. Fix the reported problem and re-run the workflow on GitHub',
	]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
});

test('a short ID that matches no operation is unknown', async () => {
	const api = bearer(world, await world.cliSession());
	const missing = await api('/api/executions/recover', { id: 'abcdef012345', recovery: 'retry' });
	expect(missing.status).toBe(404);
});

async function storedState(repository: Repository, id: string): Promise<string> {
	const journal = await world.coordinator(repository).exportJournal();
	const entry = journal.find(candidate => candidate.key === `execution:${id}`);
	if (!entry) throw new Error('Expected the stored execution');
	return decodeExecutionV1(entry.value).state;
}

test('a short ID shared by two operations is refused before either changes', async () => {
	const { repository, failed } = await failedTagRelease('failure', 'widget-v1.2.0');
	const prefix = failed.id.slice(0, 8);
	const twin = `${prefix}${failed.id.slice(8).split('').reverse().join('')}`;
	expect(twin).not.toBe(failed.id);
	const row = decodeSync(
		mutableStruct({
			repository_id: Schema.Finite,
			state: Schema.String,
			document: Schema.String,
			updated_at: Schema.Finite,
		}),
		await world.db.prepare('SELECT repository_id,state,document,updated_at FROM executions WHERE id=?')
			.bind(failed.id).first(),
	);
	await world.db.prepare('INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?)')
		.bind(twin, row.repository_id, row.state, row.document, row.updated_at).run();
	const api = bearer(world, await world.cliSession());
	for (
		const refused of [
			await api('/api/executions/recover', { id: prefix, recovery: 'retry' }),
			await api('/api/executions/cancel', { id: prefix }),
		]
	) {
		expect([refused.status, field(refused.body, 'error')]).toEqual([
			422,
			`Several executions start with ${prefix}; give more of the ID`,
		]);
	}
	expect(await storedState(repository, failed.id)).toBe('failed');
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
	const longer = await api('/api/executions/cancel', { id: failed.id.slice(0, 63) });
	expect([longer.status, field(longer.body, 'id'), field(longer.body, 'state')]).toEqual([200, failed.id, 'cancelled']);
});

test('a short ID needs eight characters', async () => {
	const { repository, failed } = await failedTagRelease('failure', 'widget-v1.2.0');
	const api = bearer(world, await world.cliSession());
	const short = await api('/api/executions/recover', { id: failed.id.slice(0, 7), recovery: 'retry' });
	expect(short.status).toBe(404);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
	const retried = await api('/api/executions/recover', { id: failed.id.slice(0, 8), recovery: 'retry' });
	expect([retried.status, field(retried.body, 'id')]).toEqual([200, failed.id]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(2);
});

test('cancelling by short ID cancels that operation', async () => {
	const { repository, failed } = await failedTagRelease('failure', 'widget-v1.2.0');
	const api = bearer(world, await world.cliSession());
	const cancelled = await api('/api/executions/cancel', { id: failed.id.slice(0, 8) });
	expect([cancelled.status, field(cancelled.body, 'id'), field(cancelled.body, 'state')]).toEqual([
		200,
		failed.id,
		'cancelled',
	]);
	expect(await storedState(repository, failed.id)).toBe('cancelled');
});

test('a full ID with its repository reaches an operation the index has no row for', async () => {
	const { repository, failed } = await failedTagRelease('failure', 'widget-v1.2.0');
	await world.db.prepare('DELETE FROM executions WHERE id=?').bind(failed.id).run();
	const api = bearer(world, await world.cliSession());
	const unknown = await api('/api/executions/recover', { id: failed.id, recovery: 'retry' });
	expect(unknown.status).toBe(404);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(1);
	const retried = await api('/api/executions/recover', {
		id: failed.id,
		repositoryId: repository.id,
		recovery: 'retry',
	});
	expect([retried.status, field(retried.body, 'id')]).toEqual([200, failed.id]);
	expect(repository.runs.find(run => run.id === 9001)?.attempt).toBe(2);
});

test('a run without its tag fails once and an unreadable run stops being retried', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	const [execution] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'success',
		attempt: 1,
	});
	expect(execution?.state).toBe('failed');
	expect(execution?.reason).toBe('Release tag widget-v1.2.0 was not found');
	await world.workflowRun(repository, { id: 9999, path: '.github/workflows/release.yml' }, 'success', 'push');
	await world.wait(2_000);
	await world.wait(12 * 60_000, 2_000);
	const journal = await world.coordinator(repository).exportJournal();
	expect(journal.filter(entry => entry.key.startsWith('observe:'))).toEqual([]);
});

test('a tag ahead of the manifest fails the observed release', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.3.0', world.github.head(repository));
	const [execution] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.3.0',
		conclusion: 'success',
		attempt: 1,
	});
	expect(execution?.state).toBe('failed');
	expect(execution?.reason).toBe('Tag widget-v1.3.0 names version 1.3.0, but widget carries 1.2.0');
	expect(execution?.publications).toEqual([]);
});

test('an unsigned commit does not fail an observed release', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	const head = repository.commits.get(world.github.head(repository));
	if (!head) throw new Error('Expected the head commit');
	head.verified = false;
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const [execution] = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'success',
		attempt: 1,
	});
	expect(execution?.state).toBe('succeeded');
});

test('a workflow_run run on a prefixed tag matches its tag binding', async () => {
	const repository = world.github.create('octo/widget', {
		'package.json': JSON.stringify({ name: 'widget', version: '1.2.0' }),
		'.github/workflows/release.yml': workflow("{ push: { tags: ['widget-v*'] } }", 'echo build'),
		'.github/workflows/publish.yml': workflow(
			'{ workflow_run: { workflows: [Release], types: [completed] } }',
			'npm publish',
		),
	});
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe).toEqual([
		{ name: 'observe-release', file: 'release.yml', ref: 'refs/tags/widget-v*', publications: [], needs: ['release'] },
		{ name: 'publish', file: 'publish.yml', ref: 'refs/tags/widget-v*', publications: ['pkg:npm/widget'] },
	]);
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	await complete(repository, { id: 9001, event: 'push', branch: 'widget-v1.2.0', conclusion: 'success', attempt: 1 });
	const choices: SetupChoices = {
		streams: [{
			name: defaultStreamName,
			packages: ['pkg:npm/widget'],
			mustPublish: ['pkg:npm/widget'],
			versionScope: 'one-for-stream',
			observe: [{ name: 'publish', file: 'publish.yml', ref: 'refs/tags/widget-v*', publications: ['pkg:npm/widget'] }],
		}],
	};
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, choices);
	world.github.merge(repository, 2);
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const executions = await complete(repository, {
		id: 9002,
		event: 'workflow_run',
		branch: 'widget-v1.2.0',
		conclusion: 'success',
		attempt: 1,
		path: '.github/workflows/publish.yml',
	});
	const followed = executions.find(execution => execution.runId === 9002);
	expect(followed?.operation).toBe<string | undefined>('publish');
	expect(followed?.version).toBe('1.2.0');
	expect(followed?.publications.map(publication => [publication.id, publication.outcome])).toEqual([
		['pkg:npm/widget', 'succeeded'],
	]);
});

test('a tag push on a workflow with tag and branch triggers is recorded once', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'], branches: [main, next] } }");
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe?.map(binding => binding.ref)).toEqual([
		'refs/tags/widget-v*',
		'refs/heads/*',
	]);
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	const executions = await complete(repository, {
		id: 9001,
		event: 'push',
		branch: 'widget-v1.2.0',
		conclusion: 'success',
		attempt: 1,
	});
	expect(executions.map(execution => [execution.operation, execution.version])).toEqual([['observe-release', '1.2.0']]);
});

test('a branch push is not classified as a tag by a tag glob', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['*'], branches: [main] } }");
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe?.map(binding => binding.ref)).toContain('refs/tags/*');
	world.npm.publish('widget', '1.2.0');
	const executions = await observe(repository, 'push', 'main');
	expect(executions.map(execution => [execution.state, execution.reason])).toEqual([['succeeded', undefined]]);
});

test('reopening setup keeps an empty required set', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const api = bearer(world, await world.cliSession());
	const suggested = await discoverSetup(api, repository.name);
	const [stream] = suggested.choices.streams;
	if (!stream?.observe) throw new Error('Expected an observed stream');
	const choices: SetupChoices = { streams: [{ ...stream, mustPublish: [] }] };
	await applyChoices(api, repository.name, choices);
	world.github.merge(repository, 1);
	const reopened = await discoverSetup(api, repository.name);
	expect(reopened.choices.streams[0]?.mustPublish).toEqual([]);
});

test('a run without a head branch is ignored', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'], branches: [main, next] } }");
	await adopt(repository);
	repository.runs.push({
		id: 9001,
		path: '.github/workflows/release.yml',
		event: 'push',
		headSha: world.github.head(repository),
		headBranch: null,
		status: 'completed',
		conclusion: 'success',
		attempt: 1,
		title: 'Release',
		inputs: {},
	});
	await world.workflowRun(repository, { id: 9001, path: '.github/workflows/release.yml' }, 'success', 'push');
	await world.wait(2_000);
	const journal = await world.coordinator(repository).exportJournal();
	expect(journal.filter(entry => entry.key.startsWith('execution:') || entry.key.startsWith('observe:'))).toEqual([]);
});

test("a tag glob on one workflow does not reclassify another workflow's branch runs", async () => {
	const repository = world.github.create('octo/widget', {
		'package.json': JSON.stringify({ name: 'widget', version: '1.2.0' }),
		'.github/workflows/release.yml': workflow('{ release: { types: [published] } }', 'npm publish'),
		'.github/workflows/snapshot.yml': workflow('{ push: { branches: [main] } }', 'npm publish --tag next'),
	});
	const { plan } = await adopt(repository);
	expect(plan.choices.streams.flatMap(stream => stream.observe?.map(binding => binding.ref) ?? []).sort()).toEqual([
		'refs/heads/main',
		'refs/tags/*',
	]);
	const [execution] = await observe(repository, 'push', 'main', '.github/workflows/snapshot.yml');
	expect(execution?.operation).toBe<string | undefined>('snapshot');
	expect(execution?.state).toBe('succeeded');
	expect(execution?.version).toBeUndefined();
});

test('a transient tag lookup failure is retried instead of failing the release', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	await adopt(repository);
	world.npm.publish('widget', '1.2.0');
	repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
	let failing = true;
	world.network.serve('api.github.com', request =>
		failing && request.url.includes('/git/ref/tags/widget-v1.2.0')
			? Response.json({ message: 'Unicorn' }, { status: 503 })
			: world.github.handle(request));
	const first = await observe(repository, 'push', 'widget-v1.2.0');
	expect(first).toEqual([]);
	failing = false;
	await world.wait(2 * 60_000, 2_000);
	const journal = await world.coordinator(repository).exportJournal();
	const executions = journal.filter(entry => entry.key.startsWith('execution:')).map(entry =>
		decodeExecutionV1(entry.value)
	);
	expect(executions.map(execution => [execution.version, execution.state])).toEqual([['1.2.0', 'succeeded']]);
	world.network.serve('api.github.com', request => world.github.handle(request));
});

test('a publisher on a non-default branch is observed on that branch', async () => {
	const repository = npmRelease('snapshots', '1.0.0', '{ push: { branches: [release] } }', 'npm publish --tag next');
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe).toEqual([
		{ name: 'observe-release', file: 'release.yml', ref: 'refs/heads/release', publications: [] },
	]);
	const [execution] = await observe(repository, 'push', 'release');
	expect(execution?.stream).toBe(plan.choices.streams[0]?.name);
	expect(execution?.publications).toEqual([]);
});

test('editing an adopted stream clears publications and leaves observation', async () => {
	const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
	const { reopened } = await adopt(repository);
	const api = bearer(world, await world.cliSession());
	const stored = async () =>
		decodeSync(
			mutableStruct({
				streams: mutableRecord(
					Schema.String,
					mutableStruct({
						workflows: Schema.optional(
							mutableRecord(Schema.String, mutableStruct({ mode: Schema.String }).pipe(preserveUnknown)),
						),
					}).pipe(preserveUnknown),
				),
			}),
			JSON.parse(world.github.file(repository, '.github/beepboop.json', updateBranch) ?? '{}'),
		);
	const apply = async (choices: SetupChoices) => {
		await applyChoices(api, repository.name, choices);
	};
	const [stream] = reopened.choices.streams;
	if (!stream?.observe) throw new Error('Expected an observed stream');
	await apply({
		streams: [{
			...stream,
			packages: [],
			mustPublish: [],
			observe: stream.observe.map(binding => ({ ...binding, publications: [] })),
		}],
	});
	expect((await stored()).streams[stream.name]?.workflows?.['observe-release']).toEqual({
		file: 'release.yml',
		mode: 'observe',
		ref: 'refs/tags/widget-v*',
		publications: [],
		needs: ['release'],
	});
	const { observe: _observe, versionSource: _versionSource, ...managed } = stream;
	await apply({
		streams: [{
			...managed,
			prepare: {
				file: 'prepare.yml',
				job: 'prepare',
				existingTriggers: 'keep-and-report',
				commands: 'npm install',
				publicationSteps: {},
			},
			release: {
				file: 'publish.yml',
				job: 'release',
				existingTriggers: 'keep-and-report',
				commands: 'npm publish',
				publicationSteps: {},
			},
		}],
	});
	const workflows = (await stored()).streams[stream.name]?.workflows ?? {};
	expect(Object.values(workflows).filter(binding => binding.mode === 'observe')).toEqual([]);
});

test('every tag family of a workflow is observed', async () => {
	const repository = npmRelease('families', '1.0.0', "{ push: { tags: ['foo-v*', 'bar-v*'] } }");
	const { plan } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe?.map(binding => binding.ref)).toEqual([
		'refs/tags/foo-v*',
		'refs/tags/bar-v*',
	]);
	world.npm.publish('families', '1.0.0');
	repository.refs.set('tags/bar-v1.0.0', world.github.head(repository));
	const [execution] = await observe(repository, 'push', 'bar-v1.0.0');
	expect(execution?.version).toBe('1.0.0');
	expect(execution?.publications.map(publication => publication.outcome)).toEqual(['succeeded']);
});

test('each adopted tag family gets its own release starter', async () => {
	const release = (name: string) =>
		`name: ${name}\non: { push: { tags: ['${name}-v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish packages/${name}\n`;
	const repository = world.github.create('octo/families', {
		'packages/alpha/package.json': JSON.stringify({ name: 'alpha', version: '1.0.0' }),
		'packages/beta/package.json': JSON.stringify({ name: 'beta', version: '2.0.0' }),
		'package-lock.json': '{}\n',
		'.github/workflows/alpha.yml': release('alpha'),
		'.github/workflows/beta.yml': release('beta'),
		'.github/workflows/release-alpha.yml': workflow('{ workflow_dispatch: {} }', 'echo taken'),
	});
	const api = bearer(world, await world.cliSession());
	const plan = await discoverSetup(api, repository.name);
	expect(plan.blockers).toEqual([]);
	expect(plan.choices.streams.map(stream => ({
		name: stream.name,
		prepare: stream.prepare?.file,
		release: stream.release && { file: stream.release.file, tagPrefix: stream.release.tagPrefix },
		observe: stream.observe?.map(binding => ({ ref: binding.ref, needs: binding.needs })),
	}))).toEqual([
		{
			name: streamName('alpha'),
			prepare: 'prepare-release.yml',
			release: { file: 'release-alpha-2.yml', tagPrefix: 'alpha-v' },
			observe: [{ ref: 'refs/tags/alpha-v*', needs: ['release'] }],
		},
		{
			name: streamName('beta'),
			prepare: 'prepare-release-2.yml',
			release: { file: 'release-beta.yml', tagPrefix: 'beta-v' },
			observe: [{ ref: 'refs/tags/beta-v*', needs: ['release'] }],
		},
	]);
});

test('a workflow filename with dots is adopted', async () => {
	const repository = world.github.create('octo/dotted', {
		'Cargo.toml': '[package]\nname = "dotted"\nversion = "0.1.0"\npublish = false\n',
		'.github/workflows/release.plugin.yml': workflow(
			"{ push: { tags: ['v*'] } }",
			'gh release create "$GITHUB_REF_NAME" plugin.wasm',
		),
	});
	const { plan, reopened } = await adopt(repository);
	expect(plan.choices.streams[0]?.observe?.map(binding => binding.file)).toEqual(['release.plugin.yml']);
	expect(reopened.choices.streams).toEqual(plan.choices.streams);
});

test('an observed run records only the publications its binding lists', async () => {
	const repository = world.github.create('octo/pair', {
		'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
		'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
		'.github/workflows/release.yml': workflow('{ workflow_dispatch: {} }', 'cd packages/a && npm publish'),
	});
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const choices: SetupChoices = {
		streams: [{
			name: streamName('pair'),
			packages: ['pkg:npm/a', 'pkg:npm/b'],
			mustPublish: ['pkg:npm/a', 'pkg:npm/b'],
			versionScope: 'per-package',
			observe: [{ name: 'observe-release', file: 'release.yml', publications: ['pkg:npm/a'] }],
		}],
	};
	await applyChoices(api, repository.name, choices);
	world.github.merge(repository, 1);
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	world.npm.publish('a', '1.0.0');
	const [execution] = await observe(repository, 'workflow_dispatch', 'main');
	expect(execution?.publications.map(publication => [publication.id, publication.required, publication.outcome]))
		.toEqual([['pkg:npm/a', true, 'succeeded']]);
	expect(execution?.state).toBe('succeeded');
});

for (const [name, queue] of [['observation', 'observe'], ['tracking', 'track']] as const) {
	test(`a run reported again while its ${name} is handled stays queued`, async () => {
		const repository = npmRelease('widget', '1.2.0', "{ push: { tags: ['widget-v*'] } }");
		await adopt(repository, true);
		world.npm.publish('widget', '1.2.0');
		repository.refs.set('tags/widget-v1.2.0', world.github.head(repository));
		const run = {
			id: 9100,
			path: '.github/workflows/release.yml',
			event: 'push',
			headSha: world.github.head(repository),
			headBranch: 'widget-v1.2.0',
			status: 'completed' as const,
			conclusion: 'success',
			attempt: 1,
			title: 'Release',
			inputs: {},
		};
		repository.runs.push(run);
		const coordinator = world.coordinator(repository);
		const storage = world.coordinators.instance(String(repository.id)).storage;
		const queued = `${queue}:${run.id}`;
		let suspended!: () => void;
		const reached = new Promise<void>(resolve => {
			suspended = resolve;
		});
		let resume!: () => void;
		const gate = new Promise<void>(resolve => {
			resume = resolve;
		});
		let held = false;
		world.network.serve('api.github.com', async request => {
			if (!held && storage.snapshot().has(queued) && new URL(request.url).pathname.includes('/actions/runs')) {
				held = true;
				suspended();
				await gate;
			}
			return world.github.handle(request);
		});

		await (queue === 'observe' ? coordinator.observeRun : coordinator.trackRun).call(
			coordinator,
			repository.id,
			run.id,
		);
		const alarm = coordinator.alarm();
		await reached;
		const reported = (queue === 'observe' ? coordinator.observeRun : coordinator.trackRun).call(
			coordinator,
			repository.id,
			run.id,
		);
		resume();
		await alarm;
		await reported;

		expect(storage.snapshot().has(queued)).toBe(true);
	});
}
