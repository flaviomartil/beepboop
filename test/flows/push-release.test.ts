import { afterEach, expect, spyOn, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { begin, runAction, runIdentity } from '@root/test/support/actions.ts';
import { runCli, savedClient } from '@root/test/support/cli.ts';
import { eachDirectory } from '@root/test/support/directories.ts';
import { executionIdOf, operationOf } from '@root/test/support/execution-ids.ts';
import type { CheckRun, Repository } from '@root/test/support/github.ts';
import type { Reply } from '@root/test/support/http.ts';
import { bearer, field, text } from '@root/test/support/http.ts';
import { loggedErrors } from '@root/test/support/process.ts';
import { releaseExecutions } from '@root/test/support/releases.ts';
import { licenseText, npmManifest, passChecks, widget } from '@root/test/support/repositories.ts';
import { applySetup, previewSetup } from '@root/test/support/setup.ts';
import type { SigningKey } from '@root/test/support/signing.ts';
import { fakeSigner, signingKey } from '@root/test/support/signing.ts';
import { streamName } from '@root/test/support/streams.ts';
import type { FakeWorkflowRunIdentity, World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema } from 'effect';
import { routes } from '@/contract/routes.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeSync, looseStruct, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { inState } from '@/release/domain/execution/execution.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

type Api = (path: string, body?: unknown) => Promise<Reply>;
const refPlan = mutableStruct({ changes: mutableArray(mutableStruct({ name: Schema.String, commit: Schema.String })) });

let world: World, key: SigningKey | undefined, directory: string;
eachWorld(created => {
	world = created;
});
afterEach(() => {
	key?.dispose();
	key = undefined;
});
eachDirectory('beepboop-push-release-', created => {
	directory = created;
});

function manifest(name: string, version: string, dependencies?: Record<string, string>): string {
	return npmManifest(name, version, dependencies ? { dependencies } : {});
}
async function finish(repository: Repository, releaseExecution: Execution, name: string, version: string) {
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === releaseExecution.id);
	if (!run) throw new Error(`No run for ${releaseExecution.stream}`);
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'publish.yml');
	await begin(world, identity, releaseExecution.id, releaseExecution.stream, 'release');
	world.npm.publish(name, version);
	await runAction(world, 'report', identity, {
		EXECUTION_ID: releaseExecution.id,
		PUBLICATIONS: JSON.stringify([{ id: `pkg:npm/${name}`, manager: 'npm', name, version, outcome: 'succeeded' }]),
	});
	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(2_000);
}

async function mergedSetup(
	release: boolean,
	publishWhen: 'version-commit-pushed' | 'approved-in-beepboop' = 'version-commit-pushed',
) {
	const repository = widget(world.github, { configured: false });
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const plan = await previewSetup(api, repository.name, {
		streams: [{
			name: defaultStreamName,
			packages: ['pkg:npm/widget'],
			mustPublish: ['pkg:npm/widget'],
			versionScope: 'one-for-stream',
			publishWhen,
			release: {
				file: 'release.yml',
				job: 'release',
				existingTriggers: 'keep-and-report',
				commands: 'npm publish',
				publicationSteps: {},
			},
		}],
	});
	expect(plan.blockers).toEqual([]);
	expect((await applySetup(api, repository.name, plan, plan.choices)).status).toBe(200);
	const pull = repository.pulls[0];
	if (!pull) throw new Error('No setup pull request');
	const box = '- [ ] <!-- beepboop:release-after-merge --> Release after merge';
	expect(pull.body).toContain(box);
	if (release) pull.body = pull.body.replace(box, '- [x] <!-- beepboop:release-after-merge --> Release after merge');
	const merged = world.github.merge(repository, pull.number);
	passChecks(repository, merged.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	return { repository, api, merged };
}

test('merging a setup PR with Release after merge unticked starts no release', async () => {
	const { repository, api, merged } = await mergedSetup(false);
	expect((await releaseExecutions(api)).filter(releaseExecution => releaseExecution.sourceSha === merged.sha)).toEqual(
		[],
	);
	const next = world.github.push(repository, { 'README.md': '# widget\n\nUsage.\n' }, 'Document usage');
	passChecks(repository, next.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	expect((await releaseExecutions(api)).map(releaseExecution => [releaseExecution.sourceSha, releaseExecution.version]))
		.toEqual([
			[next.sha, '1.0.0'],
		]);
}, 60_000);

test('merging a setup PR with Release after merge ticked releases its version', async () => {
	const { api, merged } = await mergedSetup(true);
	expect((await releaseExecutions(api)).map(releaseExecution => [releaseExecution.sourceSha, releaseExecution.version]))
		.toEqual([
			[merged.sha, '1.0.0'],
		]);
}, 60_000);

async function failedRelease(rerun = false) {
	const { repository, api, merged } = await mergedSetup(true);
	const [releaseExecution] = await releaseExecutions(api);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === releaseExecution?.id);
	if (!releaseExecution?.draftRelease || !run) throw new Error('Expected a dispatched release with a draft');
	run.status = 'completed';
	run.conclusion = 'failure';
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(16_000);
	const [failed] = await releaseExecutions(api);
	expect(failed?.state).toBe('failed');
	if (!rerun) run.headSha = 'e'.repeat(40);
	const retry = async () => {
		expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'retry' })).status).toBe(200);
		await world.wait(16_000);
		const [retried] = await releaseExecutions(api);
		expect(repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).length)
			.toBe(rerun ? 1 : 2);
		return retried;
	};
	const drafts = () => repository.releases.filter(release => release.draft && release.tag === 'v1.0.0');
	return { repository, merged, run, draft: releaseExecution.draftRelease, retry, drafts };
}

const signedPlan = mutableStruct({
	changes: mutableArray(mutableStruct({
		name: Schema.String,
		expected: Schema.NullOr(Schema.String),
		commit: Schema.String,
		object: Schema.optional(Schema.String),
		replaces: Schema.optional(Schema.Boolean),
	})),
});
function objectId(object: string | undefined): string {
	const hashed = spawnSync('git', ['hash-object', '-t', 'tag', '--stdin', '--literally'], {
		input: object ?? '',
		encoding: 'utf8',
	});
	return hashed.stdout.trim();
}
async function pushRefs(identity: FakeWorkflowRunIdentity, executionId: string, repository: Repository) {
	const planned = await runAction(world, 'refs-plan', identity, { EXECUTION_ID: executionId });
	const changes = decodeSync(signedPlan, JSON.parse(planned.outputs.result ?? '')).changes;
	for (const change of changes) {
		if (change.object !== undefined) {
			world.github.recordTag(repository, change.name, objectId(change.object), change.commit, true);
		}
	}
	await runAction(world, 'refs-complete', identity, { EXECUTION_ID: executionId });
	return changes;
}

