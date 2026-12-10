import { expect, spyOn, test } from 'bun:test';
import { join } from 'node:path';
import { begin, runAction, runIdentity } from '@root/test/support/actions.ts';
import { discoveredWidget } from '@root/test/support/client.ts';
import { defined } from '@root/test/support/defined.ts';
import { executionIdOf, operationOf } from '@root/test/support/execution-ids.ts';
import type { ExecutionChanges } from '@root/test/support/executions.ts';
import { inAnyState } from '@root/test/support/executions.ts';
import { ownerId } from '@root/test/support/github.ts';
import { bearer, text } from '@root/test/support/http.ts';
import { packedRelease } from '@root/test/support/packed-release.ts';
import { loggedErrors } from '@root/test/support/process.ts';
import { approveRelease, only, prepareRelease } from '@root/test/support/releases.ts';
import { editableConfiguration, jsonFile, npmManifest, passChecks, widget } from '@root/test/support/repositories.ts';
import { fakeSigner, signingKey } from '@root/test/support/signing.ts';
import { streamName } from '@root/test/support/streams.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld, origin } from '@root/test/support/world.ts';
import { experimental_AstroContainer } from 'astro/container';
import { Effect, Schema, Struct } from 'effect';
import { Window } from 'happy-dom';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { ProjectionBackfill } from '@/automation/projection-backfill.ts';
import { Automation } from '@/automation/service.ts';
import { Store } from '@/automation/store.ts';
import { routes } from '@/contract/routes.ts';
import { recoveryActionLabels } from '@/contract/views.ts';
import { mergeApprover } from '@/domain/execution-approvers.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import { requireReady } from '@/domain/repository.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { fileSource } from '@/domain/version-tags.ts';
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
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import { createExecution, inState, runFailedNote } from '@/release/domain/execution/execution.ts';
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { executionId, releaseEventId } from '@/release/domain/identity-keys.ts';
import type { ReleaseSummary } from '@/release/domain/summaries.ts';
import {
	checksPolicy,
	executionStateLabel,
	needingUser,
	releaseProgress,
	releaseSetSummaries,
	releaseSummaries,
} from '@/release/domain/summaries.ts';
import { loaders } from '@/server/loaders.ts';
import { executionCard, pipeline } from '@/server/views/executions.ts';
import { overview } from '@/server/views/overview.ts';
import { releaseStatus } from '@/server/views/tone.ts';
import { packageDestinations } from '@/ui/destinations.ts';

type Component = Parameters<experimental_AstroContainer['renderToString']>[0];
const componentModule = mutableStruct({
	default: Schema.declare<Component>((value): value is Component => typeof value === 'function'),
});

let world: World;
eachWorld(created => {
	world = created;
});

