import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	actionOutputs,
	begin,
	commitAll,
	gitOutput,
	materialize,
	runAction,
	runIdentity,
	runRuntime,
} from '@root/test/support/actions.ts';
import type { Repository } from '@root/test/support/github.ts';
import { filesAt } from '@root/test/support/github.ts';
import { bearer, text } from '@root/test/support/http.ts';
import { one } from '@root/test/support/lists.ts';
import type { Exchange } from '@root/test/support/network.ts';
import { approveRelease, prepareRelease } from '@root/test/support/releases.ts';
import { jsonFile, passChecks, widget, widgetConfiguration } from '@root/test/support/repositories.ts';
import type { SigningKey } from '@root/test/support/signing.ts';
import type { World } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import type { ExecutionId } from '@/domain/execution-id.ts';
import type { TagSignerBinding } from '@/domain/refs.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableStruct,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';

export const prepareWorkflow = `name: Prepare
on:
  workflow_dispatch:
    inputs:
      beepboop_execution_id:
        required: true
        type: string
jobs:
  prepare:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`;

const contextFields = mutableStruct({ id: Schema.String, sourceSha: Schema.String });
const refPlan = mutableStruct({
	changes: mutableArray(mutableStruct({
		name: Schema.String,
		commit: Schema.String,
		annotated: Schema.Boolean,
		signed: Schema.Boolean,
		object: Schema.optional(Schema.String),
	})),
	publicKey: Schema.optional(Schema.String),
});
export type PackedRefPlan = Decoded<typeof refPlan>;

export interface PackedSigning {
	key: SigningKey;
	signer?: TagSignerBinding;
}

export interface PackedRelease {
	repository: Repository;
	releaseExecutionId: ExecutionId;
	plan: PackedRefPlan;
	tags: Record<string, string>;
	refsCompletion: Exchange[];
}