async function taggedFailure(
	publishWhen: 'version-commit-pushed' | 'approved-in-beepboop' = 'version-commit-pushed',
	existing?: string,
	beforeFailure?: (identity: FakeWorkflowRunIdentity, id: string) => Promise<void>,
) {
	key = signingKey('Release Bot (CI) <release@example.com>');
	world.env.SIGNER = fakeSigner(key);
	const { repository, api, merged } = await mergedSetup(true, publishWhen);
	if (existing) world.github.recordTag(repository, 'v1.0.0', existing, merged.sha, true);
	if (publishWhen === 'approved-in-beepboop') {
		const [waiting] = await releaseExecutions(api);
		expect((await api('/api/executions/publish', { id: waiting?.id, sourceSha: merged.sha })).status).toBe(200);
		await world.wait(16_000);
	}
	const [first] = await releaseExecutions(api);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === first?.id);
	if (!first || !run) throw new Error('Expected a dispatched release');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, first.id, 'main', 'release');
	const changes = await pushRefs(identity, first.id, repository);
	expect(changes.map(change => [change.name, change.expected])).toEqual([['v1.0.0', existing ?? null]]);
	if (beforeFailure) await beforeFailure(identity, first.id);
	run.status = 'completed';
	run.conclusion = 'failure';
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(16_000);
	expect((await releaseExecutions(api)).map(releaseExecution => releaseExecution.state)).toEqual(['failed']);
	const oid = repository.refs.get('tags/v1.0.0') ?? '';
	return { repository, api, merged, first, run, oid };
}
async function pushFix(repository: Repository, checks = true) {
	const fixed = world.github.push(repository, { 'README.md': '# widget\n\nFixed.\n' }, 'Fix the release');
	if (checks) passChecks(repository, fixed.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	return fixed;
}

test('a release of the same version takes over the tag of a failed release that published nothing', async () => {
	const { repository, api, merged, first, oid } = await taggedFailure();
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	if (!second) throw new Error('Expected a release of the fixed commit');
	expect([second.version, second.reclaims]).toEqual(['1.0.0', [{ name: 'v1.0.0', oid, commit: merged.sha }]]);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === second.id);
	if (!run) throw new Error('Expected the second release run');
	expect(run.headSha).toBe(fixed.sha);
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, second.id, 'main', 'release');
	const changes = await pushRefs(identity, second.id, repository);
	expect(changes.map(change => [change.name, change.expected, change.commit, change.replaces])).toEqual([
		['v1.0.0', oid, fixed.sha, true],
	]);
	const earlier = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.id === first.id);
	expect([earlier?.state, earlier?.reason]).toEqual(['cancelled', `Superseded by ${second.id}`]);
	const retried = await api('/api/executions/recover', { id: first.id, recovery: 'retry' });
	expect([retried.status, field(retried.body, 'error')]).toEqual([
		422,
		`Release ${second.id} takes over the version tag of 1.0.0; retry that release instead`,
	]);
	world.npm.publish('widget', '1.0.0');
	await runAction(world, 'report', identity, {
		EXECUTION_ID: second.id,
		PUBLICATIONS: JSON.stringify([
			{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.0.0', outcome: 'succeeded' },
		]),
	});
	await runAction(world, 'publish-release', identity, { EXECUTION_ID: second.id });
	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(16_000);
	expect((await releaseExecutions(api)).find(releaseExecution => releaseExecution.id === second.id)?.state).toBe(
		'succeeded',
	);
	expect(
		repository.releases.filter(release => release.tag === 'v1.0.0').map(release => [release.draft, release.target]),
	)
		.toEqual([[false, fixed.sha]]);
}, 60_000);

test('beepboop release takes over the tag of a failed release that the push left alone', async () => {
	await savedClient(world, directory);
	const { repository, api, merged, oid } = await taggedFailure();
	world.network.serve('registry.npmjs.org', () => new Response(null, { status: 503 }));
	const fixed = await pushFix(repository);
	expect((await releaseExecutions(api)).map(releaseExecution => releaseExecution.sourceSha)).toEqual([merged.sha]);
	world.network.serve('registry.npmjs.org', request => world.npm.handle(request));
	const released = await runCli(['release', '1.0.0', '--repository', repository.name, '--yes', '--json']);
	expect([released.exitCode, released.stderr.join('')]).toEqual([0, '']);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	expect([second?.version, second?.reclaims]).toEqual(['1.0.0', [{ name: 'v1.0.0', oid, commit: merged.sha }]]);
}, 60_000);

test('a version already on its registry keeps its tag, and the new commit gets no release', async () => {
	const { repository, api, first } = await taggedFailure();
	world.npm.publish('widget', '1.0.0');
	await pushFix(repository);
	expect((await releaseExecutions(api)).map(releaseExecution => [releaseExecution.id, releaseExecution.state])).toEqual(
		[[first.id, 'failed']],
	);
}, 60_000);

test('a tag that a failed release found and only checked never moves', async () => {
	const { repository, api, merged } = await taggedFailure('version-commit-pushed', 'a'.repeat(40));
	await pushFix(repository);
	expect((await releaseExecutions(api)).map(releaseExecution => releaseExecution.sourceSha)).toEqual([merged.sha]);
	expect(repository.refs.get('tags/v1.0.0')).toBe('a'.repeat(40));
}, 60_000);

test('a run of the failed release that still runs keeps its tag', async () => {
	const { repository, api, merged, run } = await taggedFailure();
	run.status = 'in_progress';
	await pushFix(repository);
	expect((await releaseExecutions(api)).map(releaseExecution => releaseExecution.sourceSha)).toEqual([merged.sha]);
}, 60_000);

test('a version on its registry under another dist-tag stops the takeover at its ref step', async () => {
	const { repository, api, oid } = await taggedFailure('version-commit-pushed', undefined, async (identity, id) => {
		const logs = loggedErrors();
		await runAction(world, 'report', identity, {
			EXECUTION_ID: id,
			PUBLICATIONS: JSON.stringify([
				{
					id: 'pkg:npm/widget',
					manager: 'npm',
					name: 'widget',
					version: '1.0.0',
					outcome: 'failed',
					channel: 'latest',
				},
			]),
		});
		expect(logs.events()).toContainEqual(expect.objectContaining({
			event: 'route.deprecated',
			path: '/api/workflow/report',
			field: 'publications[].channel',
			replacement: 'publications[].distTag',
		}));
	});
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === second?.id);
	if (!second || !run) throw new Error('Expected the second release run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, second.id, 'main', 'release');
	world.npm.publish('widget', '1.0.0', 'next');
	await expect(runAction(world, 'refs-plan', identity, { EXECUTION_ID: second.id })).rejects.toThrow(
		'v1.0.0 can no longer move: a release of 1.0.0 published or runs',
	);
	expect(repository.refs.get('tags/v1.0.0')).toBe(oid);
}, 60_000);

test('a publishing run on the tagged commit that still runs keeps its tag', async () => {
	const { repository, api, merged, oid } = await taggedFailure();
	repository.runs.push({
		id: 900_001,
		path: '.github/workflows/publish.yml',
		event: 'push',
		headSha: merged.sha,
		headBranch: 'v1.0.0',
		status: 'in_progress',
		conclusion: null,
		attempt: 1,
		title: 'Publish v1.0.0',
		inputs: {},
	});
	await pushFix(repository);
	expect((await releaseExecutions(api)).map(releaseExecution => releaseExecution.sourceSha)).toEqual([merged.sha]);
	expect(repository.refs.get('tags/v1.0.0')).toBe(oid);
}, 60_000);