test('a managed release travels from discovery to a verified publication', async () => {
	const repository = widget(world.github);
	world.npm.publish('widget', '1.0.0');
	const api = bearer(world, await world.cliSession());

	const discovered = await api('/api/repositories/discover', { repository: 'octo/widget' });
	expect(discovered.status).toBe(200);
	expect(text(discovered.body, 'name')).toBe('octo/widget');

	const { plan, prepared } = await prepareRelease(api, {
		repositoryId: repository.id,
		stream: 'main',
		version: '1.1.0',
	});
	expect(plan.status).toBe(200);
	expect(prepared.status).toBe(200);
	expect(text(prepared.body, 'state')).toBe('ready');
	await world.wait(20_000);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('No version PR');
	expect(world.github.file(repository, 'package.json', pull.head.sha)).toContain('"version": "1.1.0"');

	const merged = world.github.merge(repository, pull.number);
	passChecks(repository, merged.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(1_000);
	const releaseExecution = await only(api, 'release');
	expect(releaseExecution.state).toBe('awaiting-approval');
	expect(releaseExecution.sourceSha).toBe(merged.sha);

	let open = 0, peak = 0, failing = false;
	world.network.serve('api.github.com', async request => {
		peak = Math.max(peak, ++open);
		for (let turn = 0; turn < 20; turn++) await Promise.resolve();
		const response = failing && new URL(request.url).pathname.endsWith('/status')
			? new Response(null, { status: 500 })
			: await world.github.handle(request);
		open--;
		return response;
	});
	const readiness = await api('/api/executions/approval-readiness', { id: releaseExecution.id });
	expect(readiness.body).toEqual({ problems: [], blocked: [] });
	expect(peak).toBeGreaterThanOrEqual(4);
	failing = true;
	const unreadable = await api('/api/executions/approval-readiness', { id: releaseExecution.id });
	expect(unreadable.status).not.toBe(200);
	world.network.serve('api.github.com', request => world.github.handle(request));
	const approved = await api('/api/executions/publish', { id: releaseExecution.id, sourceSha: merged.sha });
	expect(text(approved.body, 'state')).toBe('ready');

	await world.wait(16_000);
	const [dispatch] = world.github.dispatches;
	expect(dispatch?.inputs.beepboop_execution_id).toBe(releaseExecution.id);
	const run = repository.runs.at(-1);
	if (!run) throw new Error('No workflow run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'publish.yml');
	const deprecation = '.github/beepboop.json: streams.main.promote is deprecated. Use streams.main.release.';
	const beginOperation =
		'.github/workflows/mirror.yml: actions/begin begins the deprecated operation promote. Beepboop renames it to release once the GitHub App installation has Workflows: write permission.';
	for (
		const finding of [
			{ code: 'deprecated-key', path: '.github/beepboop.json', message: deprecation },
			{ code: 'deprecated-begin-operation', path: '.github/workflows/mirror.yml', message: beginOperation },
		]
	) {
		await world.db.prepare(
			"UPDATE repositories SET document=json_insert(document,'$.findings[#]',json(?)) WHERE id=?",
		).bind(
			JSON.stringify({
				code: finding.code,
				severity: 'warning',
				subject: { kind: 'file', path: finding.path },
				message: finding.message,
			}),
			repository.id,
		).run();
	}
	const begun = await begin(world, identity, releaseExecution.id, 'main', 'release');
	expect(begun.outputs['execution-id']).toBe(releaseExecution.id);
	expect(begun.logs.filter(line => line.startsWith('::warning'))).toEqual([
		`::warning file=.github/beepboop.json::${deprecation}`,
		`::warning file=.github/workflows/mirror.yml::${beginOperation}`,
	]);
	expect(text(JSON.parse(begun.outputs.context ?? '{}'), 'state')).toBe('running');

	world.npm.publish('widget', '1.1.0');
	const reported = await runAction(world, 'report', identity, {
		EXECUTION_ID: releaseExecution.id,
		PUBLICATIONS: JSON.stringify([
			{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.1.0', outcome: 'succeeded' },
			{
				id: 'github-release:octo/widget',
				manager: 'github-release',
				name: repository.name,
				version: 'v1.1.0',
				outcome: 'succeeded',
			},
		]),
	});
	expect(reported.outputs.result).toContain('"outcome":"succeeded"');
	expect((await only(api, 'release')).release).toMatchObject({ tag: 'v1.1.0', commit: merged.sha });

	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(2_000);
	expect((await only(api, 'release')).state).toBe('succeeded');
	const journal = await world.coordinator(repository).exportJournal();
	const executions = journal.filter(entry => entry.key.startsWith('execution:')).map(entry =>
		decodeExecutionV1(entry.value)
	);
	expect(executions.map(execution => execution.operation).sort()).toEqual(['prepare', 'release']);
	for (const execution of executions) {
		expect(execution.id).toBe(
			await Effect.runPromise(
				executionId(execution.repositoryId, execution.stream, execution.operation, execution.trigger),
			),
		);
	}
	const preparation = executions.find(execution => execution.operation === 'prepare');
	expect(preparation && executionTriggerKey(preparation.trigger)).toBe(`plan:${text(plan.body, 'planId')}`);
	const succeeded = await only(api, 'release');
	expect(journal.find(entry => entry.key.startsWith('release-event:'))?.value).toMatchObject({
		release: { tag: 'v1.1.0', commit: merged.sha },
	});
	expect(journal.filter(entry => entry.key.startsWith('release-event:')).map(entry => entry.key)).toEqual([
		`release-event:${releaseEventId({ ...succeeded, version: '1.1.0' })}`,
	]);
	expect(world.github.unhandled).toEqual([]);
	expect(world.network.unrouted).toEqual([]);
});

async function finishedRelease(outcome: 'pending' | 'skipped' | 'cancelled', published = false) {
	const conclusion = outcome === 'cancelled' ? 'cancelled' : 'success';
	const session = await world.cliSession();
	const repository = await discoveredWidget(world, session);
	const api = bearer(world, session);
	const raised = world.github.push(repository, { 'package.json': npmManifest('widget', '1.1.0') }, 'Release 1.1.0');
	passChecks(repository, raised.sha);
	await world.push(repository);
	await world.wait(1_000);
	const { releaseExecution } = await approveRelease(api, raised.sha);
	expect(releaseExecution.state).toBe('awaiting-approval');
	await world.wait(16_000);
	const run = repository.runs.at(-1);
	if (!run) throw new Error('No workflow run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'publish.yml');
	await begin(world, identity, releaseExecution.id, 'main', 'release');
	const token = await runAction(world, 'token', identity, {
		EXECUTION_ID: releaseExecution.id,
		PERMISSIONS: '{"contents":"read"}',
	});
	await runAction(world, 'report', identity, {
		EXECUTION_ID: releaseExecution.id,
		PUBLICATIONS: JSON.stringify([
			{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.1.0', outcome },
		]),
	});
	if (published) world.npm.publish('widget', '1.1.0');
	run.status = 'completed';
	run.conclusion = conclusion;
	await world.workflowRun(repository, run, conclusion, 'workflow_dispatch');
	await world.wait(2_000);
	const entry = (await world.coordinator(repository).exportJournal()).find(entry =>
		entry.key === `execution:${releaseExecution.id}`
	);
	const stored = decodeSync(mutableRecord(Schema.String, Schema.Unknown), entry?.value);
	return { api, repository, raised, releaseExecution, stored, token, finished: await only(api, 'release') };
}

test('the token action outputs the bot identity as an insertable Git environment', async () => {
	const { token } = await finishedRelease('pending');
	const login = token.outputs['bot-login'];
	const email = token.outputs['bot-email'];
	expect(login).toMatch(/\[bot\]$/);
	expect(JSON.parse(token.outputs['git-identity'] ?? '')).toEqual({
		GIT_AUTHOR_NAME: login,
		GIT_AUTHOR_EMAIL: email,
		GIT_COMMITTER_NAME: login,
		GIT_COMMITTER_EMAIL: email,
	});
	expect(token.outputs['gitId']).toBe(token.outputs['git-identity']);
	expect(token.logs).toContain('::warning::The gitId output of actions/token is deprecated; read git-identity');
});

test('an execution whose workflow run finished and whose registry publication appears late is verified without a second approval', async () => {
	const { api, repository, raised, releaseExecution, stored, finished } = await finishedRelease('pending');
	expect(finished.state).toBe('verifying');
	expect(finished.publications.map(publication => publication.outcome)).toEqual(['pending']);
	expect(stored['state']).toBe('verifying');
	expect(executionCard(finished, Date.now()).missing).toEqual([]);
	const counts = (state: Execution['state']) => {
		const { attention, active } = overview({
			section: 'overview',
			completed: [],
			repositories: { readable: [], unreadable: [] },
			executions: { readable: [inAnyState(finished, state)], unreadable: [] },
		});
		return { attention, active };
	};
	expect(counts('verifying')).toEqual({ attention: 0, active: 1 });
	expect(counts('awaiting-approval')).toEqual({ attention: 1, active: 0 });
	expect(releaseSummaries([inState(finished, 'awaiting-approval')]).map(release => release.attention)).toEqual([
		true,
	]);
	expect((await api('/api/executions/publish', { id: releaseExecution.id, sourceSha: raised.sha })).status).not.toBe(
		200,
	);

	world.npm.publish('widget', '1.1.0');
	await world.wait(61_000);
	const settled = await only(api, 'release');
	expect(settled.state).toBe('succeeded');
	expect(settled.publications.map(publication => publication.outcome)).toEqual(['succeeded']);
	expect(world.github.dispatches).toHaveLength(1);
	await api('/api/repositories/discover', { repository: repository.name });
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('No stored repository');
	const unreported = { ...inState(finished, 'awaiting-approval'), publications: [] };
	expect(releaseSummaries([unreported]).map(release => [release.verified, release.publications])).toEqual([
		[0, [{ id: 'pkg:npm/widget', outcome: 'waiting' }]],
	]);
	expect(releaseSummaries([unreported], [record]).map(release => [release.verified, release.publications])).toEqual([
		[1, [{ id: 'pkg:npm/widget', outcome: 'succeeded' }]],
	]);
	expect(releaseSummaries([{ ...unreported, version: '1.2.0' }], [record]).map(release => release.verified)).toEqual([
		0,
	]);
	expect(executionCard(finished, Date.now())).toMatchObject({
		release: undefined,
		publications: [{ outcome: 'pending', href: 'https://www.npmjs.com/package/widget' }],
	});
	const failed = finished.publications.map(publication => ({ ...publication, outcome: 'failed' as const }));
	expect(executionCard({ ...finished, publications: failed }, Date.now()).publications.map(p => p.href)).toEqual([
		'https://www.npmjs.com/package/widget',
	]);
	expect(executionCard(settled, Date.now())).toMatchObject({
		release: { tag: 'v1.1.0', href: 'https://github.com/octo/widget/releases/tag/v1.1.0' },
		publications: [{ href: 'https://www.npmjs.com/package/widget/v/1.1.0' }],
	});
	const module = settled.publications.map(publication => ({
		...publication,
		manager: 'go' as const,
		name: 'statute.kjanat.dev',
		version: '0.13.1',
	}));
	expect(executionCard({ ...settled, publications: module }, Date.now()).publications.map(p => p.href)).toEqual([
		'https://pkg.go.dev/statute.kjanat.dev@v0.13.1',
	]);
	const scoped = settled.publications.flatMap(publication => [
		{ ...publication, manager: 'npm' as const, name: '@kjanat/beepboop', version: '0.1.0' },
		{ ...publication, manager: 'jsr' as const, name: '@kjanat/beepboop', version: '0.1.0' },
	]);
	expect(executionCard({ ...settled, publications: scoped }, Date.now()).publications.map(p => p.href)).toEqual([
		'https://www.npmjs.com/package/@kjanat/beepboop/v/0.1.0',
		'https://jsr.io/@kjanat/beepboop@0.1.0',
	]);
});

test('the overview counts only executions that still need the user and shows each version as one release', async () => {
	const { finished, repository } = await finishedRelease('pending');
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('No stored repository');
	const now = Date.now();
	const run = (id: string, at: number, { state = finished.state, ...changes }: ExecutionChanges): Execution => ({
		...inAnyState(finished, state),
		id: executionIdOf(id),
		createdAt: now + at,
		updatedAt: now + at,
		...changes,
	});
	const prepared = { operation: operationOf('prepare'), publications: [], sourceSha: 'a'.repeat(40) };
	const published = finished.publications.map(publication => ({ ...publication, outcome: 'succeeded' as const }));
	const readable = [
		run('prepare-failed', 1, { ...prepared, state: 'failed' }),
		run('prepare-done', 2, { ...prepared, state: 'succeeded' }),
		run('release-cancelled', 3, { state: 'cancelled' }),
		run('release-done', 4, { state: 'succeeded', publications: published }),
		run('abandoned', 5, { version: '1.0.9', state: 'cancelled' }),
		run('waiting', 6, { version: '2.0.0', state: 'awaiting-approval' }),
		run('next-prepared', 7, { ...prepared, version: '2.1.0', state: 'succeeded' }),
		run('next-running', 8, { version: '2.2.0', state: 'running' }),
	];
	const view = overview({
		section: 'overview',
		completed: [],
		repositories: { readable: [], unreadable: [] },
		executions: { readable, unreadable: [] },
	});
	expect([view.attention, view.waiting.map(entry => entry.id), view.active]).toEqual<(number | string[])[]>([
		2,
		['waiting', 'abandoned'],
		1,
	]);
	const statuses = Object.fromEntries(
		view.releases.map(
			release => [release.version, [release.executions.map(entry => entry.id), releaseStatus(release).label]],
		),
	);
	expect(statuses).toEqual({
		[finished.version ?? '']: [
			['prepare-failed', 'prepare-done', 'release-cancelled', 'release-done'],
			`✓ ${finished.version}`,
		],
		'1.0.9': [['abandoned'], 'Needs attention'],
		'2.0.0': [['waiting'], 'Waiting for you to publish'],
		'2.1.0': [['next-prepared'], 'Prepared'],
		'2.2.0': [['next-running'], 'In progress'],
	});
	expect(view.releases.find(release => release.version === finished.version)?.commit).toBe(finished.sourceSha);
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Overview.astro'));
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
		props: {
			data: {
				section: 'overview',
				completed: [],
				repositories: { readable: [record], unreadable: [] },
				executions: { readable, unreadable: [] },
			},
		},
		request: new Request(`${origin}/`),
	});
	const page = new Window();
	page.document.body.innerHTML = html;
	const texts = (selector: string) =>
		[...page.document.querySelectorAll(selector)].map(element => element.textContent.trim());
	expect(texts('h2').slice(0, 2)).toEqual(['Needs your attention', 'Recent releases']);
	expect(texts('.release-path li')).toContain('Publish commit');
	expect(texts('.release-path li')).not.toContain('Approve commit');
	const text = page.document.body.textContent;
	expect(text).toContain('Release execution');
	expect(text).toContain('Preparation execution');
	expect(text).toContain('waiting for you to publish');
	expect(texts('*')).not.toContain('release');
	await page.happyDOM.close();
});

test('overview removes expired failures and intentional cancellations while keeping release history', async () => {
	const { finished } = await finishedRelease('pending');
	const now = Date.parse('2026-12-10T12:00:00Z');
	const cutoff = Date.parse('2026-12-03T12:00:00Z');
	const run = (id: string, version: string, at: number, state: Execution['state']): Execution => ({
		...inAnyState(finished, state),
		id: executionIdOf(id),
		version,
		createdAt: at,
		updatedAt: at,
	});
	const intentional = inState(run('intentional', '1.0.4', now, 'cancelled'), 'cancelled');
	intentional.cancelledBy = { kind: 'admin', subject: String(ownerId) };
	const readable = [
		run('recent-failure', '1.0.1', cutoff + 1, 'failed'),
		run('expired-failure', '1.0.2', cutoff, 'failed'),
		run('expired-cancellation', '1.0.3', cutoff - 1, 'cancelled'),
		intentional,
		run('recent-cancellation', '1.0.5', now - 1, 'cancelled'),
		run('old-approval', '2.0.0', cutoff - 100, 'awaiting-approval'),
		run('old-blocker', '2.1.0', cutoff - 200, 'blocked'),
	];
	const view = overview({
		section: 'overview',
		completed: [],
		repositories: { readable: [], unreadable: [] },
		executions: { readable, unreadable: [] },
	}, now);
	expect(view.attention).toBe(4);
	expect(view.waiting.map(run => run.id).sort()).toEqual<string[]>([
		'old-approval',
		'old-blocker',
		'recent-cancellation',
		'recent-failure',
	]);
	expect(view.releases.flatMap(release => release.executions).map(run => run.id).sort()).toEqual(
		readable.map(run => run.id).sort(),
	);
	expect(view.releases.find(release => release.latest.id === 'expired-failure')?.attention).toBe(false);
	expect(view.releases.find(release => release.latest.id === 'expired-failure')?.latest.state).toBe('failed');
});

test('an execution cancelled after a newer release started stays below the unfinished release', async () => {
	const { finished, repository } = await finishedRelease('pending');
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('No stored repository');
	const run = (
		id: string,
		createdAt: number,
		updatedAt: number,
		{ state = finished.state, ...changes }: ExecutionChanges,
	): Execution => ({
		...inAnyState(finished, state),
		id: executionIdOf(id),
		createdAt,
		updatedAt,
		publications: [],
		...changes,
	});
	const readable = [
		run('stale-cancelled', 1, 900, { version: '1.0.0', state: 'cancelled' }),
		run('current-prepare', 2, 100, { version: '1.1.0', operation: 'prepare', state: 'running' }),
		run('stale-failed', 0, 950, { version: '0.9.0', state: 'failed' }),
		run('next-pending', 3, 50, { version: '1.2.0', operation: 'prepare', state: 'pending' }),
		run('awaiting', 4, 40, { version: '1.3.0', state: 'awaiting-approval' }),
	];
	const releases = releaseSummaries(readable).map(release => release.version);
	expect(releases).toEqual(['1.3.0', '1.2.0', '1.1.0', '1.0.0', '0.9.0']);
	const view = overview({
		section: 'overview',
		completed: [],
		repositories: { readable: [], unreadable: [] },
		executions: { readable, unreadable: [] },
	});
	expect(view.releases.map(release => release.version)).toEqual(releases);
	expect(view.waiting.map(entry => entry.id)).toEqual<string[]>(['awaiting']);
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Overview.astro'));
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
		props: {
			data: {
				section: 'overview',
				completed: [],
				repositories: { readable: [record], unreadable: [] },
				executions: { readable, unreadable: [] },
			},
		},
		request: new Request(`${origin}/`),
	});
	const page = new Window();
	page.document.body.innerHTML = html;
	const titles = [...page.document.querySelectorAll('article h2')].map(element => element.textContent.trim());
	expect(titles).toEqual(['Version 1.3.0', 'Version 1.2.0', 'Version 1.1.0', 'Version 1.0.0', 'Version 0.9.0']);
	await page.happyDOM.close();
});

test('GitHub package links preserve literal tags while GoReleaser keeps its version convention', () => {
	for (
		const [manager, version, tag] of [
			['github-release', '0.62.0', '0.62.0'],
			['github-release', 'v0.62.0', 'v0.62.0'],
			['github-release', 'tools/v0.62.0', 'tools/v0.62.0'],
			['goreleaser', '0.62.0', 'v0.62.0'],
		] as const
	) {
		const entries = packageDestinations({
			manager,
			name: 'kjanat/kprint',
			published: version,
			manifest: '',
			versionSource: fileSource(''),
			publication: { kind: 'registry' },
			dependencies: [],
		}, 'kjanat/kprint');
		expect(entries[0]?.href).toBe(`https://github.com/kjanat/kprint/releases/tag/${tag}`);
	}
});

test.each(['1.1.0', 'v1.1.0', 'widget-v1.1.0', 'tools/v1.1.0'])(
	'the runs page preserves release tag %s in its publication table and run card',
	async tag => {
		const { finished } = await finishedRelease('pending');
		const run = (id: string, at: number, { state = finished.state, ...changes }: ExecutionChanges): Execution => ({
			...inAnyState(finished, state),
			id: executionIdOf(id),
			createdAt: at,
			updatedAt: at,
			publications: [],
			...changes,
		});
		const [npm] = finished.publications;
		if (!npm) throw new Error('No publication');
		const { identity: _identity, ...bare } = npm;
		const wheel = {
			...bare,
			identity: { type: 'pypi', name: 'widget', version: npm.version },
			id: 'pkg:pypi/widget',
			manager: 'pypi' as const,
			name: 'widget',
			required: false,
		};
		const notes = {
			...bare,
			identity: { type: 'github', namespace: 'octo', name: 'widget', version: tag },
			id: 'pkg:github/octo/widget',
			manager: 'github-release' as const,
			name: 'octo/widget',
			version: tag,
			required: false,
		};
		const readable = [
			run('crates-execution', 5, { operation: operationOf('crates'), state: 'running', runId: 44, runAttempt: 1 }),
			run('observe-release-execution', 4, {
				operation: operationOf('observe-release'),
				state: 'failed',
				runId: 43,
				runAttempt: 2,
				publications: [{ ...wheel, outcome: 'succeeded' }, { ...notes, outcome: 'succeeded' }],
			}),
			run('release-execution', 3, { state: 'succeeded', publications: [{ ...npm, outcome: 'succeeded' }] }),
			run('cancelled-release-execution', 2, { state: 'cancelled' }),
			run('prepare-execution', 1, { operation: 'prepare', state: 'succeeded' }),
		];
		const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Executions.astro'));
		const container = await experimental_AstroContainer.create();
		const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
			props: { data: { section: 'executions', executions: { readable, unreadable: [] }, repositories: [] } },
			request: new Request(`${origin}/runs`),
		});
		const page = new Window();
		page.document.body.innerHTML = html;
		const all = (selector: string) => [...page.document.querySelectorAll(selector)];
		const words = (selector: string) => all(selector).map(element => element.textContent.replace(/\s+/g, ' ').trim());
		expect(all('.release-pipeline')).toHaveLength(1);
		expect(words('.release-pipeline > .section-heading h2')).toEqual([`Version ${finished.version}`]);
		expect(
			all('.pipeline li').map(
				stage => [stage.querySelector('a, span > span')?.textContent, stage.getAttribute('data-tone')],
			),
		)
			.toEqual([
				['prepare', 'ok'],
				['release', 'ok'],
				['observe-release', 'error'],
				['crates', 'active'],
			]);
		expect(words('.pipeline li small')).toEqual([
			'succeeded ↗',
			'succeeded, attempt 2 ↗',
			'failed, attempt 2 ↗',
			'running ↗',
		]);
		expect(all('.pipeline li .arrow').map(link => link.getAttribute('href')).slice(2)).toEqual([
			'https://github.com/octo/widget/actions/runs/43',
			'https://github.com/octo/widget/actions/runs/44',
		]);
		const table = all('.release-pipeline > .release-detail > .table-scroll tbody tr').map(row => [
			row.querySelector('td')?.firstChild?.textContent?.trim(),
			row.querySelector('.arrow')?.getAttribute('href'),
			row.querySelector('.badge')?.textContent,
		]);
		expect(table).toEqual([
			['widget on npm', `https://www.npmjs.com/package/widget/v/${finished.version}`, 'succeeded'],
			['widget on PyPI', `https://pypi.org/project/widget/${finished.version}/`, 'succeeded'],
			['octo/widget on GitHub release', `https://github.com/octo/widget/releases/tag/${tag}`, 'succeeded'],
		]);
		expect(
			executionCard(
				inState({ ...finished, publications: [{ ...notes, outcome: 'succeeded' }] }, 'succeeded'),
				Date.now(),
			)
				.release,
		).toEqual({
			tag,
			href: `https://github.com/octo/widget/releases/tag/${tag}`,
		});
		expect(
			all('.stage-detail').map(detail => [detail.querySelector('.execution-card')?.id, detail.hasAttribute('open')]),
		)
			.toEqual([
				['prepare-execution', false],
				['release-execution', false],
				['cancelled-release-execution', false],
				['observe-release-execution', true],
				['crates-execution', true],
			]);
		expect(page.document.body.textContent).not.toContain('Still to publish');
		await page.happyDOM.close();
	},
);

