import { expect, test } from 'bun:test';
import { join } from 'node:path';
import {
	handWrittenReleaseWorkflowBeginningPromote,
	handWrittenReleaseWorkflowBeginningRelease,
} from '@root/test/support/begin-operation-workflows.ts';
import type { Repository } from '@root/test/support/github.ts';
import { bearer, field } from '@root/test/support/http.ts';
import { applyChoices, deleteSetupDocument } from '@root/test/support/setup.ts';
import type { World } from '@root/test/support/world.ts';
import { adminSubject, eachWorld, origin } from '@root/test/support/world.ts';
import { experimental_AstroContainer } from 'astro/container';
import { Schema } from 'effect';
import { Automation } from '@/automation/service.ts';
import { setupAutoMerge } from '@/automation/setup-proposal-pull-requests.ts';
import { deprecatedBeginOperationRenameBranch, initialSetupBranch, updateBranch } from '@/domain/setup-branches.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeSync, looseStruct, mutableStruct } from '@/kernel/schema/structs.ts';
import { loaders } from '@/server/loaders.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const configurationPath = '.github/beepboop.json';
const releaseWorkflowPath = '.github/workflows/release.yml';
const mirrorWorkflowPath = '.github/workflows/mirror.yml';
const mirrorWorkflowBeginningPromote =
	'name: Mirror\non: workflow_dispatch\njobs:\n  mirror:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: kjanat/beepboop/actions/begin@v1 # v1.15.1\n        with: { stream: main, operation: promote }\n      - run: echo mirror\n';
const mirrorWorkflowBeginningRelease = mirrorWorkflowBeginningPromote.replace(
	'operation: promote',
	'operation: release',
);