test('a takeover stops at its ref step once the version reached its registry', async () => {
	const { repository, api, merged, oid } = await taggedFailure();
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === second?.id);
	if (!second || !run) throw new Error('Expected the second release run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, second.id, 'main', 'release');
	world.npm.publish('widget', '1.0.0');
	await expect(runAction(world, 'refs-plan', identity, { EXECUTION_ID: second.id })).rejects.toThrow(
		'v1.0.0 can no longer move: a release of 1.0.0 published or runs',
	);
	expect([repository.refs.get('tags/v1.0.0'), merged.sha.length]).toEqual([oid, 40]);
}, 60_000);

test('a cached takeover plan is checked again before the tag moves', async () => {
	const { repository, api, oid } = await taggedFailure();
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === second?.id);
	if (!second || !run) throw new Error('Expected the second release run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, second.id, 'main', 'release');
	await runAction(world, 'refs-plan', identity, { EXECUTION_ID: second.id });
	world.npm.publish('widget', '1.0.0');
	await expect(runAction(world, 'refs-plan', identity, { EXECUTION_ID: second.id })).rejects.toThrow(
		'v1.0.0 can no longer move: a release of 1.0.0 published or runs',
	);
	expect(repository.refs.get('tags/v1.0.0')).toBe(oid);
}, 60_000);

for (const published of [true, false]) {
	test(
		`a package of the failed release that left the stream ${published ? 'blocks' : 'allows'} the takeover`,
		async () => {
			const { repository, api, first } = await taggedFailure();
			const file = '.github/beepboop.json';
			const renamed = (world.github.file(repository, file) ?? '').replaceAll('pkg:npm/widget', 'pkg:npm/gadget');
			if (published) world.npm.publish('widget', '1.0.0');
			const fixed = world.github.push(
				repository,
				{ [file]: renamed, 'package.json': manifest('gadget', '1.0.0') },
				'Rename the package',
			);
			passChecks(repository, fixed.sha);
			expect((await world.push(repository)).status).toBe(202);
			await world.wait(16_000);
			const takeover = (await releaseExecutions(api)).find(releaseExecution =>
				releaseExecution.sourceSha === fixed.sha
			);
			expect([
				(await releaseExecutions(api)).some(releaseExecution => releaseExecution.id === first.id),
				takeover?.reclaims?.length,
			])
				.toEqual([true, published ? undefined : 1]);
		},
		60_000,
	);
}

test('a takeover leaves retries of other operations of its version alone', async () => {
	const { repository, api } = await taggedFailure();
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	if (!second) throw new Error('Expected the takeover release');
	await world.coordinator(repository).enqueue(
		inState({ ...second, id: executionIdOf('downstream'), operation: operationOf('extra') }, 'failed'),
	);
	const retried = await api('/api/executions/recover', { id: 'downstream', recovery: 'retry' });
	expect(field(retried.body, 'error') ?? '').not.toContain('takes over the version tag');
}, 60_000);

test('a takeover refuses a redispatch of the release it supersedes before the tag moves', async () => {
	const { repository, api, first, oid } = await taggedFailure();
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	if (!second) throw new Error('Expected the takeover release');
	const superseded = (await releaseExecutions(api)).find(entry => entry.id === first.id);
	expect(superseded?.state).toBe('cancelled');
	const redispatched = await api('/api/executions/recover', { id: first.id, recovery: 'redispatch' });
	expect([redispatched.status, field(redispatched.body, 'error')]).toEqual([
		422,
		`Release ${second.id} takes over the version tag of 1.0.0; retry that release instead`,
	]);
	expect([repository.refs.get('tags/v1.0.0'), (await releaseExecutions(api)).find(entry => entry.id === first.id)])
		.toEqual([oid, superseded]);
}, 60_000);

test('a takeover that a later takeover supersedes cannot be retried or redispatched', async () => {
	const { repository, api } = await taggedFailure();
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === second?.id);
	if (!second || !run) throw new Error('Expected the takeover release');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, second.id, 'main', 'release');
	await pushRefs(identity, second.id, repository);
	run.status = 'completed';
	run.conclusion = 'failure';
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(16_000);
	const moved = repository.refs.get('tags/v1.0.0');
	const again = world.github.push(repository, { 'README.md': '# widget\n\nFixed again.\n' }, 'Fix the release again');
	passChecks(repository, again.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const third = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === again.sha);
	if (!third) throw new Error('Expected the second takeover');
	expect(third.reclaims?.map(tag => [tag.name, tag.commit])).toEqual([['v1.0.0', fixed.sha]]);
	for (const action of ['retry', 'redispatch']) {
		const refused = await api('/api/executions/recover', { id: second.id, recovery: action });
		expect([refused.status, field(refused.body, 'error')]).toEqual([
			422,
			`Release ${third.id} takes over the version tag of 1.0.0; retry that release instead`,
		]);
	}
	expect(repository.refs.get('tags/v1.0.0')).toBe(moved);
}, 60_000);

interface Registries {
	marketplace?: string;
	openVsx?: string;
}
async function earlierRelease(change: (execution: Execution) => Execution, registries: Registries = {}) {
	const { repository, api, merged, first, oid } = await taggedFailure();
	world.network.serve('marketplace.visualstudio.com', async request => {
		const listed = registries.marketplace !== undefined
			&& (await request.text()).includes(`"value":"${registries.marketplace}"`);
		return Response.json({ results: [{ extensions: listed ? [{ versions: [{ version: '1.0.0' }] }] : [] }] });
	});
	world.network.serve('open-vsx.org', request =>
		new URL(request.url).pathname === `/api/${registries.openVsx}/1.0.0`
			? Response.json({ version: '1.0.0' })
			: Response.json({ error: 'Not found' }, { status: 404 }));
	const coordinator = world.coordinator(repository);
	const failed = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.id === first.id);
	if (!failed) throw new Error('Expected the failed release');
	await coordinator.enqueue(change({ ...failed, id: executionIdOf('earlier') }));
	const conflict = { name: 'v1.0.0', oid, commit: merged.sha };
	const reclaim = () => coordinator.reclaimable(repository.id, defaultStreamName, '1.0.0', 'v1.0.0', [conflict]);
	return { repository, api, conflict, reclaim };
}
function withPackage(execution: Execution, reference: string): Execution {
	const stream = execution.configuration.streams[defaultStreamName];
	if (!stream) throw new Error('Expected the main stream');
	return {
		...execution,
		configuration: {
			...execution.configuration,
			streams: {
				...execution.configuration.streams,
				[defaultStreamName]: { ...stream, packages: [...stream.packages ?? [], reference] },
			},
		},
	};
}