test('the executions page filters by repository and folds a settled release', async () => {
	const { finished } = await finishedRelease('pending');
	const published = finished.publications.map(publication => ({ ...publication, outcome: 'succeeded' as const }));
	const { runId: _runId, runAttempt: _runAttempt, workflowSha: _workflowSha, ...unstarted } = finished;
	const actor = 'ab'.repeat(16);
	const readable: Execution[] = [
		inState({
			...unstarted,
			id: executionIdOf('old-a'),
			version: '1.0.0',

			reason: `Cancelled by ${actor}`,
			createdAt: 1,
			updatedAt: 1,
		}, 'cancelled'),
		inState({
			...unstarted,
			id: executionIdOf('old-b'),
			version: '1.0.0',

			reason: `Cancelled by ${actor}`,
			createdAt: 2,
			updatedAt: 2,
		}, 'cancelled'),
		inState(
			{ ...finished, id: executionIdOf('done'), publications: published, createdAt: 3, updatedAt: 3 },
			'succeeded',
		),
		inState({
			...unstarted,
			id: executionIdOf('observed'),
			trigger: parseExecutionTrigger('observed:77'),
			operation: operationOf('crates'),

			publications: [],
			runId: 77,
			createdAt: 4,
			updatedAt: 4,
		}, 'succeeded'),
		inState({
			...finished,
			id: executionIdOf('other'),
			repository: 'octo/gadget',
			repositoryId: 99,

			createdAt: 5,
			updatedAt: 5,
		}, 'running'),
	];
	const unreadable = [
		{ id: 'broken-widget', repositoryId: finished.repositoryId, error: 'widget record' },
		{ id: 'broken-gadget', repositoryId: 99, error: 'gadget record' },
	];
	const completed = [{
		repositoryId: finished.repositoryId,
		stream: finished.stream,
		version: defined(finished.version),
		group: undefined,
		completedAt: 3,
	}];
	expect([...needingUser(readable, completed)]).toEqual([]);
	const unpublished = readable.map(run => run.id === 'done' ? { ...run, publications: [] } : run);
	expect([...needingUser(unpublished)]).toEqual(['old-b']);
	const hotfix = readable.map(run => run.version === '1.0.0' ? { ...run, version: '2.0.0' } : run);
	expect([...needingUser(hotfix, completed)]).toEqual(['old-b']);
	const set = (group: string) => ({ preparationId: executionIdOf('set'), group, mustPublish: [] });
	const groups = readable.map(run => ({ ...run, releaseSet: set(run.version === '1.0.0' ? 'widget' : 'gadget') }));
	expect([...needingUser(groups, completed)]).toEqual(['old-b']);
	const prepared = {
		...inState(finished, 'failed'),
		id: executionIdOf('prepare-failed'),
		operation: operationOf('prepare'),
		publications: [],
		createdAt: 1,
		updatedAt: 1,
	};
	expect([...needingUser([prepared], completed)]).toEqual([]);
	expect([...needingUser([prepared])]).toEqual(['prepare-failed']);
	expect([...needingUser([{ ...prepared, updatedAt: 9 }], completed)]).toEqual(['prepare-failed']);
	expect([...needingUser([{ ...prepared, operation: 'release' }], completed)]).toEqual(['prepare-failed']);
	const built = completed.map(entry => ({ ...entry, version: `${entry.version}+build` }));
	expect([...needingUser([prepared], built)]).toEqual([]);
	expect([...needingUser([{ ...prepared, operation: 'release' }], built)]).toEqual(['prepare-failed']);
	expect([...needingUser([{ ...prepared, version: 'unversioned' }], completed)]).toEqual([]);
	expect([...needingUser([prepared], completed.map(entry => ({ ...entry, version: 'unversioned' })))]).toEqual([
		'prepare-failed',
	]);
	const [old] = releaseSummaries(readable).filter(release => release.version === '1.0.0');
	if (!old) throw new Error('No release');
	expect(pipeline(old, Date.now())?.stages.map(stage => stage.note)).toEqual(['cancelled']);
	expect([
		executionCard(readable[0] ?? finished, Date.now()).reason,
		executionCard(readable[3] ?? finished, Date.now()).release,
	])
		.toEqual([`Cancelled by ${actor.slice(0, 12)}`, undefined]);
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Executions.astro'));
	const container = await experimental_AstroContainer.create();
	const render = async (selected?: string) => {
		const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
			props: {
				data: {
					section: 'executions',
					completed,
					executions: { readable, unreadable },
					repositories: ['octo/gadget', 'octo/widget'],
					selected,
				},
			},
			request: new Request(`${origin}/runs`),
		});
		const page = new Window();
		page.document.body.innerHTML = html;
		const all = (selector: string) => [...page.document.querySelectorAll(selector)];
		const view = {
			filter: page.document.querySelector('form.repository-filter')?.getAttribute('action'),
			options: all('.repository-filter select[name="repository"] option').map(option => [
				option.textContent.trim(),
				option.getAttribute('value'),
				option.hasAttribute('selected'),
			]),
			releases: all('.release-pipeline').map(card => [
				card.querySelector('.eyebrow')?.textContent.trim(),
				card.querySelector('.section-heading .badge')?.textContent.trim(),
				card.querySelector('.release-detail')?.hasAttribute('open'),
			]),
			text: page.document.body.textContent,
			broken: all('.execution-card pre').map(error => error.textContent),
			polled: page.document.querySelector('[data-executions-latest]')?.getAttribute('data-executions-repository'),
		};
		await page.happyDOM.close();
		return view;
	};
	const everything = await render();
	expect(everything.broken).toEqual(['widget record', 'gadget record']);
	expect(everything.filter).toBe('/executions');
	expect(everything.options).toEqual([
		['All repositories', '', true],
		['octo/gadget', 'octo/gadget', false],
		['octo/widget', 'octo/widget', false],
	]);
	expect(everything.releases).toEqual([
		['octo/widget / main', 'cancelled', false],
		['octo/widget / main', `✓ ${finished.version}`, false],
		['octo/gadget / main', 'In progress', true],
	]);
	expect(everything.text).toContain('Started on GitHub');
	const widget = await render('octo/widget');
	expect(widget.options.filter(([, , current]) => current)).toEqual([['octo/widget', 'octo/widget', true]]);
	expect([everything.polled, widget.polled]).toEqual([null, 'octo/widget']);
});

test('the executions loader reads one repository when the page names it', async () => {
	const { finished, repository } = await finishedRelease('pending');
	const load = (name?: string) =>
		world.run(loaders.executions({ env: world.env, actor: 'admin', query: name ? { repository: name } : {} }));
	const named = await load(repository.name);
	expect([named.selected, named.repositories, named.executions.readable.map(run => run.id)]).toEqual([
		repository.name,
		[repository.name],
		(await load()).executions.readable.map(run => run.id),
	]);
	expect(named.executions.readable.map(run => run.id)).toContain(finished.id);
	expect((await load('octo/missing')).selected).toBeUndefined();
	const store = new Store(world.db);
	const other = await Effect.runPromise(store.readExecutions(repository.id + 1));
	expect(other).toEqual([]);
});

test('an earlier execution that still needs the user decides its stage and stays unfolded', async () => {
	const { finished } = await finishedRelease('pending');
	const published = finished.publications.map(publication => ({ ...publication, outcome: 'succeeded' as const }));
	const readable: Execution[] = [
		inState({ ...finished, id: executionIdOf('unknown'), publications: [], createdAt: 1 }, 'uncertain'),
		inState({ ...finished, id: executionIdOf('done'), publications: published, createdAt: 2 }, 'succeeded'),
	];
	const [release] = releaseSummaries(readable);
	if (!release) throw new Error('No release');
	const view = pipeline(release, Date.now());
	expect([view?.status.label, view?.open, view?.stages.map(stage => [stage.execution?.id, stage.tone])]).toEqual([
		'Needs attention',
		true,
		[[executionIdOf('unknown'), 'warn']],
	]);
	expect(view?.stages.flatMap(stage => stage.executions).map(entry => [entry.execution.id, entry.earlier, entry.open]))
		.toEqual([
			[executionIdOf('done'), false, false],
			[executionIdOf('unknown'), true, true],
		]);
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Executions.astro'));
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
		props: { data: { section: 'executions', executions: { readable, unreadable: [] }, repositories: [] } },
		request: new Request(`${origin}/runs`),
	});
	const page = new Window();
	page.document.body.innerHTML = html;
	const folds = [...page.document.querySelectorAll('details[data-fold]')].map(fold => [
		fold.getAttribute('data-fold'),
		fold.hasAttribute('open'),
	]);
	expect(folds).toEqual([
		[`release:${finished.repositoryId}:main:${finished.version}:`, true],
		['execution:done', false],
		['execution-details:done', false],
		['execution:unknown', true],
		['execution-details:unknown', false],
	]);
	expect(page.document.querySelector('details[data-fold="execution:unknown"] form[data-action="recover"]')).not
		.toBeNull();
	await page.happyDOM.close();
});

test('a failed release that ran offers retry and the current workflow, and one that never ran offers retry', async () => {
	const { finished } = await finishedRelease('pending');
	const recoveries = async (run: Execution) => {
		const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Executions.astro'));
		const container = await experimental_AstroContainer.create();
		const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
			props: { data: { section: 'executions', executions: { readable: [run], unreadable: [] }, repositories: [] } },
			request: new Request(`${origin}/runs`),
		});
		const page = new Window();
		page.document.body.innerHTML = html;
		const forms = [...page.document.querySelectorAll('form[data-action="recover"]')].map(form => [
			form.getAttribute('action'),
			form.querySelector('input[name="recovery"]')?.getAttribute('value'),
			form.querySelector('button')?.textContent?.trim(),
		]);
		await page.happyDOM.close();
		return forms;
	};
	const ran: Execution = inState({ ...finished, attempts: 1 }, 'failed');
	expect(await recoveries(ran)).toEqual([
		[routes.executionsRecover.path, 'retry', recoveryActionLabels.retry],
		[routes.executionsRecover.path, 'redispatch', recoveryActionLabels.redispatch],
	]);
	const neverRan: Execution = inState({ ...finished, attempts: 0 }, 'failed');
	delete neverRan.approvedAt;
	expect(await recoveries(neverRan)).toEqual([[routes.executionsRecover.path, 'retry', recoveryActionLabels.retry]]);
	expect(await recoveries(inState(finished, 'uncertain'))).toEqual([
		[routes.executionsRecover.path, 'reconcile', 'Reconcile with GitHub'],
	]);
});