async function managed(): Promise<{ repository: Repository; canonical: string }> {
	const repository = world.github.create('octo/tool', {
		'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
	});
	repository.allowAutoMerge = true;
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, {
		streams: [{
			name: defaultStreamName,
			packages: ['pkg:cargo/tool'],
			mustPublish: ['pkg:cargo/tool'],
			versionScope: 'one-for-stream',
			release: {
				file: 'release.yml',
				job: 'publish',
				existingTriggers: 'keep-and-report',
				commands: 'beepboop publish',
				publicationSteps: {},
			},
		}],
		actionsRevision: 'v1',
	});
	world.github.merge(repository, 1);
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	return { repository, canonical: world.github.file(repository, configurationPath) ?? '' };
}
const mainStream = looseStruct({ main: looseStruct({ release: Schema.optional(Schema.Unknown) }) });
function configuration(repository: Repository): Record<string, unknown> {
	return decodeSync(looseStruct({}), JSON.parse(world.github.file(repository, configurationPath) ?? '{}'));
}
function withPromoteStreamKey(current: Record<string, unknown>): unknown {
	const streams = decodeSync(mainStream, current.streams);
	const { release, ...main } = streams.main;
	return { ...current, streams: { ...streams, main: { ...main, promote: release } } };
}
function push(repository: Repository, files: Record<string, string | null>): void {
	world.github.push(repository, files, 'Hand-written release setup');
}
const json = (value: unknown) => `${JSON.stringify(value, null, '\t')}\n`;
async function handConfiguredLikeSvg(
	files: Record<string, string> = {},
): Promise<{ repository: Repository; canonical: string }> {
	const configured = await managed();
	await deleteSetupDocument(world, configured.repository.id);
	push(configured.repository, {
		[configurationPath]: json(withPromoteStreamKey(configuration(configured.repository))),
		[releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote,
		...files,
	});
	return configured;
}
const tick = () => world.run(Automation.use(service => service.scheduled));
const setupPulls = (repository: Repository) => repository.pulls.filter(pull => pull.head.ref === updateBranch);
const branchFile = (repository: Repository, path: string) => world.github.file(repository, path, updateBranch);

function withoutWorkflowAccess(): void {
	world.network.serve('api.github.com', async request => {
		const response = await world.github.handle(request);
		if (!new URL(request.url).pathname.endsWith('/installation') || !response.ok) return response;
		const permissions = ['actions', 'checks', 'contents', 'issues', 'metadata', 'pull_requests', 'statuses'];
		return Response.json({
			...decodeSync(looseStruct({}), await response.json()),
			permissions: Object.fromEntries(permissions.map(permission => [permission, 'write'])),
		});
	});
}

test('a hand-configured repository with the promote key and a begin step beginning promote gets one format PR that auto-merges', async () => {
	const { repository, canonical } = await handConfiguredLikeSvg();
	await tick();
	const pulls = setupPulls(repository);
	expect(pulls.map(pull => [pull.state, pull.autoMerge, pull.comments])).toEqual([
		['open', 'SQUASH', [setupAutoMerge.enabled('squash')]],
	]);
	expect(branchFile(repository, configurationPath)).toBe(canonical);
	expect(branchFile(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningRelease);
	const [pull] = pulls;
	if (!pull) throw new Error('Missing format PR');
	expect(pull.body).toContain(
		'release.yml: the setup PR renames the operation of actions/begin from promote to release.',
	);
	const head = pull.head.sha;
	await tick();
	expect(setupPulls(repository).map(pull => [pull.state, pull.head.sha])).toEqual([['open', head]]);
});

test('a repository whose configuration is current gets a format PR for a begin step beginning promote alone', async () => {
	const { repository, canonical } = await managed();
	await deleteSetupDocument(world, repository.id);
	push(repository, { [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote });
	await tick();
	expect(setupPulls(repository).map(pull => [pull.state, pull.autoMerge])).toEqual([['open', 'SQUASH']]);
	expect(branchFile(repository, configurationPath)).toBe(canonical);
	expect(branchFile(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningRelease);
});

test('a repository that already begins release gets no setup PR', async () => {
	const { repository } = await managed();
	await deleteSetupDocument(world, repository.id);
	push(repository, { [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningRelease });
	await tick();
	expect(setupPulls(repository)).toEqual([]);
});

test('a begin step of a configured workflow named promote keeps its operation', async () => {
	const { repository } = await managed();
	await deleteSetupDocument(world, repository.id);
	const current = configuration(repository);
	const streams = decodeSync(looseStruct({ main: looseStruct({}) }), current.streams);
	push(repository, {
		[configurationPath]: json({
			...current,
			streams: { ...streams, main: { ...streams.main, workflows: { promote: { file: 'mirror.yml' } } } },
		}),
		[mirrorWorkflowPath]: mirrorWorkflowBeginningPromote,
	});
	await tick();
	expect(setupPulls(repository)).toEqual([]);
	const failed = await world.db.prepare("SELECT action FROM audit WHERE action='repository.setup.failed'").all();
	expect(failed.results).toEqual([]);
	const api = bearer(world, await world.cliSession());
	const discovered = await api('/api/repositories/discover', { repository: repository.name });
	expect(decodeSync(workflowNames, discovered.body).configuration.streams.main.workflows).toHaveProperty('promote');
});
const workflowNames = looseStruct({
	configuration: looseStruct({ streams: looseStruct({ main: looseStruct({ workflows: looseStruct({}) }) }) }),
});

test('without workflow access the format PR edits only the configuration and names the workflow and the permission', async () => {
	const { repository, canonical } = await handConfiguredLikeSvg();
	withoutWorkflowAccess();
	await tick();
	const pulls = setupPulls(repository);
	expect(pulls.map(pull => [pull.state, pull.autoMerge])).toEqual([['open', 'SQUASH']]);
	expect(branchFile(repository, configurationPath)).toBe(canonical);
	expect(branchFile(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningPromote);
	expect(pulls[0]?.body).toContain(
		'The actions/begin steps of release.yml begin the operation promote. The setup PR renames it to release once the GitHub App installation has Workflows: write permission.',
	);
});

test('a closed format PR with a workflow edit stays closed until a workflow changes', async () => {
	const { repository } = await handConfiguredLikeSvg();
	await tick();
	const [pull] = setupPulls(repository);
	if (!pull) throw new Error('Missing format PR');
	pull.state = 'closed';
	repository.refs.delete(`heads/${updateBranch}`);
	await tick();
	expect(setupPulls(repository).map(entry => entry.state)).toEqual(['closed']);
	push(repository, { [mirrorWorkflowPath]: mirrorWorkflowBeginningPromote });
	await tick();
	expect(setupPulls(repository).map(entry => entry.state)).toEqual(['closed', 'open']);
	expect(branchFile(repository, mirrorWorkflowPath)).toBe(mirrorWorkflowBeginningRelease);
	expect(branchFile(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningRelease);
});

test('a repository with saved choices gets the begin operation migration in its format PR', async () => {
	const { repository, canonical } = await managed();
	push(repository, {
		[configurationPath]: json(withPromoteStreamKey(configuration(repository))),
		[mirrorWorkflowPath]: mirrorWorkflowBeginningPromote,
	});
	await tick();
	expect(setupPulls(repository).map(pull => [pull.state, pull.autoMerge, pull.comments])).toEqual([
		['open', 'SQUASH', [setupAutoMerge.enabled('squash')]],
	]);
	expect(branchFile(repository, configurationPath)).toBe(canonical);
	expect(branchFile(repository, mirrorWorkflowPath)).toBe(mirrorWorkflowBeginningRelease);
});

test('an open setup PR with saved choices takes a later begin step beginning promote and keeps auto-merge', async () => {
	const { repository } = await managed();
	push(repository, { [configurationPath]: json(withPromoteStreamKey(configuration(repository))) });
	await tick();
	expect(setupPulls(repository).map(pull => pull.autoMerge)).toEqual(['SQUASH']);
	push(repository, { [mirrorWorkflowPath]: mirrorWorkflowBeginningPromote });
	await tick();
	expect(setupPulls(repository).map(pull => [pull.state, pull.autoMerge, pull.comments])).toEqual([
		['open', 'SQUASH', [setupAutoMerge.enabled('squash')]],
	]);
	expect(branchFile(repository, mirrorWorkflowPath)).toBe(mirrorWorkflowBeginningRelease);
});

const compositeActionPath = '.github/actions/register/action.yml';
const compositeActionBeginningPromote =
	'name: Register\ndescription: Registers the release with Beepboop\nruns:\n  using: composite\n  steps:\n    # registers the approved release\n    - uses: kjanat/beepboop/actions/begin@v1\n      with:\n        execution-id: ${{ inputs.execution-id }}\n        operation: promote\n';
const compositeActionBeginningRelease = compositeActionBeginningPromote.replace(
	'operation: promote',
	'operation: release',
);

test('a composite action that begins promote is migrated in the format PR beside the workflows', async () => {
	const { repository } = await handConfiguredLikeSvg({ [compositeActionPath]: compositeActionBeginningPromote });
	await tick();
	expect(setupPulls(repository).map(pull => [pull.state, pull.autoMerge])).toEqual([['open', 'SQUASH']]);
	expect(branchFile(repository, compositeActionPath)).toBe(compositeActionBeginningRelease);
	expect(branchFile(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningRelease);
});

test('without workflow access a composite action that begins promote is still migrated', async () => {
	const { repository } = await managed();
	await deleteSetupDocument(world, repository.id);
	push(repository, {
		[compositeActionPath]: compositeActionBeginningPromote,
		[mirrorWorkflowPath]: mirrorWorkflowBeginningPromote,
	});
	withoutWorkflowAccess();
	await tick();
	const pulls = setupPulls(repository);
	expect(pulls.map(pull => [pull.state, pull.autoMerge])).toEqual([['open', 'SQUASH']]);
	expect(branchFile(repository, compositeActionPath)).toBe(compositeActionBeginningRelease);
	expect(branchFile(repository, mirrorWorkflowPath)).toBe(mirrorWorkflowBeginningPromote);
	expect(pulls[0]?.body).toContain('The actions/begin steps of mirror.yml begin the operation promote.');
});

function unconfigured(files: Record<string, string>): Repository {
	const repository = world.github.create('octo/plain', {
		'Cargo.toml': '[package]\nname = "plain"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
		...files,
	});
	repository.allowAutoMerge = true;
	return repository;
}
async function discoverRepository(repository: Repository) {
	const api = bearer(world, await world.cliSession());
	const discovered = await api('/api/repositories/discover', { repository: repository.name });
	expect(discovered.status).toBe(200);
	return discovered;
}
const renameBranchFile = (repository: Repository, path: string) =>
	world.github.file(repository, path, deprecatedBeginOperationRenameBranch);

test('a repository without the configuration file gets one PR of its own that renames the begin operation', async () => {
	const repository = unconfigured({
		[releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote,
		[compositeActionPath]: compositeActionBeginningPromote,
	});
	await discoverRepository(repository);
	await tick();
	expect(repository.pulls.map(pull => [pull.head.ref, pull.state, pull.autoMerge, pull.title])).toEqual([
		[
			deprecatedBeginOperationRenameBranch,
			'open',
			'SQUASH',
			'chore: rename the deprecated actions/begin operation promote to release',
		],
	]);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing rename PR');
	expect(pull.body).toContain('Beepboop renames the deprecated operation `promote` of `actions/begin` to `release`.');
	expect(pull.body).not.toContain('configure release automation');
	expect(pull.comments).toEqual([setupAutoMerge.enabled('squash')]);
	expect(renameBranchFile(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningRelease);
	expect(renameBranchFile(repository, compositeActionPath)).toBe(compositeActionBeginningRelease);
	expect(renameBranchFile(repository, configurationPath)).toBeUndefined();
	const head = pull.head.sha;
	await tick();
	expect(repository.pulls.map(entry => [entry.head.ref, entry.head.sha])).toEqual([
		[deprecatedBeginOperationRenameBranch, head],
	]);
	expect(repository.refs.has(`heads/${initialSetupBranch}`)).toBe(false);
});

test('a closed rename PR of a repository without the configuration file stays closed', async () => {
	const repository = unconfigured({ [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote });
	await discoverRepository(repository);
	await tick();
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing rename PR');
	pull.state = 'closed';
	repository.refs.delete(`heads/${deprecatedBeginOperationRenameBranch}`);
	await tick();
	expect(repository.pulls.map(entry => entry.state)).toEqual(['closed']);
});

test('a merged rename PR of a repository without the configuration file gets no further PR', async () => {
	const repository = unconfigured({ [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote });
	await discoverRepository(repository);
	await tick();
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing rename PR');
	world.github.merge(repository, pull.number, 'squash');
	await tick();
	expect(world.github.file(repository, releaseWorkflowPath)).toBe(handWrittenReleaseWorkflowBeginningRelease);
	expect(repository.pulls.map(entry => [entry.state, entry.merged])).toEqual([['closed', true]]);
});

test('a repository without the configuration file and with saved setup choices gets the rename PR', async () => {
	const { repository } = await managed();
	push(repository, { [configurationPath]: null, [mirrorWorkflowPath]: mirrorWorkflowBeginningPromote });
	await tick();
	expect(repository.pulls.filter(pull => pull.state === 'open').map(pull => pull.head.ref)).toEqual([
		deprecatedBeginOperationRenameBranch,
	]);
	expect(renameBranchFile(repository, mirrorWorkflowPath)).toBe(mirrorWorkflowBeginningRelease);
});

const findingsShape = Schema.Array(looseStruct({ code: Schema.String, message: Schema.String }));
type Component = Parameters<experimental_AstroContainer['renderToString']>[0];
const componentModule = mutableStruct({
	default: Schema.declare<Component>((value): value is Component => typeof value === 'function'),
});
const deprecatedBeginOperationWarning =
	'.github/workflows/release.yml: actions/begin begins the deprecated operation promote. Beepboop renames it to release once the GitHub App installation has Workflows: write permission.';
async function beginOperationFindings(repository: Repository): Promise<string[]> {
	const discovered = await discoverRepository(repository);
	return decodeSync(findingsShape, field(discovered.body, 'findings')).flatMap(entry =>
		entry.code === 'deprecated-begin-operation' ? [entry.message] : []
	);
}

test('a current configuration without workflow access warns about each workflow that begins promote until access is granted', async () => {
	const { repository } = await managed();
	await deleteSetupDocument(world, repository.id);
	push(repository, { [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote });
	withoutWorkflowAccess();
	const [warning] = await beginOperationFindings(repository);
	expect(warning).toStartWith(deprecatedBeginOperationWarning);
	await tick();
	expect(setupPulls(repository)).toEqual([]);
	const data = await world.run(loaders.repositories({ env: world.env, actor: adminSubject, query: {} }));
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Repositories.astro'));
	const html = await (await experimental_AstroContainer.create()).renderToString(
		decodeSync(componentModule, loaded).default,
		{ props: { data }, request: new Request(`${origin}/repositories`) },
	);
	expect(html).toContain(deprecatedBeginOperationWarning);
	world.network.serve('api.github.com', request => world.github.handle(request));
	expect(await beginOperationFindings(repository)).toEqual([]);
});

test('the begin operation warning goes once the workflow begins release', async () => {
	const { repository } = await managed();
	await deleteSetupDocument(world, repository.id);
	push(repository, { [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningPromote });
	withoutWorkflowAccess();
	expect(await beginOperationFindings(repository)).toHaveLength(1);
	push(repository, { [releaseWorkflowPath]: handWrittenReleaseWorkflowBeginningRelease });
	expect(await beginOperationFindings(repository)).toEqual([]);
});