for (const published of [true, false]) {
	test(
		`a takeover ${published ? 'refuses' : 'accepts'} a version the registry ${
			published ? 'lists' : 'lacks'
		} while the earlier release waited for a channel`,
		async () => {
			const { conflict, reclaim } = await earlierRelease(execution => ({
				...execution,
				publications: [...execution.publications, {
					id: 'pkg:npm/widget',
					manager: 'npm',
					name: 'widget',
					version: '1.0.0',
					distTag: 'next',
					outcome: 'pending',
					required: true,
				}],
			}));
			if (published) world.npm.publish('widget', '1.0.0');
			expect(await reclaim()).toEqual(published ? [] : [conflict]);
		},
		60_000,
	);

	test(
		`a takeover ${published ? 'refuses' : 'accepts'} an extension of the earlier release that the Marketplace ${
			published ? 'lists' : 'lacks'
		}`,
		async () => {
			const { conflict, reclaim } = await earlierRelease(
				execution => withPackage(execution, 'pkg:vscode-extension/acme/tool'),
				published ? { marketplace: 'acme.tool' } : {},
			);
			expect(await reclaim()).toEqual(published ? [] : [conflict]);
		},
		60_000,
	);

	test(
		`a takeover ${published ? 'refuses' : 'accepts'} an extension of the earlier release that Open VSX ${
			published ? 'lists' : 'lacks'
		}`,
		async () => {
			const { conflict, reclaim } = await earlierRelease(
				execution => withPackage(execution, 'pkg:vscode-extension/acme/tool'),
				published ? { openVsx: 'acme/tool' } : {},
			);
			expect(await reclaim()).toEqual(published ? [] : [conflict]);
		},
		60_000,
	);

	test(
		`a takeover ${published ? 'refuses' : 'accepts'} a version tag that ${
			published ? 'is' : 'is not'
		} the module tag of the earlier release`,
		async () => {
			const { conflict, reclaim } = await earlierRelease(execution => ({
				...execution,
				moduleTags: [{ id: 'pkg:golang/github.com/octo/widget', prefix: published ? 'v' : 'go/v' }],
			}));
			expect(await reclaim()).toEqual(published ? [] : [conflict]);
		},
		60_000,
	);
}

test('a takeover refuses a version tag that a companion module of the stream shares', async () => {
	const { repository, api, reclaim } = await earlierRelease(execution => execution);
	const file = '.github/beepboop.json';
	const configuration = decodeSync(
		looseStruct({
			managers: Schema.optional(mutableArray(Schema.String)),
			streams: looseStruct({ main: looseStruct({}) }),
		}),
		JSON.parse(world.github.file(repository, file) ?? ''),
	);
	world.github.push(repository, {
		'go.mod': 'module github.com/octo/widget\n\ngo 1.22\n',
		[file]: JSON.stringify({
			...configuration,
			...(configuration.managers ? { managers: [...configuration.managers, 'go'] } : {}),
			streams: {
				...configuration.streams,
				main: { ...configuration.streams.main, companionModules: ['pkg:golang/github.com/octo/widget'] },
			},
		}),
	}, 'Release the root module with the stream');
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	expect(await reclaim()).toEqual([]);
}, 60_000);

test('a push-approved takeover checks the registries before it starts', async () => {
	const { repository, api } = await taggedFailure();
	const fixed = await pushFix(repository, false);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	if (!second) throw new Error('Expected a release waiting for its checks');
	world.npm.publish('widget', '1.0.0');
	passChecks(repository, fixed.sha);
	await world.wait(16_000);
	const stopped = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.id === second.id);
	expect(stopped?.state).toBe('cancelled');
	expect(stopped?.reason).toContain('and that release published packages');
	expect(repository.runs.filter(entry => entry.inputs.beepboop_execution_id === second.id)).toEqual([]);
}, 60_000);

test('a takeover waits while nothing of the version is public, and stops once something is', async () => {
	const { repository, api, merged } = await taggedFailure('approved-in-beepboop');
	const fixed = await pushFix(repository);
	const second = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === fixed.sha);
	if (!second) throw new Error('Expected a release of the fixed commit');
	expect([second.state, second.reclaims?.map(tag => tag.name)]).toEqual(['awaiting-approval', ['v1.0.0']]);
	const readiness = async () => {
		const reply = await api('/api/executions/approval-readiness', { id: second.id });
		return decodeSync(mutableStruct({ blocked: mutableArray(Schema.String) }), reply.body).blocked;
	};
	expect(await readiness()).toEqual([]);
	world.npm.publish('widget', '1.0.0');
	const refused = await api('/api/executions/publish', { id: second.id, sourceSha: fixed.sha });
	const lost = `Version tag v1.0.0 already targets ${merged.sha.slice(0, 12)}, and that release published packages`;
	expect([refused.status, field(refused.body, 'error')]).toEqual([422, lost]);
	repository.releases.push({
		id: 999,
		tag: 'v1.0.0',
		target: merged.sha,
		draft: false,
		prerelease: false,
		authorId: 1,
		body: '',
	});
	expect(await readiness()).toEqual([`${lost}. Release a new version.`]);
}, 60_000);

test('a retry that re-runs the failed jobs of the same run keeps the recorded draft', async () => {
	const { merged, run, draft, retry, drafts } = await failedRelease(true);
	const retried = await retry();
	expect([run.attempt, retried?.runId, retried?.draftRelease]).toEqual([2, run.id, draft]);
	expect(drafts().map(release => [release.id, release.target])).toEqual([[draft.id, merged.sha]]);
}, 60_000);

function changeWorkflow(repository: Repository, sha: string) {
	const file = '.github/workflows/release.yml';
	const workflow = world.github.file(repository, file, sha) ?? '';
	return world.github.push(repository, { [file]: `${workflow}# changed\n` }, 'Change the release workflow');
}

test('a retry refuses to run once the workflow branch has moved past the release commit', async () => {
	const { repository, merged, run, draft } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	const moved = changeWorkflow(repository, merged.sha);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	const refused = await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'retry' });
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		`main is at ${moved.sha.slice(0, 12)} but this execution builds ${
			merged.sha.slice(0, 12)
		}; prepare the release again`,
	]);
	await world.wait(16_000);
	const [kept] = await releaseExecutions(api);
	expect([kept?.state, kept?.draftRelease, run.attempt]).toEqual(['failed', draft, 1]);
	expect(repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).length).toBe(1);
}, 60_000);

test('a retry re-runs the failed jobs of a tagged release after the workflow branch moved', async () => {
	const { repository, merged, run, draft } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	repository.refs.set('tags/v1.0.0', merged.sha);
	changeWorkflow(repository, merged.sha);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'retry' })).status).toBe(200);
	await world.wait(16_000);
	const [retried] = await releaseExecutions(api);
	expect([run.attempt, retried?.runId, retried?.draftRelease]).toEqual([2, run.id, draft]);
	expect(repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).length).toBe(1);
}, 60_000);

test('a retry refuses a tagged release whose run built another commit after the branch moved', async () => {
	const { repository, merged, run } = await failedRelease();
	const api = bearer(world, await world.cliSession());
	repository.refs.set('tags/v1.0.0', merged.sha);
	const moved = changeWorkflow(repository, merged.sha);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	const refused = await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'retry' });
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		`main is at ${moved.sha.slice(0, 12)} but this execution builds ${
			merged.sha.slice(0, 12)
		}; prepare the release again`,
	]);
	expect(run.attempt).toBe(1);
}, 60_000);

test('a retry after an unrelated commit dispatches a new run for the release commit', async () => {
	const { repository, merged, retry } = await failedRelease();
	const moved = world.github.push(repository, { 'README.md': '# widget\n\nMoved on.\n' }, 'Move the branch');
	const retried = await retry();
	const runs = repository.runs.filter(entry => entry.inputs.beepboop_execution_id === retried?.id);
	expect([retried?.sourceSha, runs.at(-1)?.headSha]).toEqual([merged.sha, moved.sha]);
}, 60_000);