test('a stage whose workflow run failed after publishing is green and says the workflow run failed', async () => {
	const { finished } = await finishedRelease('pending');
	const published = finished.publications.map(publication => ({ ...publication, outcome: 'succeeded' as const }));
	const readable = [{ ...inState(finished, 'succeeded'), reason: runFailedNote, publications: published }];
	const [release] = releaseSummaries(readable);
	if (!release) throw new Error('No release');
	const view = pipeline(release, Date.now());
	expect([view?.status.label, view?.stages.map(stage => [stage.operation, stage.tone, stage.note])]).toEqual([
		`✓ ${finished.version}`,
		[['release', 'ok', 'succeeded, workflow run failed']],
	]);
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Executions.astro'));
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
		props: { data: { section: 'executions', executions: { readable, unreadable: [] }, repositories: [] } },
		request: new Request(`${origin}/runs`),
	});
	expect(html).toContain(runFailedNote);
	expect(html).not.toContain('This operation completed.');
});

test('a verified release badge shows a check and its version with the count in the tooltip', async () => {
	const { finished } = await finishedRelease('pending');
	const published = finished.publications.map(publication => ({ ...publication, outcome: 'succeeded' as const }));
	const releases = releaseSummaries([inState({ ...finished, publications: published }, 'succeeded')]);
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/ReleaseSummary.astro'));
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, { props: { releases } });
	const page = new Window();
	page.document.body.innerHTML = html;
	const badge = page.document.querySelector('.section-heading .badge');
	expect([badge?.textContent.trim(), badge?.getAttribute('data-tone'), badge?.getAttribute('title')]).toEqual([
		`✓ ${finished.version}`,
		'ok',
		'1 of 1 required publications verified',
	]);
	expect(page.document.body.textContent).not.toContain('required publications verified');
	await page.happyDOM.close();
	const [release] = releases;
	if (!release) throw new Error('No release');
	expect(releaseStatus({ ...release, version: undefined }).label).toBe('✓');
	expect(releaseStatus({ ...release, publications: [] }).detail).toBe(
		'No required publications are configured for this stream. Workflow success alone does not establish release completeness.',
	);
});

test('a stage with one execution per package stays unfinished until every package succeeds', async () => {
	const { finished } = await finishedRelease('pending');
	const run = (id: string, at: number, { state = finished.state, ...changes }: ExecutionChanges): Execution => ({
		...inAnyState(finished, state),
		id: executionIdOf(id),
		createdAt: at,
		updatedAt: at,
		operation: operationOf('publish'),
		publications: [],
		runAttempt: 1,
		...changes,
	});
	const [release] = releaseSummaries([
		run('core-failed', 1, { package: { id: 'pkg:npm/core', manager: 'npm' }, state: 'failed' }),
		run('core-running', 2, { package: { id: 'pkg:npm/core', manager: 'npm' }, state: 'running' }),
		run('cli-done', 3, { package: { id: 'pkg:npm/cli', manager: 'npm' }, state: 'succeeded' }),
	]);
	if (!release) throw new Error('No release');
	const stage = pipeline(release, Date.now())?.stages.find(entry => entry.operation === 'publish');
	expect([stage?.execution?.id, stage?.tone, stage?.note]).toEqual([
		'core-running',
		'active',
		'running, 1 of 2 packages succeeded, attempt 2',
	]);
	expect(stage?.executions.map(entry => [entry.execution.id, entry.earlier, entry.open])).toEqual([
		[executionIdOf('core-running'), false, true],
		[executionIdOf('core-failed'), true, false],
		[executionIdOf('cli-done'), false, false],
	]);
	expect(pipeline(release, Date.now())?.status).toEqual({ tone: 'active', label: 'In progress' });
});

test('stages follow the configured order and leave out the ones a release skipped', async () => {
	const { finished } = await finishedRelease('pending');
	const stream = finished.configuration.streams[finished.stream];
	if (!stream) throw new Error('No stream');
	const binding = { file: 'lint.yml', inputs: {}, required: true };
	const configuration = {
		...finished.configuration,
		streams: {
			...finished.configuration.streams,
			[finished.stream]: {
				...stream,
				release: { ...stream.release, workflow: { ...binding, file: 'release.yml', needs: ['lint'] } },
				workflows: {
					lint: binding,
					'observe-release': { ...binding, file: 'observed.yml', needs: ['release'] },
					crates: { ...binding, file: 'crates.yml', needs: ['observe-release'] },
				},
			},
		},
	};
	const run = (id: string, at: number, { state = finished.state, ...changes }: ExecutionChanges): Execution => ({
		...inAnyState(finished, state),
		configuration,
		id: executionIdOf(id),
		createdAt: at,
		updatedAt: at,
		publications: [],
		...changes,
	});
	const stagesOf = (runs: Execution[]) => {
		const [release] = releaseSummaries(runs);
		if (!release) throw new Error('No release');
		return pipeline(release, Date.now())?.stages.map(
			stage => [stage.operation, stage.note, stage.executions.map(e => e.open)],
		);
	};
	expect(stagesOf([run('lint', 1, { operation: operationOf('lint'), state: 'succeeded' })])).toEqual([
		['lint', 'succeeded', [false]],
		['release', 'not run', []],
		['observe-release', 'not run', []],
		['crates', 'not run', []],
	]);
	expect(stagesOf([run('observed', 1, { operation: operationOf('observe-release'), state: 'cancelled' })])).toEqual([
		['observe-release', 'cancelled', [true]],
		['crates', 'not run', []],
	]);
});

test('a release stays publishing until the observed workflow that owns its packages finishes', async () => {
	const { finished } = await finishedRelease('pending');
	const stream = finished.configuration.streams[finished.stream];
	const workflow = stream?.release.workflow;
	if (!stream || !workflow) throw new Error('No release workflow');
	const [npm] = finished.publications;
	if (!npm) throw new Error('No publication');
	const owned = {
		publish: {
			file: 'packages.yml',
			inputs: {},
			required: true,
			mode: 'observe' as const,
			ref: 'refs/tags/v*',
			needs: ['release'],
			publications: ['pkg:npm/widget'],
		},
	};
	const configured = (workflows: typeof stream.workflows) => ({
		...finished.configuration,
		streams: {
			...finished.configuration.streams,
			[finished.stream]: {
				...stream,
				release: { ...stream.release, workflow: { ...workflow, publications: [] } },
				workflows,
			},
		},
	});
	const configuration = configured(owned);
	const succeededRelease: Execution = inState({
		...finished,
		configuration,

		publications: [],
		createdAt: 1,
	}, 'succeeded');
	const observed = (state: Execution['state'], outcome: 'succeeded' | 'failed' | 'cancelled'): Execution =>
		inAnyState({
			...succeededRelease,
			id: executionIdOf('observed'),
			operation: operationOf('publish'),
			trigger: parseExecutionTrigger('observed:1'),
			publications: [{ ...npm, outcome }],
			createdAt: 2,
		}, state);
	const shown = (runs: Execution[]) => {
		const [release] = releaseSummaries(runs);
		if (!release) throw new Error('No release');
		return [releaseStatus(release), release.unfinished, pipeline(release, Date.now())?.open];
	};
	const none = '0 of 1 required publications verified';
	expect(shown([succeededRelease])).toEqual([{ tone: 'active', label: 'Publishing', detail: none }, true, true]);
	expect(shown([succeededRelease, observed('succeeded', 'succeeded')])).toEqual([
		{ tone: 'ok', label: `✓ ${finished.version}`, detail: '1 of 1 required publications verified' },
		false,
		false,
	]);
	expect(shown([succeededRelease, observed('failed', 'failed')])[0]).toEqual({
		tone: 'warn',
		label: 'Needs attention',
		detail: none,
	});
	expect(shown([succeededRelease, observed('cancelled', 'cancelled')])[0]).toEqual({
		tone: 'warn',
		label: 'Needs attention',
		detail: none,
	});
	const alone = { ...succeededRelease, configuration: configured({}) };
	expect(shown([alone])[0]).toEqual({ tone: 'ok', label: 'succeeded', detail: none });
});

test('two releases of one repository with different tags both stay in the publication table', async () => {
	const { finished } = await finishedRelease('pending');
	const [npm] = finished.publications;
	if (!npm) throw new Error('No publication');
	const { identity: _identity, ...bare } = npm;
	const notes = (version: string) => ({
		...bare,
		identity: { type: 'github', namespace: 'octo', name: 'widget', version },
		id: 'pkg:github/octo/widget',
		manager: 'github-release' as const,
		name: 'octo/widget',
		version,
		required: false,
		outcome: 'succeeded' as const,
	});
	const [release] = releaseSummaries([{ ...finished, publications: [notes('cli-v1.1.0'), notes('sdk-v1.1.0')] }]);
	if (!release) throw new Error('No release');
	expect(pipeline(release, Date.now())?.publications.filter(p => !p.required).map(p => p.version)).toEqual([
		'cli-v1.1.0',
		'sdk-v1.1.0',
	]);
});

test('a later execution replaces a failed execution only for the same release target', async () => {
	const { finished } = await finishedRelease('pending');
	const run = (id: string, at: number, { state = 'failed', ...changes }: ExecutionChanges): Execution => ({
		...inAnyState(finished, state),
		id: executionIdOf(id),
		createdAt: at,
		updatedAt: at,
		...changes,
	});
	const set = (group: string) => ({ preparationId: executionIdOf('set'), group, mustPublish: [] });
	const plan = (id: string) => ({
		_tag: 'ReleaseSet' as const,
		lockfiles: [],
		sourceSha: 'a'.repeat(40),
		groups: [{ id, packages: [`pkg:npm/${id}`], version: '1.0.0' }],
		operations: [],
		publicationOrder: [],
		edits: [],
		diagnostics: [],
		requiresPreparation: true,
	});
	const prepare = (id: string, at: number, group: string, state: Execution['state']) =>
		run(id, at, {
			operation: 'prepare',
			version: undefined,
			preparation: { _tag: 'Delegated', plan: plan(group) },
			publications: [],
			state,
		});
	const readable = [
		run('a-failed', 1, { releaseSet: set('a') }),
		run('b-done', 2, { releaseSet: set('b'), state: 'succeeded' }),
		prepare('x-failed', 3, 'x', 'failed'),
		prepare('y-done', 4, 'y', 'succeeded'),
		prepare('z-failed', 5, 'z', 'failed'),
		prepare('z-done', 6, 'z', 'succeeded'),
	];
	expect(readable.filter(entry => needingUser(readable).has(entry.id)).map(entry => entry.id)).toEqual<string[]>([
		'a-failed',
		'x-failed',
	]);
});

test('an execution that publishes once its checks pass is not waiting for the user', async () => {
	const { finished } = await finishedRelease('pending');
	const waiting = { ...inState(finished, 'awaiting-approval'), id: executionIdOf('waiting') };
	const started = { ...waiting, id: executionIdOf('started'), approvedBy: 'start' as const };
	const streams = finished.configuration.streams;
	const stream = streams[finished.stream];
	if (!stream) throw new Error('No stream');
	const pushed = {
		...waiting,
		id: executionIdOf('pushed'),
		configuration: {
			...finished.configuration,
			streams: {
				...streams,
				[finished.stream]: { ...stream, release: { ...stream.release, publishWhen: 'version-commit-pushed' as const } },
			},
		},
	};
	const runs = [waiting, started, pushed];
	expect(runs.map(entry => [entry.id, needingUser(runs).has(entry.id), executionStateLabel(entry)])).toEqual([
		['waiting', true, 'waiting for you to publish'],
		['started', false, 'waiting for checks'],
		['pushed', false, 'waiting for checks'],
	]);
	const [release] = releaseSummaries([started]);
	if (!release) throw new Error('No release');
	expect(releaseStatus(release)).toEqual({
		tone: 'active',
		label: 'waiting for checks',
		detail: `${checksPolicy}\n0 of 1 required publications verified`,
	});
	const [checking] = releaseSummaries([{ ...started, reason: 'publish running' }]);
	if (!checking) throw new Error('No release');
	expect(releaseStatus(checking).label).toBe('publish running');
	const [hashed] = releaseSummaries([{ ...started, reason: `commit check error: ${'f'.repeat(40)}` }]);
	expect(hashed && releaseStatus(hashed).label).toBe(`commit check error: ${'f'.repeat(12)}`);
	expect(executionCard({ ...started, reason: 'publish running' }, Date.now()).wait).toEqual({
		fact: 'publish running',
		detail: `${checksPolicy}.`,
	});
	expect(executionCard(started, Date.now()).automatic).toBe(true);
});

test('a newer active execution decides the release badge over earlier verified publications', async () => {
	const { finished } = await finishedRelease('pending');
	const published = finished.publications.map(publication => ({ ...publication, outcome: 'succeeded' as const }));
	const done = { ...inState(finished, 'succeeded'), id: executionIdOf('done'), publications: published, createdAt: 1 };
	const rerun = { ...inState(finished, 'running'), id: executionIdOf('newer'), publications: [], createdAt: 2 };
	const [release] = releaseSummaries([done, rerun]);
	if (!release) throw new Error('No release');
	expect([release.latest.id, release.verified, releaseStatus(release).label]).toEqual(['newer', 1, 'In progress']);
});