export async function packedRelease(
	world: World,
	beforeRefs?: (releaseExecutionId: ExecutionId) => Promise<void>,
	signing?: PackedSigning,
	githubRelease = false,
	companionModule?: string,
	moduleStream = false,
	packageTags = false,
): Promise<PackedRelease> {
	const repository = widget(world.github);
	world.npm.publish('widget', '1.0.0');
	const configuration = decodeSync(
		looseStruct({
			managers: Schema.optional(mutableArray(Schema.String)),
			streams: looseStruct({
				main: looseStruct({
					prepare: looseStruct({}),
					release: looseStruct({ workflow: looseStruct({ publications: mutableArray(Schema.String) }) }),
				}),
			}),
		}),
		JSON.parse(widgetConfiguration()),
	);
	configuration.streams.main.prepare = { workflow: { file: 'prepare.yml' } };
	if (githubRelease) configuration.streams.main.release.workflow.publications.push('github-release:octo/widget');
	configuration.streams.main.release.workflow.refs = {
		phase: 'version',
		prefix: 'v',
		aliases: [],
		signed: signing !== undefined && signing.signer === undefined,
	};
	if (signing?.signer) world.env.SIGNER = signing.signer;
	if (packageTags) configuration.streams.main.packageTags = ['pkg:npm/widget'];
	if (companionModule !== undefined) {
		configuration.streams.main.companionModules = [`pkg:golang/${companionModule}`];
		configuration.managers = [...configuration.managers ?? [], 'go'];
		if (moduleStream) {
			configuration.streams.sdk = {
				...configuration.streams.main,
				packages: [`pkg:golang/${companionModule}`],
				mustPublish: [`pkg:golang/${companionModule}`],
				companionModules: [],
				versionSource: { kind: 'tags', prefix: 'go/v' },
				release: {
					...configuration.streams.main.release,
					workflow: {
						...configuration.streams.main.release.workflow,
						publications: [],
						refs: { phase: 'version', prefix: 'go/v', aliases: [], signed: false },
					},
				},
			};
		}
	}
	const pushed = world.github.push(repository, {
		'.github/beepboop.json': jsonFile(configuration, '\t'),
		'.github/workflows/prepare.yml': prepareWorkflow,
		...(companionModule === undefined ? {} : { 'go/go.mod': `module ${companionModule}\n\ngo 1.26\n` }),
	}, 'Prepare in the workflow');
	const checkout = materialize(filesAt(repository, pushed.sha));
	const scratch = mkdtempSync(join(tmpdir(), 'beepboop-refs-'));
	const origin = join(scratch, 'origin.git');
	const gitconfig = join(scratch, 'gitconfig');
	try {
		world.github.relabel(repository, pushed.sha, checkout.sha);
		passChecks(repository, checkout.sha);
		const api = bearer(world, await world.cliSession());
		const discovered = await api('/api/repositories/discover', { repository: 'octo/widget' });
		if (discovered.status !== 200) throw new Error(`Discover failed ${discovered.status}`);
		const { prepared } = await prepareRelease(api, { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
		if (prepared.status !== 200) throw new Error(`Prepare failed ${prepared.status}`);
		await world.wait(20_000);
		const prepareRun = one(
			repository.runs.filter(run => run.path === '.github/workflows/prepare.yml'),
			'prepare run',
		);
		prepareRun.status = 'in_progress';
		const prepareIdentity = runIdentity(repository, prepareRun, 'prepare.yml');
		const begun = await begin(world, prepareIdentity, text(prepared.body, 'id'), 'main', 'prepare');
		const contextFile = join(scratch, 'context.json');
		writeFileSync(contextFile, begun.context ?? '{}');
		const releaseContext = JSON.stringify({ ...JSON.parse(begun.outputs.context ?? '{}'), contextFile });
		const source = decodeSync(contextFields, JSON.parse(releaseContext));
		if (source.sourceSha !== gitOutput(checkout.dir, ['rev-parse', 'HEAD'])) {
			throw new Error('Checkout drifted from the planned source');
		}
		const environment = join(scratch, 'env');
		const runner = join(scratch, 'runner');
		writeFileSync(environment, '');
		mkdirSync(runner);
		await runRuntime('prepare', {
			EXECUTION_CONTEXT: releaseContext,
			PREPARATION_MODE: 'apply',
			GITHUB_WORKSPACE: checkout.dir,
		});
		await runRuntime('prepare', {
			EXECUTION_CONTEXT: releaseContext,
			PREPARATION_MODE: 'submit',
			GITHUB_WORKSPACE: checkout.dir,
			GITHUB_ENV: environment,
			RUNNER_TEMP: runner,
		});
		const submitted = /^PREPARED_FILE=(.+)$/m.exec(readFileSync(environment, 'utf8'));
		const file = submitted?.[1];
		if (!file) throw new Error('Prepare submit wrote no PREPARED_FILE');
		await runAction(world, 'prepared', prepareIdentity, { PREPARED_FILE: file });
		prepareRun.status = 'completed';
		prepareRun.conclusion = 'success';
		await world.workflowRun(repository, prepareRun, 'success', 'workflow_dispatch');
		await world.wait(1_000);
		const pull = one(repository.pulls, 'version PR');
		const released = commitAll(checkout.dir, 'Release 1.1.0');
		const merged = world.github.merge(repository, pull.number);
		world.github.relabel(repository, merged.sha, released);
		passChecks(repository, released);
		if ((await world.push(repository)).status !== 202) throw new Error('Push was refused');
		await world.wait(1_000);
		const { releaseExecution, approved } = await approveRelease(api, released);
		const releaseExecutionId = releaseExecution.id;
		if (releaseExecution.sourceSha !== released) throw new Error('Release source is not the packed checkout');
		if (text(approved.body, 'state') !== 'ready') throw new Error('Release stayed blocked');
		await world.wait(16_000);
		const releaseWorkflowRun = one(
			repository.runs.filter(run => run.path === '.github/workflows/publish.yml'),
			'release run',
		);
		releaseWorkflowRun.status = 'in_progress';
		const releaseRunIdentity = runIdentity(repository, releaseWorkflowRun, 'publish.yml');
		await begin(world, releaseRunIdentity, releaseExecutionId, 'main', 'release');
		if (beforeRefs) await beforeRefs(releaseExecutionId);
		const planned = await runAction(world, 'refs-plan', releaseRunIdentity, { EXECUTION_ID: releaseExecutionId });
		const planBody = decodeSync(refPlan, JSON.parse(planned.outputs.result ?? ''));
		const local = signing && !signing.signer ? signing.key : undefined;
		writeFileSync(
			gitconfig,
			`[url "${origin}"]\n\tinsteadOf = https://github.com/${repository.name}.git\n${
				local ? `[user]\n\tsigningkey = ${local.fingerprint}\n` : ''
			}`,
		);
		gitOutput(scratch, ['init', '--bare', origin]);
		const refsTemp = join(scratch, 'refs-temp');
		mkdirSync(refsTemp);
		const output = join(scratch, 'refs-output');
		writeFileSync(output, '');
		await runRuntime('refs', {
			GITHUB_OUTPUT: output,
			REF_PLAN: planned.outputs.result ?? '',
			REF_TOKEN: 'destination-token',
			GITHUB_WORKSPACE: checkout.dir,
			GIT_CONFIG_GLOBAL: gitconfig,
			RUNNER_TEMP: refsTemp,
			...(local ? { GNUPGHOME: local.home } : {}),
		});
		const tags: Record<string, string> = {};
		for (const change of planBody.changes) {
			const oid = gitOutput(origin, ['rev-parse', `refs/tags/${change.name}`]);
			const commit = gitOutput(origin, ['rev-parse', `refs/tags/${change.name}^{commit}`]);
			if (commit !== change.commit) throw new Error(`Tag ${change.name} points at ${commit}`);
			if (!change.annotated) continue;
			tags[change.name] = gitOutput(origin, ['cat-file', '-p', oid]);
			const verified = signing?.key.verifies(origin, `refs/tags/${change.name}`) ?? false;
			world.github.recordTag(repository, change.name, oid, commit, verified);
		}
		if (readdirSync(refsTemp).length) throw new Error('The refs runtime left files in RUNNER_TEMP');
		const refsCompletionStart = world.network.mark();
		await runAction(world, 'refs-complete', releaseRunIdentity, {
			EXECUTION_ID: releaseExecutionId,
			VERSION_TAG: actionOutputs(output)['version-tag'] ?? '',
		});
		const refsCompletion = world.network.since(refsCompletionStart);
		if (githubRelease) {
			await runAction(world, 'publish-release', releaseRunIdentity, { EXECUTION_ID: releaseExecutionId });
		}
		world.npm.publish('widget', '1.1.0');
		await runAction(world, 'report', releaseRunIdentity, {
			EXECUTION_ID: releaseExecutionId,
			PUBLICATIONS: JSON.stringify([
				{ id: 'pkg:npm/widget', manager: 'npm', name: 'widget', version: '1.1.0', outcome: 'succeeded' },
			]),
		});
		releaseWorkflowRun.status = 'completed';
		releaseWorkflowRun.conclusion = 'success';
		await world.workflowRun(repository, releaseWorkflowRun, 'success', 'workflow_dispatch');
		await world.wait(2_000);
		return { repository, releaseExecutionId, plan: planBody, tags, refsCompletion };
	} finally {
		rmSync(checkout.dir, { recursive: true, force: true });
		rmSync(scratch, { recursive: true, force: true });
	}
}