test('a retry on an unmoved branch re-runs the failed jobs while a tag resolves to no commit', async () => {
	const { repository, merged, run, draft, retry } = await failedRelease(true);
	const oid = 'f'.repeat(40);
	world.github.recordTag(repository, 'tree-v1', oid, merged.sha, true);
	const tree = repository.tagObjects.get(oid);
	if (!tree) throw new Error('Expected the tag object');
	tree.targetType = 'Tree';
	const retried = await retry();
	expect([run.attempt, retried?.runId, retried?.draftRelease]).toEqual([2, run.id, draft]);
}, 60_000);

test('a retry of a tagged release refuses once its workflow branch no longer exists', async () => {
	const { repository, merged, run, draft } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	repository.refs.set('tags/v1.0.0', merged.sha);
	repository.refs.delete('heads/main');
	const refused = await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'retry' });
	expect([refused.status, field(refused.body, 'error')]).toEqual([422, 'Workflow ref main no longer exists']);
	const [kept] = await releaseExecutions(api);
	expect([kept?.state, kept?.draftRelease, run.attempt]).toEqual(['failed', draft, 1]);
}, 60_000);

test('a redispatch releases the tagged commit with the workflow of the moved branch', async () => {
	const { repository, merged, run, draft } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	const file = '.github/workflows/release.yml';
	const workflow = world.github.file(repository, file, merged.sha) ?? '';
	const moved = world.github.push(repository, { [file]: `${workflow}# fixed\n` }, 'Fix the release workflow');
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	const dispatched = await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' });
	expect([dispatched.status, field(dispatched.body, 'state')]).toEqual([200, 'ready']);
	await world.wait(16_000);
	const runs = repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id);
	const current = runs[1];
	if (!current) throw new Error('Expected a run of the current workflow');
	expect([runs.length, run.attempt, current.headSha]).toEqual([2, 1, moved.sha]);
	current.status = 'in_progress';
	const identity = runIdentity(repository, current, 'release.yml');
	await begin(world, identity, releaseExecution.id, 'main', 'release');
	const [running] = await releaseExecutions(api);
	expect([running?.state, running?.runId, running?.sourceSha, running?.draftRelease]).toEqual([
		'running',
		current.id,
		merged.sha,
		draft,
	]);
	const planned = await runAction(world, 'refs-plan', identity, { EXECUTION_ID: releaseExecution.id });
	const changes = decodeSync(refPlan, JSON.parse(planned.outputs.result ?? '')).changes;
	expect(changes.map(change => [change.name, change.commit])).toEqual([['v1.0.0', merged.sha]]);
	await runAction(world, 'refs-complete', identity, { EXECUTION_ID: releaseExecution.id });
	world.npm.publish('widget', '1.0.0');
	await runAction(world, 'report', identity, {
		EXECUTION_ID: releaseExecution.id,
		PUBLICATIONS: JSON.stringify([{
			id: 'pkg:npm/widget',
			manager: 'npm',
			name: 'widget',
			version: '1.0.0',
			outcome: 'succeeded',
		}]),
	});
	await runAction(world, 'publish-release', identity, { EXECUTION_ID: releaseExecution.id });
	current.status = 'completed';
	current.conclusion = 'success';
	await world.workflowRun(repository, current, 'success', 'workflow_dispatch');
	await world.wait(16_000);
	const [released] = await releaseExecutions(api);
	expect([released?.state, released?.sourceSha]).toEqual(['succeeded', merged.sha]);
	expect(repository.releases.filter(release => release.tag === 'v1.0.0').map(release => release.draft)).toEqual([
		false,
	]);
}, 60_000);

test('executions recover --action redispatch follows the release of the current workflow to its end', async () => {
	const { client } = await savedClient(world, directory);
	const { repository, merged } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	const file = '.github/workflows/release.yml';
	const workflow = world.github.file(repository, file, merged.sha) ?? '';
	world.github.push(repository, { [file]: `${workflow}# fixed\n` }, 'Fix the release workflow');
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	let finished = false;
	spyOn(client, 'pause').mockImplementation(() =>
		Effect.promise(async () => {
			await world.wait(16_000);
			const current = repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id)[1];
			if (!current || finished) return;
			finished = true;
			current.status = 'in_progress';
			const identity = runIdentity(repository, current, 'release.yml');
			await begin(world, identity, releaseExecution.id, 'main', 'release');
			await runAction(world, 'refs-plan', identity, { EXECUTION_ID: releaseExecution.id });
			await runAction(world, 'refs-complete', identity, { EXECUTION_ID: releaseExecution.id });
			world.npm.publish('widget', '1.0.0');
			await runAction(world, 'report', identity, {
				EXECUTION_ID: releaseExecution.id,
				PUBLICATIONS: JSON.stringify([
					{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.0.0', outcome: 'succeeded' },
				]),
			});
			await runAction(world, 'publish-release', identity, { EXECUTION_ID: releaseExecution.id });
			current.status = 'completed';
			current.conclusion = 'success';
			await world.workflowRun(repository, current, 'success', 'workflow_dispatch');
			await world.wait(16_000);
		})
	);
	const calls = spyOn(client, 'call');
	const followed = await runCli(['executions', 'recover', releaseExecution.id, '--action', 'redispatch']);
	expect(calls.mock.calls.filter(([route]) => route === routes.executionsList).map(([, request]) => request))
		.toContainEqual({ repository: 'octo/widget', stream: 'main', version: '1.0.0' });
	expect(followed.exitCode).toBe(0);
	const output = followed.stdout.join('');
	expect(output).toContain('✔ Released 1.0.0 of octo/widget');
	expect(output).toContain(
		'package      registry        version  state      \n'
			+ '-----------  --------------  -------  -----------\n'
			+ 'octo/widget  workflow        1.0.0    ✔ succeeded\n'
			+ 'widget       npm             1.0.0    ✔ succeeded\n'
			+ 'octo/widget  GitHub release  v1.0.0   ✔ succeeded\n',
	);
	expect(output).toContain('GitHub release: https://github.com/octo/widget/releases/tag/v1.0.0');
	const current = repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id)[1];
	expect(followed.activity).toEqual(expect.arrayContaining([
		{ type: 'spinner:start', text: `Dispatching ${releaseExecution.id.slice(0, 12)}` },
		{ type: 'spinner:succeed', text: `GitHub workflow run https://github.com/octo/widget/actions/runs/${current?.id}` },
	]));
}, 60_000);

test('a redispatch drops the outputs of the superseded run', async () => {
	const { repository, api, merged } = await mergedSetup(true);
	const [releaseExecution] = await releaseExecutions(api);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === releaseExecution?.id);
	if (!releaseExecution || !run) throw new Error('Expected a dispatched release');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'release.yml');
	await begin(world, identity, releaseExecution.id, 'main', 'release');
	const artifact = {
		id: 7,
		runId: run.id,
		name: 'dist',
		digest: `sha256:${'a'.repeat(64)}`,
		expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
	};
	await runAction(world, 'report', identity, {
		EXECUTION_ID: releaseExecution.id,
		PUBLICATIONS: '[]',
		ARTIFACTS: JSON.stringify([artifact]),
	});
	expect((await releaseExecutions(api))[0]?.artifacts).toEqual([artifact]);
	run.status = 'completed';
	run.conclusion = 'failure';
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(16_000);
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' })).status).toBe(200);
	expect((await releaseExecutions(api))[0]?.artifacts).toEqual([]);
}, 60_000);