test('the release progress gives each summary one state, and the badge reads it', async () => {
	const { finished } = await finishedRelease('pending');
	const [release] = releaseSummaries([inState(finished, 'succeeded')]);
	if (!release) throw new Error('No release');
	const summaries: ReleaseSummary[] = [
		{ ...release, latest: { ...inState(finished, 'awaiting-approval'), approvedBy: 'start' } },
		{ ...release, latest: inState(finished, 'awaiting-approval') },
		{ ...release, latest: inState(finished, 'failed'), attention: true },
		{ ...release, latest: inState(finished, 'running') },
		{ ...release, latest: inState(finished, 'pending') },
		{ ...release, publications: [{ id: 'pkg:npm/widget', outcome: 'succeeded' }], verified: 1 },
		{ ...release, publications: [{ id: 'pkg:npm/widget', outcome: 'waiting' }], verified: 0, publishing: true },
		{ ...release, latest: { ...inState(finished, 'succeeded'), operation: prepareOperation }, publications: [] },
		{ ...release, latest: inState(finished, 'cancelled'), publications: [] },
	];
	expect(summaries.map(summary => [releaseProgress(summary), releaseStatus(summary).label])).toEqual([
		[{ kind: 'publishing-automatically' }, 'waiting for checks'],
		[{ kind: 'awaiting-approval' }, 'Waiting for you to publish'],
		[{ kind: 'attention' }, 'Needs attention'],
		[{ kind: 'in-progress' }, 'In progress'],
		[{ kind: 'waiting-to-start' }, 'Waiting to start'],
		[{ kind: 'verified' }, `✓ ${release.version}`],
		[{ kind: 'publishing' }, 'Publishing'],
		[{ kind: 'prepared' }, 'Prepared'],
		[{ kind: 'execution', state: 'cancelled' }, 'cancelled'],
	]);
});

test('the execution card note follows the wait, the approval, the failure and the state', async () => {
	const { finished } = await finishedRelease('pending');
	const now = Date.now();
	const note = (execution: Execution) => executionCard(execution, now).note;
	expect([
		note({ ...inState(finished, 'awaiting-approval'), approvedBy: 'start', reason: 'publish running' }),
		note(inState(finished, 'awaiting-approval')),
		note({ ...inState(finished, 'failed'), reason: 'workflow failed' }),
		note({ ...inState(finished, 'succeeded'), reason: 'ignored' }),
		note({ ...inState(finished, 'succeeded'), reason: runFailedNote }),
		note(inState(finished, 'verifying')),
		note(inState(finished, 'running')),
	]).toEqual([
		'publish running',
		'Waiting for you to publish it.',
		'workflow failed',
		'This execution completed.',
		runFailedNote,
		'The workflow finished. Beepboop is waiting for the registries to show every publication.',
		'Follow the workflow and publication results below.',
	]);
});

test('completed ordinary CI stays in history without inheriting stream publications', async () => {
	const { finished, repository } = await finishedRelease('pending');
	const now = Date.now();
	const { version: _version, release: _release, workflow, ...standalone } = inState(finished, 'succeeded');
	if (!workflow) throw new Error('Expected workflow binding');
	const required = 'pkg:npm/widget';
	const ci: Execution = {
		...standalone,
		id: executionIdOf('ci'),
		operation: operationOf('ci'),
		workflow: { ...workflow, mode: 'observe', publications: [] },
		trigger: { kind: 'observed', runId: 123 },
		publications: [],
		updatedAt: now,
	};
	expect(executionCard(ci, now).missing).toEqual([]);
	expect(executionCard(inState(ci, 'failed'), now).missing).toEqual([]);
	expect(
		executionCard({
			...ci,
			operation: operationOf('publish'),
			workflow: { ...workflow, publications: [required] },
		}, now).missing,
	).toEqual([required]);
	const receipt = defined(finished.publications[0]);
	expect(
		executionCard({
			...inState(ci, 'failed'),
			operation: operationOf('publish'),
			workflow: { ...workflow, publications: ['npm:widget'] },
			publications: [{ ...receipt, outcome: 'failed', required: true }],
		}, now).missing,
	).toEqual(['npm:widget']);
	expect(
		executionCard({
			...ci,
			operation: operationOf('publish'),
			workflow: { ...workflow, publications: ['npm:widget', required, `${required}@1.0.0`, `${required}@2.0.0`] },
		}, now).missing,
	).toEqual(['npm:widget', `${required}@1.0.0`, `${required}@2.0.0`]);

	const record = defined(await Effect.runPromise(new Store(world.db).repositories.get(repository.id)));
	const readable = Array.from({ length: 12 }, (_, order) => ({
		...ci,
		id: executionIdOf(`ci-${order}`),
		trigger: parseExecutionTrigger(`observed:${124 + order}`),
		createdAt: now + order,
	}));
	const earlierFailure = { ...inState(ci, 'failed'), id: executionIdOf('old-ci'), createdAt: now + 50 };
	const currentFailure = {
		...inState(ci, 'failed'),
		id: executionIdOf('checks-failed'),
		operation: operationOf('checks'),
		trigger: parseExecutionTrigger('observed:150'),
		runCreatedAt: now - 25,
		createdAt: now + 13,
	};
	const olderSuccessObservedLater = {
		...ci,
		id: executionIdOf('older-checks'),
		operation: currentFailure.operation,
		trigger: parseExecutionTrigger('observed:149'),
		runCreatedAt: now - 50,
		createdAt: now + 15,
	};
	const active = {
		...inState(ci, 'running'),
		id: executionIdOf('active-ci'),
		trigger: parseExecutionTrigger('observed:136'),
		createdAt: now + 14,
	};
	const data = {
		readable: [active, currentFailure, olderSuccessObservedLater, ...readable, earlierFailure, finished],
		unreadable: [],
	};
	const completed = [{ repositoryId: ci.repositoryId, stream: ci.stream, version: '2.0.0', completedAt: now + 100 }];
	expect(needingUser(data.readable, completed).has(currentFailure.id)).toBe(false);
	const view = overview({
		section: 'overview',
		completed: [],
		repositories: { readable: [record], unreadable: [] },
		executions: data,
	}, now);
	expect(view.releases.map(release => release.latest.id)).toEqual([finished.id]);

	const { publications: _explicitPublications, refs: _refs, ...inferredWorkflow } = workflow;
	const failedTagRelease: Execution = {
		...inState(ci, 'failed'),
		id: executionIdOf('failed-tag-release'),
		operation: operationOf('observe-release'),
		version: '1.2.0',
		refNamespace: 'tags',
		workflow: inferredWorkflow,
	};
	expect(
		overview({
			section: 'overview',
			completed: [],
			repositories: { readable: [record], unreadable: [] },
			executions: { readable: [failedTagRelease], unreadable: [] },
		}, now).releases.map(release => release.latest.id),
	).toEqual([failedTagRelease.id]);

	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Executions.astro'));
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
		props: {
			data: { section: 'executions', executions: data, completed, repositories: [], now },
		},
		request: new Request(`${origin}/executions`),
	});
	const page = new Window();
	page.document.body.innerHTML = html;
	const history = defined(page.document.querySelector('details.execution-history'));
	expect(history.hasAttribute('open')).toBe(false);
	expect(history.querySelectorAll('.execution-card')).toHaveLength(14);
	expect(history.querySelector('#ci-0')?.textContent).toContain('ci execution');
	expect(history.querySelector('#ci-0')?.textContent).not.toContain('Still to publish');
	expect(history.querySelector('#old-ci')).not.toBeNull();
	expect(history.querySelector('#older-checks')).not.toBeNull();
	for (const id of [active.id, currentFailure.id, finished.id]) {
		expect(page.document.getElementById(id)?.closest('details.execution-history')).toBeNull();
	}
	await page.happyDOM.close();
});

test('the execution card wait names a merged version PR as its origin', async () => {
	const { finished } = await finishedRelease('pending');
	const card = executionCard({ ...inState(finished, 'awaiting-approval'), approvedBy: mergeApprover }, Date.now());
	expect(card.wait?.detail).toStartWith('You merged the version PR.');
});

test('executions created in the same millisecond have one order whatever the input order', async () => {
	const { finished } = await finishedRelease('pending');
	const failed = { ...inState(finished, 'failed'), id: executionIdOf('a-failed'), createdAt: 5 };
	const retried = { ...inState(finished, 'running'), id: executionIdOf('b-running'), createdAt: 5 };
	for (const input of [[failed, retried], [retried, failed]]) {
		const [release] = releaseSummaries(input);
		expect([release?.latest.id, release?.executions.map(execution => execution.id), [...needingUser(input)]]).toEqual([
			executionIdOf('b-running'),
			['a-failed', 'b-running'],
			[],
		]);
	}
});

test('a registry outage during verification is retried once the registry answers again', async () => {
	const { api } = await finishedRelease('pending');
	world.network.serve('registry.npmjs.org', () => new Response('unavailable', { status: 503 }));
	await world.wait(61_000);
	expect((await only(api, 'release')).state).toBe('uncertain');

	world.network.serve('registry.npmjs.org', request => world.npm.handle(request));
	world.npm.publish('widget', '1.1.0');
	await world.wait(61_000);
	const settled = await only(api, 'release');
	expect(settled.state).toBe('succeeded');
	expect(world.github.dispatches).toHaveLength(1);
});

test('an execution whose workflow run finished and whose publication cannot be rechecked is blocked and needs attention', async () => {
	const { finished } = await finishedRelease('skipped');
	expect(finished.state).toBe('blocked');
	expect(finished.publications.map(publication => publication.outcome)).toEqual(['skipped']);
	expect(executionCard(finished, Date.now()).missing).toEqual(['pkg:npm/widget']);
	const releaseSet = {
		preparationId: executionIdOf('preparation'),
		group: 'main',
		mustPublish: [],
		workflowId: 'set',
		operationCount: 2,
	};
	expect(releaseSetSummaries([inState({ ...finished, releaseSet }, 'blocked')]).map(summary => summary.state)).toEqual([
		'attention',
	]);
});

test('a cancelled execution with a cancelled publication settles as cancelled', async () => {
	const { finished, stored } = await finishedRelease('cancelled');
	expect(finished.state).toBe('cancelled');
	expect(finished.publications.map(publication => publication.outcome)).toEqual(['cancelled']);
	expect(decodeExecutionV1(stored).state).toBe('cancelled');
});

test('a cancelled publication already on the registry when the workflow run ends settles as succeeded', async () => {
	const { finished } = await finishedRelease('cancelled', true);
	expect([finished.state, finished.publications.map(publication => publication.outcome)]).toEqual([
		'succeeded',
		['succeeded'],
	]);
});

test('the package watcher settles a cancelled publication once its version appears', async () => {
	const { api } = await finishedRelease('cancelled');
	const watch = () => world.run(Automation.use(service => service.scheduled));
	world.npm.publish('widget', '1.0.0');
	await watch();
	await world.wait(61_000);
	const waiting = await only(api, 'release');
	expect([waiting.state, waiting.publications.map(publication => publication.outcome)]).toEqual([
		'cancelled',
		['cancelled'],
	]);
	world.npm.publish('widget', '1.1.0');
	await watch();
	const settled = await only(api, 'release');
	expect([settled.state, settled.publications.map(publication => publication.outcome)]).toEqual([
		'succeeded',
		['succeeded'],
	]);
});

test('a definite registry failure replaces a cancelled publication', async () => {
	const { api, repository } = await finishedRelease('cancelled');
	world.network.serve('registry.npmjs.org', () => Response.json({ name: 'widget', version: '1.1.0' }));
	await world.coordinator(repository).packagePublished('npm', 'widget', '1.1.0');
	const settled = await only(api, 'release');
	expect([settled.state, settled.publications.map(publication => publication.outcome)]).toEqual([
		'failed',
		['failed'],
	]);
});

test('an operator cancellation stays cancelled when the registry later shows the version', async () => {
	const { api, repository, releaseExecution } = await finishedRelease('cancelled');
	const cancelled = await world.coordinator(repository).cancel(releaseExecution.id, {
		kind: 'admin',
		subject: String(ownerId),
	});
	expect(cancelled.cancelledBy).toEqual({ kind: 'admin', subject: String(ownerId) });
	world.npm.publish('widget', '1.1.0');
	await world.coordinator(repository).packagePublished('npm', 'widget', '1.1.0');
	const stopped = await only(api, 'release');
	expect([stopped.state, stopped.publications.map(publication => publication.outcome)]).toEqual([
		'cancelled',
		['cancelled'],
	]);
});