test('a redispatch runs the workflow of the renamed default branch', async () => {
	const { repository, merged } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	const config = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
	expect(config.streams.main.release.workflow.ref).toBe('main');
	repository.refs.set('heads/trunk', merged.sha);
	repository.refs.delete('heads/main');
	repository.defaultBranch = 'trunk';
	config.streams.main.release.workflow.ref = 'trunk';
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(config, null, '\t') }, 'Rename the branch');
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' })).status).toBe(200);
	await world.wait(16_000);
	expect(
		world.github.dispatches.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).map(entry =>
			entry.ref
		),
	).toEqual(['main', 'trunk']);
}, 60_000);

test('a redispatch refuses a release whose version tag targets another commit', async () => {
	const { repository, merged, run } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	const moved = world.github.push(repository, { 'README.md': '# widget\n\nMoved on.\n' }, 'Move the branch');
	repository.refs.set('tags/v1.0.0', moved.sha);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	const refused = await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' });
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		`The version tags of 1.0.0 do not all target ${merged.sha.slice(0, 12)}; retry the operation instead`,
	]);
	await world.wait(16_000);
	expect([
		run.attempt,
		repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).length,
	])
		.toEqual([1, 1]);
}, 60_000);

test('a redispatch refuses a release that has not failed', async () => {
	const { repository, api, merged } = await mergedSetup(true);
	repository.refs.set('tags/v1.0.0', merged.sha);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected a dispatched release');
	const refused = await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' });
	expect([refused.status, field(refused.body, 'error')]).toEqual([
		422,
		'Only a failed or cancelled release can run the current workflow',
	]);
}, 60_000);

test('a redispatch refuses a branch that no longer contains the release commit', async () => {
	const { repository, merged, run } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	repository.refs.set('heads/rewrite', world.github.resolve(repository, merged.sha).parents[0] ?? '');
	const diverged = world.github.push(repository, { 'README.md': '# widget\n\nRewritten.\n' }, 'Rewrite', 'rewrite');
	repository.refs.set(`heads/${repository.defaultBranch}`, diverged.sha);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' })).status).toBe(200);
	await world.wait(16_000);
	const [stopped] = await releaseExecutions(api);
	expect([stopped?.state, stopped?.reason]).toEqual([
		'failed',
		`main is at ${diverged.sha.slice(0, 12)} but this execution builds ${
			merged.sha.slice(0, 12)
		}; prepare the release again`,
	]);
	expect([
		run.attempt,
		repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).length,
	])
		.toEqual([1, 1]);
}, 60_000);

test('a redispatch runs a cancelled release, and a retry then re-runs the failed jobs of that run', async () => {
	const { repository, merged } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	const file = '.github/workflows/release.yml';
	const workflow = world.github.file(repository, file, merged.sha) ?? '';
	world.github.push(repository, { [file]: `${workflow}# fixed\n` }, 'Fix the release workflow');
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	expect((await api('/api/executions/cancel', { id: releaseExecution.id })).status).toBe(200);
	expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'redispatch' })).status).toBe(200);
	await world.wait(16_000);
	const current = repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id)[1];
	if (!current) throw new Error('Expected a run of the current workflow');
	current.status = 'completed';
	current.conclusion = 'failure';
	await world.workflowRun(repository, current, 'failure', 'workflow_dispatch');
	await world.wait(16_000);
	expect((await releaseExecutions(api))[0]?.state).toBe('failed');
	expect((await api('/api/executions/recover', { id: releaseExecution.id, recovery: 'retry' })).status).toBe(200);
	await world.wait(16_000);
	const [retried] = await releaseExecutions(api);
	expect([
		current.attempt,
		retried?.runId,
		repository.runs.filter(entry => entry.inputs.beepboop_execution_id === releaseExecution.id).length,
	]).toEqual([2, current.id, 2]);
}, 60_000);