test('a stored blocked release decodes as verifying only when a recheck can settle it', async () => {
	const { stored } = await finishedRelease('pending');
	expect(decodeExecutionV1({ ...stored, state: 'blocked' }).state).toBe('verifying');
	const workflow = {
		...decodeSync(mutableRecord(Schema.String, Schema.Unknown), stored['workflow']),
		publications: ['pkg:npm/other'],
	};
	expect(decodeExecutionV1({ ...stored, state: 'blocked', workflow }).state).toBe('blocked');
});

test('the state filter matches the state a stored blocked execution decodes to and keeps the limit correct', async () => {
	const { stored, finished } = await finishedRelease('pending');
	const workflow = {
		...decodeSync(mutableRecord(Schema.String, Schema.Unknown), stored['workflow']),
		publications: ['pkg:npm/other'],
	};
	const { approvedAt: _approvedAt, ...unapproved } = stored;
	const legacy = [
		{ id: finished.id, document: { ...stored, state: 'blocked' }, updatedAt: 3_000 },
		{
			id: 'legacy-approval',
			document: { ...unapproved, id: 'legacy-approval', operation: 'release', attempts: 0, state: 'blocked' },
			updatedAt: 2_000,
		},
		{
			id: 'legacy-blocked',
			document: { ...stored, id: 'legacy-blocked', state: 'blocked', workflow },
			updatedAt: 1_000,
		},
	];
	for (const row of legacy) {
		await world.db.prepare(
			'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?) '
				+ 'ON CONFLICT(id) DO UPDATE SET state_version=NULL, state=excluded.state, document=excluded.document, updated_at=excluded.updated_at',
		).bind(row.id, finished.repositoryId, 'blocked', JSON.stringify(row.document), row.updatedAt).run();
	}
	const store = new Store(world.db);
	const found = async (states: Execution['state'][], limit?: number) =>
		(await Effect.runPromise(store.filteredExecutions({ states, ...(limit === undefined ? {} : { limit }) })))
			.map((execution): string[] => [execution.id, execution.state]);
	expect(await found(['verifying'])).toEqual([[finished.id, 'verifying']]);
	expect(await found(['awaiting-approval'])).toEqual([['legacy-approval', 'awaiting-approval']]);
	expect(await found(['blocked'])).toEqual([['legacy-blocked', 'blocked']]);
	expect(await found(['blocked'], 1)).toEqual([['legacy-blocked', 'blocked']]);
	expect(await found(['verifying', 'awaiting-approval'], 1)).toEqual([[finished.id, 'verifying']]);
});

test('a release whose workflow branch was deleted fails with the missing ref named', async () => {
	const repository = widget(world.github);
	world.npm.publish('widget', '1.0.0');
	const configuration = editableConfiguration();
	configuration.streams.main.release.workflow.ref = 'release-line';
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(configuration) }, 'Release from a branch');
	passChecks(repository, world.github.head(repository));
	const api = bearer(world, await world.cliSession());
	await api('/api/repositories/discover', { repository: 'octo/widget' });

	await prepareRelease(api, { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	await world.wait(20_000);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('No version PR');
	const merged = world.github.merge(repository, pull.number);
	passChecks(repository, merged.sha);
	repository.refs.set('heads/release-line', merged.sha);
	await world.push(repository);
	await world.wait(1_000);
	const { releaseExecution, approved } = await approveRelease(api, merged.sha);
	expect(text(approved.body, 'state')).toBe('ready');

	repository.refs.delete('heads/release-line');
	await world.wait(16_000);
	expect(world.github.dispatches).toEqual([]);
	expect((await only(api, 'release')).reason).toBe(
		'Beepboop could not continue: Workflow ref release-line no longer exists',
	);
});

test('a merge-approved release whose merge cannot be confirmed waits for approval and logs why', async () => {
	const repository = widget(world.github);
	world.npm.publish('widget', '1.0.0');
	const configuration = editableConfiguration();
	configuration.streams.main = {
		...configuration.streams.main,
		versionScope: 'per-package',
		release: { ...configuration.streams.main.release, publishWhen: 'version-pr-merged' },
	};
	const head = world.github.push(
		repository,
		{ '.github/beepboop.json': JSON.stringify(configuration) },
		'Version each package on its own',
	);
	passChecks(repository, head.sha);
	const api = bearer(world, await world.cliSession());
	await api('/api/repositories/discover', { repository: 'octo/widget' });
	await prepareRelease(api, { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	await world.wait(20_000);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('No version PR');
	const merged = world.github.merge(repository, pull.number);
	passChecks(repository, merged.sha);

	world.network.serve(
		'api.github.com',
		request =>
			new URL(request.url).pathname.includes('/compare/')
				? Response.json({ message: 'Resource not accessible by integration' }, { status: 403 })
				: world.github.handle(request),
	);
	const logged = loggedErrors();
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(1_000);
	expect(logged.events()).toEqual([expect.objectContaining({
		event: 'preparation-merge.failed',
		repository: 'octo/widget',
		repositoryId: repository.id,
		pull: `https://github.com/octo/widget/pull/${pull.number}`,
		error:
			`GitHub HTTP 403 on GET /repos/octo/widget/compare/${merged.sha}...${merged.sha}: Resource not accessible by integration`,
	})]);
	const releaseExecution = await only(api, 'release');
	expect(releaseExecution.state).toBe('awaiting-approval');
	expect(releaseExecution.approvedBy).toBeUndefined();
});

test('the signer binding signs the version tag without a signed ref policy', async () => {
	const key = signingKey('Release Bot (CI) <release@example.com>');
	try {
		const signer = fakeSigner(key);
		const { plan, tags } = await packedRelease(world, undefined, { key, signer });
		const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
		expect(releaseExecution.state).toBe('succeeded');
		expect(releaseExecution.publications.find(entry => entry.id === 'refs:release')?.outcome).toBe('succeeded');
		expect(plan.changes[0]?.signed).toBe(true);
		expect(plan.publicKey).toBe(key.publicKey);
		expect(signer.calls).toEqual([{
			data: expect.stringMatching(
				/^object [0-9a-f]{40}\ntype commit\ntag v1\.1\.0\ntagger Release Bot \(CI\) <release@example\.com> \d+ \+0000\n\nRelease 1\.1\.0\n$/,
			),
			caller: 'beepboop:octo/widget',
		}]);
		expect(tags['v1.1.0']).toBe(plan.changes[0]?.object?.trimEnd());
		expect(tags['v1.1.0']).toContain('-----BEGIN PGP SIGNATURE-----');
	} finally {
		key.dispose();
	}
}, 30_000);

async function settled(done: () => boolean): Promise<void> {
	for (let attempt = 0; attempt < 100 && !done(); attempt++) {
		await world.wait(100);
		await Bun.sleep(10);
	}
}

test('a successful release creates the signed tags of its published packages', async () => {
	const key = signingKey('Release Bot (CI) <release@example.com>');
	try {
		const signer = fakeSigner(key);
		const { repository, plan } = await packedRelease(world, undefined, { key, signer }, false, undefined, false, true);
		await settled(() => repository.refs.has('tags/widget-v1.1.0'));
		const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
		expect(releaseExecution.state).toBe('succeeded');
		expect(plan.changes.map(change => change.name)).toEqual(['v1.1.0']);
		const ref = repository.refs.get('tags/widget-v1.1.0');
		const tag = ref === undefined ? undefined : repository.tagObjects.get(ref);
		expect([tag?.name, tag?.commit, tag?.verified]).toEqual(['widget-v1.1.0', releaseExecution.sourceSha, true]);
		expect(signer.calls.map(call => /^tag (.+)$/m.exec(call.data)?.[1])).toEqual(['v1.1.0', 'widget-v1.1.0']);
	} finally {
		key.dispose();
	}
}, 30_000);

test('a release tags the packages it started with after discovery drops them', async () => {
	const key = signingKey('Release Bot (CI) <release@example.com>');
	try {
		const api = bearer(world, await world.cliSession());
		const { repository } = await packedRelease(
			world,
			async () => {
				const source = world.github.repository('octo/widget');
				world.github.push(source, { 'package.json': npmManifest('widget', '1.1.0', { private: true }) }, 'Hide widget');
				expect((await api('/api/repositories/discover', { repository: 'octo/widget' })).status).toBe(200);
			},
			{ key, signer: fakeSigner(key) },
			false,
			undefined,
			false,
			true,
		);
		await settled(() => repository.refs.has('tags/widget-v1.1.0'));
		const releaseExecution = await only(api, 'release');
		const ref = repository.refs.get('tags/widget-v1.1.0');
		expect([releaseExecution.state, ref === undefined ? undefined : repository.tagObjects.get(ref)?.commit]).toEqual([
			'succeeded',
			releaseExecution.sourceSha,
		]);
	} finally {
		key.dispose();
	}
}, 30_000);

test('a package tag a release cannot create is logged and leaves the release succeeded', async () => {
	const key = signingKey('Release Bot (CI) <release@example.com>');
	try {
		const logged = loggedErrors();
		world.github.verifiesTags = false;
		const { repository } = await packedRelease(
			world,
			undefined,
			{ key, signer: fakeSigner(key) },
			false,
			undefined,
			false,
			true,
		);
		await settled(() => [...repository.tagObjects.values()].some(tag => tag.name === 'widget-v1.1.0'));
		await world.wait(10_000);
		const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
		expect([releaseExecution.state, repository.refs.has('tags/widget-v1.1.0')]).toEqual(['succeeded', false]);
		expect(logged.events()).toContainEqual(expect.objectContaining({
			event: 'package-tags.failed',
			executionId: releaseExecution.id,
			tag: 'widget-v1.1.0',
			error: 'GitHub did not verify the signature of widget-v1.1.0 (unsigned)',
		}));
	} finally {
		key.dispose();
	}
}, 30_000);

test('a later publication of the released version creates the package tags the release could not', async () => {
	const key = signingKey('Release Bot (CI) <release@example.com>');
	try {
		world.github.verifiesTags = false;
		const { repository } = await packedRelease(
			world,
			undefined,
			{ key, signer: fakeSigner(key) },
			false,
			undefined,
			false,
			true,
		);
		await settled(() => [...repository.tagObjects.values()].some(tag => tag.name === 'widget-v1.1.0'));
		const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
		expect([releaseExecution.state, repository.refs.has('tags/widget-v1.1.0')]).toEqual(['succeeded', false]);
		world.github.verifiesTags = true;
		await world.coordinator(repository).enqueue(inState({
			...releaseExecution,
			id: executionIdOf('observed-publication'),
			operation: operationOf('npm-backfill'),
			trigger: parseExecutionTrigger('observed:1'),
		}, 'succeeded'));
		await settled(() => repository.refs.has('tags/widget-v1.1.0'));
		const ref = repository.refs.get('tags/widget-v1.1.0');
		expect(ref === undefined ? undefined : repository.tagObjects.get(ref)?.commit).toBe(releaseExecution.sourceSha);
	} finally {
		key.dispose();
	}
}, 30_000);

test('a release without packageTags creates no package tag', async () => {
	const key = signingKey('Release Bot (CI) <release@example.com>');
	try {
		const signer = fakeSigner(key);
		const { repository } = await packedRelease(world, undefined, { key, signer });
		await world.wait(2_000);
		expect([...repository.refs.keys()].filter(ref => ref.startsWith('tags/widget-'))).toEqual([]);
		expect(signer.calls.length).toBe(1);
	} finally {
		key.dispose();
	}
}, 30_000);

test('a companion module tag is pushed on the release commit beside the version tag', async () => {
	const { plan, tags } = await packedRelease(world, undefined, undefined, false, 'github.com/octo/widget/go');
	const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
	expect(releaseExecution.state).toBe('succeeded');
	expect(plan.changes.map(change => change.name)).toEqual(['v1.1.0', 'go/v1.1.0']);
	expect(new Set(plan.changes.map(change => change.commit)).size).toBe(1);
	expect(Object.keys(tags)).toEqual(['v1.1.0', 'go/v1.1.0']);
	expect(tags['go/v1.1.0']).toContain('tag go/v1.1.0');
}, 30_000);

async function removeCompanionModule(): Promise<void> {
	const target = world.github.repository('octo/widget');
	const configuration = decodeSync(
		looseStruct({ streams: looseStruct({ main: looseStruct({}) }) }),
		JSON.parse(world.github.file(target, '.github/beepboop.json') ?? '{}'),
	);
	delete configuration.streams.main.companionModules;
	world.github.push(
		target,
		{ '.github/beepboop.json': jsonFile(configuration, '\t'), 'go/go.mod': null },
		'Remove the Go module',
	);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: 'octo/widget' })).status).toBe(200);
	const stored = await Effect.runPromise(new Store(world.db).repositories.get(target.id));
	expect(stored?.inventory.packages.map(pkg => pkg.manager)).toEqual(['npm']);
}

test(
	'a companion module removed by a later discovery is still tagged by the release that started with it',
	async () => {
		const { plan, tags } = await packedRelease(
			world,
			removeCompanionModule,
			undefined,
			false,
			'github.com/octo/widget/go',
		);
		expect(plan.changes.map(change => change.name)).toEqual(['v1.1.0', 'go/v1.1.0']);
		expect(Object.keys(tags)).toEqual(['v1.1.0', 'go/v1.1.0']);
	},
	30_000,
);

test('a published release settles its failed operation only once the companion tag is on the commit too', async () => {
	const states: unknown[] = [];
	const scenario = async (releaseExecutionId: string) => {
		const target = world.github.repository('octo/widget');
		const api = bearer(world, await world.cliSession());
		const snapshot = async () => {
			const releaseExecution = await only(api, 'release');
			states.push([
				releaseExecution.state,
				decodeSync(mutableArray(looseStruct({ id: Schema.String })), releaseExecution.publications).map(entry =>
					entry.id
				)
					.sort(),
			]);
		};
		const run = target.runs.filter(entry => entry.path === '.github/workflows/publish.yml').at(-1);
		if (!run) throw new Error('No release run');
		world.npm.publish('widget', '1.1.0');
		await runAction(world, 'report', runIdentity(target, run, 'publish.yml'), {
			EXECUTION_ID: releaseExecutionId,
			PUBLICATIONS: JSON.stringify([
				{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.1.0', outcome: 'succeeded' },
			]),
		});
		run.status = 'completed';
		run.conclusion = 'failure';
		await world.workflowRun(target, run, 'failure', 'workflow_dispatch');
		await world.wait(16_000);
		await snapshot();
		const draft = target.releases.find(release => release.draft);
		if (!draft) throw new Error('No draft release');
		draft.draft = false;
		const source = (await only(api, 'release')).sourceSha;
		world.github.recordTag(target, 'v1.1.0', 'a'.repeat(40), source, true);
		await world.releasePublished(target, 'v1.1.0');
		await world.wait(16_000);
		await snapshot();
		world.github.recordTag(target, 'go/v1.1.0', 'b'.repeat(40), source, true);
		await world.releasePublished(target, 'v1.1.0');
		await world.wait(16_000);
		await snapshot();
		throw new Error('scenario complete');
	};
	await expect(packedRelease(world, scenario, undefined, true, 'github.com/octo/widget/go')).rejects.toThrow(
		'scenario complete',
	);
	expect(states).toEqual([
		['failed', ['pkg:npm/widget']],
		['failed', ['pkg:github/octo/widget', 'pkg:npm/widget']],
		['succeeded', ['pkg:github/octo/widget', 'pkg:npm/widget', 'refs:release']],
	]);
}, 30_000);

test('a retry after the branch moved refuses a release whose module tag is missing or on another commit', async () => {
	const seen: unknown[] = [];
	let refusal = '';
	const scenario = async (releaseExecutionId: string) => {
		const target = world.github.repository('octo/widget');
		const api = bearer(world, await world.cliSession());
		const run = target.runs.filter(entry => entry.path === '.github/workflows/publish.yml').at(-1);
		if (!run) throw new Error('No release run');
		run.status = 'completed';
		run.conclusion = 'failure';
		await world.workflowRun(target, run, 'failure', 'workflow_dispatch');
		await world.wait(16_000);
		const failed = await only(api, 'release');
		seen.push([failed.state, failed.moduleTags]);
		target.refs.set('tags/v1.1.0', failed.sourceSha);
		const file = '.github/workflows/publish.yml';
		const workflow = world.github.file(target, file) ?? '';
		const moved = world.github.push(target, { [file]: `${workflow}# changed\n` }, 'Change the release workflow');
		refusal = `main is at ${moved.sha.slice(0, 12)} but this execution builds ${
			failed.sourceSha.slice(0, 12)
		}; prepare the release again`;
		const retry = async () => {
			const reply = await api('/api/executions/recover', { id: releaseExecutionId, recovery: 'retry' });
			seen.push([reply.status, reply.status === 200 ? run.attempt : text(reply.body, 'error')]);
		};
		await retry();
		target.refs.set('tags/go/v1.1.0', moved.sha);
		await retry();
		target.refs.set('tags/go/v1.1.0', failed.sourceSha);
		await retry();
		await world.wait(16_000);
		seen.push([(await only(api, 'release')).runAttempt, run.attempt]);
		throw new Error('scenario complete');
	};
	await expect(packedRelease(world, scenario, undefined, false, 'github.com/octo/widget/go')).rejects.toThrow(
		'scenario complete',
	);
	expect(seen).toEqual([
		['failed', [{ id: 'pkg:golang/github.com/octo/widget/go', prefix: 'go/v' }]],
		[422, refusal],
		[422, refusal],
		[200, 2],
		[2, 2],
	]);
}, 30_000);

test('a release stored without its companion modules reads them from discovery', async () => {
	const { plan } = await packedRelease(
		world,
		async releaseExecutionId => {
			const target = world.github.repository('octo/widget');
			const storage = world.coordinators.instance(String(target.id)).storage;
			const key = `execution:${releaseExecutionId}`;
			const stored = decodeSync(looseStruct({ moduleTags: Schema.Unknown }), await storage.get(key));
			expect(stored.moduleTags).toEqual([{ id: 'pkg:golang/github.com/octo/widget/go', prefix: 'go/v' }]);
			delete stored.moduleTags;
			await storage.put(key, stored);
		},
		undefined,
		false,
		'github.com/octo/widget/go',
	);
	expect(plan.changes.map(change => change.name)).toEqual(['v1.1.0', 'go/v1.1.0']);
}, 30_000);

test('signed version tags fall back to the runner key without a signer binding', async () => {
	const key = signingKey('Beepboop <bot@example.com>');
	try {
		const { plan, tags } = await packedRelease(world, undefined, { key });
		const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
		expect(releaseExecution.state).toBe('succeeded');
		expect(plan.publicKey).toBeUndefined();
		expect(plan.changes[0]?.object).toBeUndefined();
		expect(tags['v1.1.0']).toContain('tagger Beepboop <bot@example.com>');
		expect(tags['v1.1.0']).toContain('-----BEGIN PGP SIGNATURE-----');
	} finally {
		key.dispose();
	}
}, 30_000);

test('the refs runtime refuses a signature from another key', async () => {
	const key = signingKey('Release Bot <release@example.com>');
	const other = signingKey('Mallory <mallory@example.com>');
	try {
		const signer = fakeSigner(key, { signWith: other });
		await expect(packedRelease(world, undefined, { key, signer })).rejects.toThrow('Git verify-tag failed');
	} finally {
		key.dispose();
		other.dispose();
	}
}, 30_000);

test('ref planning refuses a signing key without a name and email', async () => {
	const key = signingKey('Release Bot <release@example.com>');
	try {
		const signer = fakeSigner(key, { userId: 'release-bot' });
		await expect(packedRelease(world, undefined, { key, signer })).rejects.toThrow(
			'The signing key needs a user ID with a name and email',
		);
		expect(signer.calls).toEqual([]);
	} finally {
		key.dispose();
	}
}, 30_000);

test('packed prepare and refs runtimes publish the planned tag', async () => {
	const { repository, releaseExecutionId, plan, tags } = await packedRelease(world);
	expect(plan.publicKey).toBeUndefined();
	expect(tags['v1.1.0']).not.toContain('-----BEGIN PGP SIGNATURE-----');
	const api = bearer(world, await world.cliSession());
	const releaseExecution = await only(api, 'release');
	expect(releaseExecution.id).toBe(releaseExecutionId);
	expect(releaseExecution.state).toBe('succeeded');
	expect(releaseExecution.publications.some(entry => entry.id === 'refs:release' && entry.outcome === 'succeeded'))
		.toBe(
			true,
		);
	expect(world.github.file(repository, 'package.json', releaseExecution.sourceSha)).toContain('"version": "1.1.0"');
	const journal = await world.coordinator(repository).exportJournal();
	expect(
		journal.filter(entry => entry.key.startsWith('execution:')).map(entry => decodeExecutionV1(entry.value).operation)
			.sort(),
	).toEqual(['prepare', 'release']);
	expect(world.github.unhandled).toEqual([]);
	expect(world.network.unrouted).toEqual([]);
}, 30_000);

test('publish-release replaces the draft notes with one copy free of bot attribution', async () => {
	const { repository } = await packedRelease(
		world,
		async () => {
			const target = world.github.repository('octo/widget');
			target.pulls.push({
				number: target.pulls.length + 1,
				head: { ref: 'docs', sha: world.github.head(target) },
				base: target.defaultBranch,
				state: 'closed',
				merged: true,
				title: 'Document the widget',
				body: '',
				labels: [],
				assignees: [],
				reviewers: [],
				author: 'octo',
			});
			const draft = target.releases.find(release => release.draft);
			if (!draft) throw new Error('Expected the dispatch to create a draft release');
			draft.body = "## What's Changed\n* Stale by @claude[bot] in https://github.com/octo/widget/pull/1\n";
		},
		undefined,
		true,
	);
	const preparation = repository.pulls[0];
	expect({ assignees: preparation?.assignees, reviewers: preparation?.reviewers }).toEqual({
		assignees: ['octo'],
		reviewers: ['octo'],
	});
	expect(repository.releases.map(release => ({ tag: release.tag, draft: release.draft }))).toEqual([
		{ tag: 'v1.1.0', draft: false },
	]);
	expect(repository.releases[0]?.body).toBe([
		"## What's Changed",
		`* ${preparation?.title} in https://github.com/octo/widget/pull/1`,
		'* Document the widget by @octo in https://github.com/octo/widget/pull/2',
		'',
		'## New Contributors',
		'* @octo made their first contribution in https://github.com/octo/widget/pull/2',
		'',
		'**Full Changelog**: https://github.com/octo/widget/commits/v1.1.0',
	].join('\n'));
	const releaseExecution = await only(bearer(world, await world.cliSession()), 'release');
	expect(releaseExecution.state).toBe('succeeded');
	expect(releaseExecution.publications.find(entry => entry.manager === 'github-release')).toMatchObject({
		id: 'pkg:github/octo/widget',
		version: 'v1.1.0',
		outcome: 'succeeded',
	});
	expect(world.github.unhandled).toEqual([]);
}, 30_000);

test('publish-release drops the contributor section when only bots contributed', async () => {
	const { repository } = await packedRelease(world, undefined, undefined, true);
	expect(repository.releases[0]?.body).toBe([
		"## What's Changed",
		`* ${repository.pulls[0]?.title} in https://github.com/octo/widget/pull/1`,
		'',
		'**Full Changelog**: https://github.com/octo/widget/commits/v1.1.0',
	].join('\n'));
	expect(repository.releases[0]?.body).not.toContain('[bot]');
}, 30_000);

test('publish-release creates a missing release with the same cleaned notes', async () => {
	const { repository } = await packedRelease(
		world,
		async releaseExecutionId => {
			const target = world.github.repository('octo/widget');
			target.releases = [];
			const storage = world.coordinators.instance(String(target.id)).storage;
			const key = `execution:${releaseExecutionId}`;
			const stored = decodeSync(looseStruct({ draftRelease: Schema.Unknown }), await storage.get(key));
			delete stored.draftRelease;
			await storage.put(key, stored);
		},
		undefined,
		true,
	);
	expect(repository.releases.map(release => ({ draft: release.draft, body: release.body }))).toEqual([{
		draft: false,
		body: [
			"## What's Changed",
			`* ${repository.pulls[0]?.title} in https://github.com/octo/widget/pull/1`,
			'',
			'**Full Changelog**: https://github.com/octo/widget/commits/v1.1.0',
		].join('\n'),
	}]);
}, 30_000);

test('completion evidence survives execution pagination and later auxiliary work cannot move its timestamp', async () => {
	const { finished, repository } = await finishedRelease('pending');
	const store = new Store(world.db), coordinator = world.coordinator(repository);
	const required = ['pkg:npm/widget', 'pkg:npm/other'];
	const configuration = {
		...finished.configuration,
		streams: {
			...finished.configuration.streams,
			main: { ...defined(finished.configuration.streams[defaultStreamName]), mustPublish: required },
		},
	};
	const successful = (id: string, name: string): Execution => ({
		...inState(finished, 'succeeded'),
		id: executionIdOf(id),
		configuration,
		publications: [{
			id: `pkg:npm/${name}`,
			manager: 'npm',
			name,
			version: '1.1.0',
			outcome: 'succeeded' as const,
			required: true,
		}],
	});
	const candidate = { ...inState(finished, 'failed'), version: '0.0.0', updatedAt: 0 };
	await coordinator.enqueue(successful('part-one', 'widget'));
	expect(await Effect.runPromise(store.completionEvidence([candidate]))).toEqual([]);
	await coordinator.enqueue(successful('part-two', 'other'));
	const [completion] = await Effect.runPromise(store.completionEvidence([candidate]));
	if (!completion) throw new Error('No completion record');
	const failure = {
		...inState(finished, 'failed'),
		id: executionIdOf('attention'),
		version: '1.0.0',
		createdAt: completion.completedAt - 1,
		updatedAt: completion.completedAt - 1,
	};
	world.db.reset();
	expect(await Effect.runPromise(store.completionEvidence([finished]))).toEqual([]);
	expect(world.db.queries).toHaveLength(0);
	expect(await Effect.runPromise(store.completionEvidence([failure]))).toEqual([completion]);
	for (const candidate of [
		{ ...failure, repositoryId: failure.repositoryId + 1 },
		{ ...failure, stream: streamName('other-stream') },
		{ ...failure, updatedAt: completion.completedAt + 1 },
	]) {
		expect(await Effect.runPromise(store.completionEvidence([candidate]))).toEqual([]);
	}
	await world.db.prepare('DELETE FROM executions').run();
	const insert = world.db.prepare(
		'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?)',
	);
	await world.db.batch(Array.from({ length: 240 }, (_, i) => {
		const run = { ...finished, id: `page-${i}`, state: 'succeeded', createdAt: completion.completedAt - i - 10 };
		return insert.bind(run.id, run.repositoryId, run.state, JSON.stringify(run), run.updatedAt);
	}));
	await insert.bind(failure.id, failure.repositoryId, failure.state, JSON.stringify(failure), failure.updatedAt).run();
	await Effect.runPromise(new ProjectionBackfill(world.db).drain());
	const load = (name?: string) =>
		world.run(loaders.executions({ env: world.env, actor: 'admin', query: name ? { repository: name } : {} }));
	for (const data of [await load(), await load(repository.name)]) {
		expect(data.executions.readable).toHaveLength(200);
		expect(data.executions.readable.some(run => run.id === 'part-one' || run.id === 'part-two')).toBe(false);
		expect(needingUser(data.executions.readable, data.completed).has(failure.id)).toBe(false);
	}
	await world.wait(1000);
	await coordinator.enqueue({ ...successful('auxiliary', 'widget'), operation: operationOf('extra') });
	await coordinator.reindex(repository.id);
	expect(await Effect.runPromise(store.completionEvidence([candidate]))).toEqual([completion]);
	const laterFailure = { ...failure, updatedAt: completion.completedAt + 1 };
	expect(
		needingUser(
			[laterFailure, ...(await load()).executions.readable],
			await Effect.runPromise(store.completionEvidence([candidate])),
		).has(failure.id),
	).toBe(true);
});

test('many legacy blocked execution IDs are normalized once without hiding an older verifying execution', async () => {
	const { stored, finished } = await finishedRelease('pending');
	await world.db.prepare('DELETE FROM executions').run();
	const insert = world.db.prepare(
		'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?)',
	);
	const stuckWorkflow = {
		...decodeSync(mutableRecord(Schema.String, Schema.Unknown), stored['workflow']),
		publications: ['pkg:npm/missing'],
	};
	await world.db.batch(
		Array.from(
			{ length: 1200 },
			(_, i) =>
				insert.bind(
					`stuck-${i}`,
					finished.repositoryId,
					'blocked',
					JSON.stringify({
						...stored,
						id: `stuck-${i}`,
						state: 'blocked',
						workflow: stuckWorkflow,
						createdAt: 100 + i,
					}),
					100 + i,
				),
		),
	);
	await insert.bind(
		'old-verifying',
		finished.repositoryId,
		'blocked',
		JSON.stringify({ ...stored, id: 'old-verifying', state: 'blocked', createdAt: 1 }),
		1,
	).run();
	await Effect.runPromise(new ProjectionBackfill(world.db).drain());
	const store = new Store(world.db);
	world.db.reset();
	expect((await Effect.runPromise(store.executions()))[0]?.id).toBe<string | undefined>('old-verifying');
	expect(world.db.queries.length).toBeLessThan(30);
	world.db.reset();
	const runs = await Effect.runPromise(store.executions());
	expect(runs).toHaveLength(200);
	expect(runs[0]?.state).toBe('verifying');
	const reads = world.db.queries.filter(query => query.sql.includes('FROM executions'));
	expect(reads).toHaveLength(3);
	expect(reads.reduce((total, query) => total + world.db.sqlite.prepare(query.sql).all(...query.values).length, 0))
		.toBe(200);
	expect(world.db.queries.some(query => query.sql.startsWith('UPDATE executions'))).toBe(false);
	const pending = defined(reads.find(query => query.sql.includes('state_version IS NULL')));
	expect(JSON.stringify(world.db.sqlite.prepare(`EXPLAIN QUERY PLAN ${pending.sql}`).all(...pending.values))).toContain(
		'executions_state_pending',
	);
});

test('the parent publishes a companion tag and the module stream reuses it only at the same commit', async () => {
	const { repository, releaseExecutionId } = await packedRelease(
		world,
		undefined,
		undefined,
		false,
		'github.com/octo/widget/go',
		true,
	);
	const coordinator = world.coordinator(repository), store = new Store(world.db);
	const parent = await coordinator.execution(releaseExecutionId);
	if (!parent) throw new Error('Missing parent');
	expect(parent.state).toBe('succeeded');
	const original = repository.refs.get('tags/go/v1.1.0');
	expect(original).toBeDefined();
	const record = await Effect.runPromise(store.repositories.get(repository.id));
	if (!record) throw new Error('Missing repository');
	const ready = await world.run(requireReady(record));
	const identity: RunIdentity = {
		repositoryId: repository.id,
		repository: repository.name,
		ownerId: Number(world.env.OWNER_ID),
		actorId: Number(world.env.OWNER_ID),
		runId: defined(parent.runId),
		runAttempt: defined(parent.runAttempt),
		sha: parent.sourceSha,
		workflowSha: defined(parent.workflowSha),
		workflowRef: `${repository.name}/.github/workflows/publish.yml@refs/heads/main`,
		ref: 'refs/heads/main',
		event: 'workflow_dispatch',
		reusableWorkflowSha: null,
		deploymentEnvironment: null,
	};
	const create = async (sourceSha: string) => {
		const execution = await world.run(
			createExecution(ready, {
				stream: streamName('sdk'),
				operation: 'release',
				trigger: parseExecutionTrigger(`sdk:${sourceSha}`),
				sourceSha,
				version: '1.1.0',
			}),
		);
		await coordinator.enqueue(inState({
			...execution,

			runId: identity.runId,
			runAttempt: identity.runAttempt,
			workflowSha: identity.workflowSha,
		}, 'running'));
		return execution;
	};
	const same = await create(parent.sourceSha);
	await expect(coordinator.refs(same.id, identity, false, [], { id: 1, digest: `sha256:${'d'.repeat(64)}` })).rejects
		.toThrow('Unexpected distribution artifact');
	const plan = await coordinator.refs(same.id, identity);
	expect(plan.changes).toHaveLength(1);
	expect(plan.changes[0]).toMatchObject({ name: 'go/v1.1.0', expected: original, commit: parent.sourceSha });
	await coordinator.refs(same.id, identity, true);
	const newer = world.github.push(repository, { 'go/new.go': 'package sdk\n' }, 'Advance module');
	const next = await create(newer.sha);
	await expect(coordinator.refs(next.id, identity)).rejects.toThrow('Version tag go/v1.1.0 already targets');
	expect(repository.refs.get('tags/go/v1.1.0')).toBe(original);
	expect((await coordinator.execution(next.id))?.refPlan).toBeUndefined();
}, 30000);

test('repository filters render only their own readable and unreadable executions even outside the global page', async () => {
	const { finished, repository } = await finishedRelease('pending');
	const store = new Store(world.db);
	const original = await Effect.runPromise(store.repositories.get(repository.id));
	if (!original) throw new Error('Missing repository');
	for (const [id, name] of [[99, 'octo/gadget'], [100, 'octo/broken']] as const) {
		await Effect.runPromise(store.repositories.saveDiscovery({ ...original, id, name }));
	}
	await world.db.prepare('DELETE FROM executions').run();
	const insert = world.db.prepare(
		'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?)',
	);
	await world.db.batch(Array.from({ length: 210 }, (_, i) => {
		const run = { ...finished, id: `widget-${i}`, state: 'running', createdAt: 1000 + i };
		return insert.bind(run.id, repository.id, run.state, JSON.stringify(run), run.updatedAt);
	}));
	const gadget = {
		...finished,
		id: 'gadget-only',
		repositoryId: 99,
		repository: 'octo/gadget',
		state: 'failed',
		createdAt: 1,
	};
	await insert.bind(gadget.id, 99, gadget.state, JSON.stringify(gadget), 1).run();
	await insert.bind('broken-only', 100, 'failed', '{bad', 1).run();
	await Effect.runPromise(new ProjectionBackfill(world.db).drain());
	const load = (name?: string) =>
		world.run(loaders.executions({ env: world.env, actor: 'admin', query: name ? { repository: name } : {} }));
	const all = await load();
	expect(all.executions.readable).toHaveLength(200);
	expect(all.repositories).toEqual(['octo/broken', 'octo/gadget', 'octo/widget']);
	const component =
		decodeSync(componentModule, await import(join(import.meta.dir, '../../src/components/Executions.astro'))).default;
	const container = await experimental_AstroContainer.create();
	for (const [name, ids, broken] of [['octo/widget', 210, 0], ['octo/gadget', 1, 0], ['octo/broken', 0, 1]] as const) {
		const data = await load(name);
		expect(data.executions.readable).toHaveLength(Math.min(ids, 200));
		expect(data.executions.unreadable).toHaveLength(broken);
		expect(data.executions.readable.every(run => run.repository === name)).toBe(true);
		const html = await container.renderToString(component, {
			props: { data },
			request: new Request(`${origin}/runs?repository=${name}`),
		});
		const page = new Window();
		page.document.body.innerHTML = html;
		expect(
			[...page.document.querySelectorAll('.execution-card .eyebrow')].every(element =>
				element.textContent.includes(name) || (name === 'octo/broken' && element.textContent === 'Repository 100')
			),
		).toBe(true);
		expect(page.document.querySelector('[data-executions-latest]')?.getAttribute('data-executions-repository')).toBe(
			name,
		);
		expect(page.document.querySelectorAll('.execution-card pre')).toHaveLength(broken);
		await page.happyDOM.close();
	}
});

test('legacy normalization bounds UTF-8 batch parameters and preserves concurrent document updates', async () => {
	const { finished } = await finishedRelease('pending');
	await world.db.prepare('DELETE FROM executions').run();
	const insert = world.db.prepare(
		'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?)',
	);
	for (const [id, length] of [['small-a', 300_000], ['small-b', 300_000], ['large', 700_000]] as const) {
		await insert.bind(id, finished.repositoryId, 'failed', JSON.stringify({ padding: 'λ'.repeat(length) }), 1).run();
	}
	const execute = world.db.execute.bind(world.db);
	let replaced = false;
	spyOn(world.db, 'execute').mockImplementation((query, values) => {
		if (query.startsWith('UPDATE executions')) {
			for (const value of values) {
				if (typeof value === 'string') expect(new TextEncoder().encode(value).byteLength).toBeLessThan(2_000_000);
			}
			if (!replaced) {
				replaced = true;
				execute("UPDATE executions SET state='cancelled',document='{}' WHERE id='small-a'", []);
			}
		}
		return execute(query, values);
	});
	await Effect.runPromise(new ProjectionBackfill(world.db).drain());
	const rows = await Effect.runPromise(new Store(world.db).readExecutions());
	expect(rows).toHaveLength(3);
	expect(rows.every(row => row.kind === 'unreadable')).toBe(true);
	expect(await world.db.prepare("SELECT state,state_version,document FROM executions WHERE id='small-a'").first())
		.toEqual({ state: 'cancelled', state_version: 1, document: '{}' });
	expect(await world.db.prepare('SELECT COUNT(*) AS pending FROM executions WHERE state_version IS NULL').first())
		.toEqual({ pending: 0 });
});