test('a redispatch refuses a release that never ran', async () => {
	const repository = widget(world.github);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const next = world.github.push(repository, { 'package.json': manifest('widget', '1.0.1') }, 'Raise the version');
	passChecks(repository, next.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const waiting = (await releaseExecutions(api)).find(releaseExecution => releaseExecution.sourceSha === next.sha);
	if (!waiting) throw new Error('Expected a release waiting for approval');
	expect(waiting.state).toBe('awaiting-approval');
	world.github.recordTag(repository, 'v1.0.1', 'f'.repeat(40), next.sha, true);
	expect((await api('/api/executions/cancel', { id: waiting.id })).status).toBe(200);
	const refused = await api('/api/executions/recover', { id: waiting.id, recovery: 'redispatch' });
	expect([refused.status, field(refused.body, 'error')]).toEqual([422, 'Publish this release first; it never ran']);
}, 60_000);

test('executions recover --action redispatch --json prints the operation without following it', async () => {
	await savedClient(world, directory);
	const { repository, merged } = await failedRelease(true);
	const api = bearer(world, await world.cliSession());
	world.github.recordTag(repository, 'v1.0.0', 'f'.repeat(40), merged.sha, true);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected the failed release');
	const printed = await runCli(['executions', 'recover', releaseExecution.id, '--action', 'redispatch', '--json']);
	expect(printed.exitCode).toBe(0);
	expect(JSON.parse(printed.stdout.join(''))).toEqual(
		expect.objectContaining({ id: releaseExecution.id, state: 'ready' }),
	);
}, 60_000);

test('a retried release reuses the draft its execution recorded', async () => {
	const { merged, draft, retry, drafts } = await failedRelease();
	const retried = await retry();
	expect(retried?.draftRelease).toEqual(draft);
	expect(drafts().map(release => [release.id, release.target])).toEqual([[draft.id, merged.sha]]);
}, 60_000);

test('a retried release adopts a bot draft with the same tag and commit when its own draft is gone', async () => {
	const { merged, draft, retry, drafts } = await failedRelease();
	const [release] = drafts();
	if (!release) throw new Error('Expected the draft release');
	release.id = draft.id + 500;
	const retried = await retry();
	expect(retried?.draftRelease).toEqual({ id: draft.id + 500, tag: 'v1.0.0' });
	expect(drafts().map(entry => [entry.id, entry.target])).toEqual([[draft.id + 500, merged.sha]]);
}, 60_000);

test('a retried release deletes a stale bot draft for another commit and keeps one draft', async () => {
	const { repository, merged, draft, retry, drafts } = await failedRelease();
	const [release] = drafts();
	if (!release) throw new Error('Expected the draft release');
	release.id = draft.id + 500;
	release.target = 'f'.repeat(40);
	const retried = await retry();
	const kept = retried?.draftRelease?.id;
	if (kept === undefined) throw new Error('Expected a draft on the retried release');
	expect(repository.releases.includes(release)).toBe(false);
	expect([kept === draft.id, kept === release.id]).toEqual([false, false]);
	expect(drafts().map(entry => [entry.id, entry.target])).toEqual([[kept, merged.sha]]);
}, 60_000);

async function grantNpmToken(api: Api, repository: Repository) {
	await world.elevate();
	expect(
		(await api('/api/credentials/replace', {
			alias: 'npm-token',
			value: 'secret',
			proof: 'proof',
			expectedVersion: null,
		}))
			.status,
	).toBe(200);
	await world.elevate();
	const granted = await api('/api/credentials/grant', {
		proof: 'proof',
		selection: {
			alias: 'npm-token',
			repositoryId: repository.id,
			stream: 'main',
			operation: 'release',
			delivery: 'runtime',
		},
	});
	expect(granted.status).toBe(200);
}

test('a push release waits for its credential grant and dispatches once the grant exists', async () => {
	const repository = widget(world.github, { publishWhen: 'version-commit-pushed' });
	world.npm.publish('widget', '1.0.0');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const merged = world.github.push(repository, { 'package.json': manifest('widget', '1.1.0') }, 'Release 1.1.0');
	passChecks(repository, merged.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(60_000);
	const [waiting] = await releaseExecutions(api);
	expect([waiting?.state, waiting?.sourceSha, waiting?.reason]).toEqual([
		'awaiting-approval',
		merged.sha,
		'no runtime grant for publish.yml: npm-token',
	]);
	expect(world.github.dispatches).toEqual([]);

	await grantNpmToken(api, repository);
	await world.wait(16_000);
	const [approved] = await releaseExecutions(api);
	expect(approved?.reason).toBeUndefined();
	expect(approved?.approvedAt).toBeNumber();
	expect(world.github.dispatches.map(dispatch => dispatch.inputs.beepboop_execution_id)).toEqual([approved?.id]);
}, 60_000);

test(
	'a release of a package without a license waits with the reason, refuses approval and releases once the license lands',
	async () => {
		const repository = widget(world.github, { publishWhen: 'version-commit-pushed' });
		world.npm.publish('widget', '1.0.0');
		const api = bearer(world, await world.cliSession());
		expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
		await grantNpmToken(api, repository);
		const unlicensed = world.github.push(
			repository,
			{ 'package.json': npmManifest('widget', '1.1.0', { license: undefined }) },
			'Release 1.1.0',
		);
		passChecks(repository, unlicensed.sha);
		expect((await world.push(repository)).status).toBe(202);
		await world.wait(60_000);
		const [blocked] = await releaseExecutions(api);
		if (!blocked) throw new Error('Expected a release');
		expect([blocked.state, blocked.sourceSha, blocked.reason]).toEqual([
			'awaiting-approval',
			unlicensed.sha,
			'metadata incomplete: widget (package.json) lacks license',
		]);
		expect(world.github.dispatches).toEqual([]);
		expect((await api('/api/executions/approval-readiness', { id: blocked.id })).body).toEqual({
			problems: [],
			blocked: ['widget (package.json) lacks license'],
		});
		world.network.serve('api.github.com', request =>
			new URL(request.url).pathname.endsWith('/status')
				? new Response(null, { status: 500 })
				: world.github.handle(request));
		expect((await api('/api/executions/approval-readiness', { id: blocked.id })).body).toEqual({
			problems: [],
			blocked: ['widget (package.json) lacks license'],
		});
		world.network.serve('api.github.com', request => world.github.handle(request));
		const forced = await api('/api/executions/publish', { id: blocked.id, sourceSha: unlicensed.sha, force: true });
		expect([forced.status, text(forced.body, 'error')]).toEqual([422, 'widget (package.json) lacks license']);

		const licensed = world.github.push(
			repository,
			{ 'package.json': npmManifest('widget', '1.1.0') },
			'Add the license',
		);
		passChecks(repository, licensed.sha);
		expect((await world.push(repository)).status).toBe(202);
		await world.wait(60_000);
		const settled = new Map(
			(await releaseExecutions(api)).map(releaseExecution => [releaseExecution.sourceSha, releaseExecution]),
		);
		expect(settled.get(unlicensed.sha)?.state).toBe('cancelled');
		const released = settled.get(licensed.sha);
		expect([released?.reason, typeof released?.approvedAt]).toEqual(['waiting on GitHub (queued)', 'number']);
		expect(world.github.dispatches.map(dispatch => dispatch.inputs.beepboop_execution_id)).toEqual([released?.id]);
	},
	60_000,
);

test('a release waits for the release of the same commit that publishes its dependency', async () => {
	const releaseStage = (name: string) => ({
		packages: [`pkg:npm/${name}`],
		required: [`pkg:npm/${name}`],
		prepare: { strategy: 'managed' },
		release: { approval: 'push', workflow: { file: 'publish.yml', publications: [`pkg:npm/${name}`] } },
	});
	const repository = widget(world.github, { configured: false });
	world.github.push(repository, {
		'.github/beepboop.json': JSON.stringify({
			managers: ['npm', 'workflow'],
			streams: { main: releaseStage('widget'), cli: releaseStage('gadget') },
		}),
		'packages/gadget/package.json': manifest('gadget', '1.0.0', { widget: '^1.0.0' }),
		'packages/gadget/README.md': '# gadget\n',
		'packages/gadget/LICENSE': licenseText,
	}, 'Release the gadget CLI separately');
	passChecks(repository, world.github.head(repository));
	world.npm.publish('widget', '1.0.0');
	world.npm.publish('gadget', '1.0.0');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const merged = world.github.push(repository, {
		'package.json': manifest('widget', '1.1.0'),
		'packages/gadget/package.json': manifest('gadget', '1.1.0', { widget: '^1.1.0' }),
	}, 'Release 1.1.0');
	passChecks(repository, merged.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const byStream = async () =>
		new Map((await releaseExecutions(api)).map(releaseExecution => [releaseExecution.stream, releaseExecution]));
	const first = await byStream();
	const main = first.get(defaultStreamName), cli = first.get(streamName('cli'));
	if (!main || !cli) throw new Error('Expected releases for both streams');
	expect([cli.state, cli.reason]).toEqual([
		'awaiting-approval',
		'waiting for main: pkg:npm/widget',
	]);
	expect(world.github.dispatches.map(dispatch => dispatch.inputs.beepboop_execution_id)).toEqual([main.id]);

	await finish(repository, main, 'widget', '1.1.0');
	await world.wait(16_000);
	const second = await byStream();
	expect(second.get(defaultStreamName)?.state).toBe('succeeded');
	expect(second.get(streamName('cli'))?.reason).toBeUndefined();
	expect(world.github.dispatches.map(dispatch => dispatch.inputs.beepboop_execution_id)).toEqual([main.id, cli.id]);
}, 60_000);

test('a release waits for the pending release of its dependency from an earlier version commit', async () => {
	const releaseStage = (name: string) => ({
		packages: [`pkg:npm/${name}`],
		required: [`pkg:npm/${name}`],
		prepare: { strategy: 'managed' },
		release: { approval: 'push', workflow: { file: 'publish.yml', publications: [`pkg:npm/${name}`] } },
	});
	const repository = widget(world.github, { configured: false });
	world.github.push(repository, {
		'.github/beepboop.json': JSON.stringify({
			managers: ['npm', 'workflow'],
			streams: { main: releaseStage('widget'), cli: releaseStage('gadget') },
		}),
		'packages/gadget/package.json': manifest('gadget', '1.0.0', { widget: '^1.0.0' }),
		'packages/gadget/README.md': '# gadget\n',
		'packages/gadget/LICENSE': licenseText,
	}, 'Release the gadget CLI separately');
	passChecks(repository, world.github.head(repository));
	world.npm.publish('widget', '1.0.0');
	world.npm.publish('gadget', '1.0.0');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const raised = world.github.push(repository, {
		'package.json': manifest('widget', '1.1.0'),
		'packages/gadget/package.json': manifest('gadget', '1.0.0', { widget: '^1.1.0' }),
	}, 'Release widget 1.1.0');
	repository.checks.set(raised.sha, [{ name: 'test', status: 'in_progress', conclusion: null, runId: 1 }]);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const gadget = world.github.push(
		repository,
		{ 'packages/gadget/package.json': manifest('gadget', '1.1.0', { widget: '^1.1.0' }) },
		'Release gadget 1.1.0',
	);
	passChecks(repository, gadget.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const byStream = new Map(
		(await releaseExecutions(api)).map(releaseExecution => [releaseExecution.stream, releaseExecution]),
	);
	expect([byStream.get(defaultStreamName)?.sourceSha, byStream.get(streamName('cli'))?.sourceSha]).toEqual([
		raised.sha,
		gadget.sha,
	]);
	expect([byStream.get(streamName('cli'))?.state, byStream.get(streamName('cli'))?.reason]).toEqual([
		'awaiting-approval',
		'waiting for main: pkg:npm/widget',
	]);
	expect(world.github.dispatches).toEqual([]);
}, 60_000);

test.each(
	[
		[
			'releases while a job with an environment waits',
			'    environment: tag\n',
			'waiting',
			null,
			'actions.yml',
			1,
			undefined,
			true,
		],
		[
			'waits for an unfinished job without an environment',
			'',
			'waiting',
			null,
			'actions.yml',
			0,
			'publish running',
			true,
		],
		[
			'waits for an unfinished job whose workflow file the commit lacks',
			'    environment: tag\n',
			'waiting',
			null,
			'removed.yml',
			0,
			'publish running',
			true,
		],
		[
			'stops at a failed job with an environment',
			'    environment: tag\n',
			'completed',
			'failure',
			'actions.yml',
			0,
			'checks failed: publish',
			true,
		],
		[
			'names the conclusion of a cancelled job',
			'',
			'completed',
			'cancelled',
			'actions.yml',
			0,
			'checks failed: publish (cancelled)',
			true,
		],
		[
			'waits while its only check is a job with an environment',
			'    environment: tag\n',
			'waiting',
			null,
			'actions.yml',
			0,
			'no verification check yet',
			false,
		],
		[
			'waits while only its release workflow has run',
			'',
			'waiting',
			null,
			'publish.yml',
			0,
			'no verification check yet',
			false,
		],
	] as const,
)('a release %s', async (_case, environment, status, conclusion, file, dispatched, reason, verified) => {
	const repository = widget(world.github, { configured: false });
	world.github.push(repository, {
		'.github/beepboop.json': JSON.stringify({
			managers: ['npm', 'workflow'],
			streams: {
				main: {
					packages: ['pkg:npm/widget'],
					required: ['pkg:npm/widget'],
					prepare: { strategy: 'managed' },
					release: { approval: 'push', workflow: { file: 'publish.yml', publications: ['pkg:npm/widget'] } },
				},
			},
		}),
		'.github/workflows/actions.yml': [
			'on: push',
			'jobs:',
			'  verify:',
			'    runs-on: ubuntu-latest',
			'    steps:',
			'      - run: bun test',
			'  publish:',
			'    needs: verify',
			`${environment}    runs-on: ubuntu-latest`,
			'    steps:',
			'      - run: bun run publish-actions',
			'',
		].join('\n'),
	}, 'Publish the Actions after verification');
	passChecks(repository, world.github.head(repository));
	world.npm.publish('widget', '1.0.0');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const raised = world.github.push(repository, { 'package.json': manifest('widget', '1.1.0') }, 'Release widget 1.1.0');
	repository.runs.push({
		id: 77,
		path: `.github/workflows/${file}`,
		event: 'push',
		headSha: raised.sha,
		headBranch: repository.defaultBranch,
		status: 'in_progress',
		conclusion: null,
		attempt: 1,
		title: 'Release widget 1.1.0',
		inputs: {},
	});
	const checks: CheckRun[] = [{ name: 'publish', status, conclusion, runId: 77 }];
	if (verified) checks.unshift({ name: 'verify', status: 'completed', conclusion: 'success', runId: 77 });
	repository.checks.set(raised.sha, checks);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const [releaseExecution] = await releaseExecutions(api);
	expect([releaseExecution?.sourceSha, releaseExecution?.reason]).toEqual([raised.sha, reason]);
	expect(world.github.dispatches.filter(dispatch => dispatch.file === 'publish.yml')).toHaveLength(dispatched);
	if (dispatched) return;
	const forced = await api('/api/executions/publish', { id: releaseExecution?.id, sourceSha: raised.sha, force: true });
	expect([forced.status, field(forced.body, 'state'), field(forced.body, 'reason')]).toEqual([200, 'ready', undefined]);
}, 60_000);

test.each([
	['succeeds once the registry lists the unreported package', true, 'succeeded', undefined],
	[
		'stays blocked and names the package the run left unreported',
		false,
		'blocked',
		'The workflow run reported no outcome for pkg:npm/gadget.',
	],
])('a release whose run reports one of two required packages %s', async (_case, listed, state, reason) => {
	const repository = widget(world.github, { configured: false });
	world.github.push(repository, {
		'.github/beepboop.json': JSON.stringify({
			managers: ['npm', 'workflow'],
			streams: {
				main: {
					packages: ['pkg:npm/widget', 'pkg:npm/gadget'],
					required: ['pkg:npm/widget', 'pkg:npm/gadget'],
					prepare: { strategy: 'managed' },
					release: {
						approval: 'push',
						workflow: { file: 'publish.yml', publications: ['pkg:npm/widget', 'pkg:npm/gadget'] },
					},
				},
			},
		}),
		'packages/gadget/package.json': manifest('gadget', '1.0.0'),
		'packages/gadget/README.md': '# gadget\n',
		'packages/gadget/LICENSE': licenseText,
	}, 'Release the gadget with the widget');
	passChecks(repository, world.github.head(repository));
	world.npm.publish('widget', '1.0.0');
	world.npm.publish('gadget', '1.0.0');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const raised = world.github.push(repository, {
		'package.json': manifest('widget', '1.1.0'),
		'packages/gadget/package.json': manifest('gadget', '1.1.0'),
	}, 'Release 1.1.0');
	passChecks(repository, raised.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(16_000);
	const [releaseExecution] = await releaseExecutions(api);
	if (!releaseExecution) throw new Error('Expected a release');
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === releaseExecution.id);
	if (!run) throw new Error('Expected a dispatched run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'publish.yml');
	await begin(world, identity, releaseExecution.id, releaseExecution.stream, 'release');
	world.npm.publish('widget', '1.1.0');
	if (listed) world.npm.publish('gadget', '1.1.0');
	await runAction(world, 'report', identity, {
		EXECUTION_ID: releaseExecution.id,
		PUBLICATIONS: JSON.stringify([
			{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.1.0', outcome: 'succeeded' },
		]),
	});
	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(2_000);
	const [settled] = await releaseExecutions(api);
	expect([settled?.state, settled?.reason]).toEqual([state, reason]);
}, 60_000);
