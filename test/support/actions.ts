import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Repository, Run } from '@root/test/support/github.ts';
import { botId } from '@root/test/support/github.ts';
import { withConsoleLog } from '@root/test/support/process.ts';
import type { FakeWorkflowRunIdentity, World } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import type { Mode } from '@/actions/protocol.ts';
import type { ConfiguredOperation, Operation } from '@/domain/release-operation.ts';
import { configuredOperation } from '@/domain/release-operation.ts';
import { git } from '@/host/git.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { bundleRuntime } from '@/tooling/actions/runtime-bundle.ts';

export const tokenHost = 'pipelines.actions.githubusercontent.com';
export const tokenRequest = {
	ACTIONS_ID_TOKEN_REQUEST_URL: `https://${tokenHost}/token?api-version=2.0`,
	ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-token',
};
const runtimeBundlePrefix = 'beepboop-runtime-bundle-';

function processRunning(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error instanceof Error && 'code' in error && error.code === 'EPERM';
	}
}

export function removeRuntimeBundlesOfEndedProcesses(directory = tmpdir()): void {
	for (const entry of readdirSync(directory)) {
		const pid = Number(entry.slice(runtimeBundlePrefix.length));
		if (!entry.startsWith(runtimeBundlePrefix) || !Number.isSafeInteger(pid) || processRunning(pid)) continue;
		rmSync(join(directory, entry), { recursive: true, force: true });
	}
}

let runtime: Promise<string> | undefined;
function sharedRuntime(): Promise<string> {
	return runtime ??= (async () => {
		removeRuntimeBundlesOfEndedProcesses();
		const directory = join(tmpdir(), `${runtimeBundlePrefix}${process.pid}`);
		rmSync(directory, { recursive: true, force: true });
		mkdirSync(directory, { recursive: true });
		process.once('exit', () => rmSync(directory, { recursive: true, force: true }));
		try {
			await Effect.runPromise(bundleRuntime(directory));
			return directory;
		} catch (error) {
			rmSync(directory, { recursive: true, force: true });
			runtime = undefined;
			throw error;
		}
	})();
}

export function actionOutputs(file: string): Record<string, string> {
	const entries: Record<string, string> = {};
	const pattern = /^([A-Za-z_][\w-]*)<<(value_[0-9a-f-]+)\n([\s\S]*?)\n\2$/gm;
	for (const match of readFileSync(file, 'utf8').matchAll(pattern)) {
		if (match[1] !== undefined && match[3] !== undefined) entries[match[1]] = match[3];
	}
	return entries;
}

export interface ActionResult {
	outputs: Record<string, string>;
	environment: string;
	logs: string[];
	context?: string;
}

async function withRuntime<A>(prefix: string, work: (directory: string, runtime: string) => Promise<A>): Promise<A> {
	const directory = mkdtempSync(join(tmpdir(), prefix));
	try {
		return await work(directory, await sharedRuntime());
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

export function runAction(
	world: World,
	mode: Mode,
	run: FakeWorkflowRunIdentity | string,
	variables: Record<string, string>,
): Promise<ActionResult> {
	return withRuntime('beepboop-action-', async (directory, runtime) => {
		const client = join(runtime, 'client.ts');
		const output = join(directory, 'output'), environment = join(directory, 'env');
		writeFileSync(output, '');
		writeFileSync(environment, '');
		const token = typeof run === 'string' ? run : await world.runToken(run);
		world.network.serve(tokenHost, request => {
			if (request.headers.get('authorization') !== 'Bearer request-token') {
				return Response.json({ message: 'Bad credentials' }, { status: 401 });
			}
			return Response.json({ value: token });
		});
		const logs: string[] = [];
		const variablesForRun = {
			SERVICE_ORIGIN: world.env.APPLICATION_ORIGIN,
			...tokenRequest,
			RUNNER_TEMP: directory,
			GITHUB_OUTPUT: output,
			GITHUB_ENV: environment,
			...variables,
		};
		return withConsoleLog((...values: unknown[]) => logs.push(values.map(String).join(' ')), async () => {
			const action: typeof import('@/actions/client.ts') = await import(client);
			await action.run(mode, variablesForRun);
			const result = actionOutputs(output);
			const contextFile = result.context ? JSON.parse(result.context).contextFile : undefined;
			return {
				outputs: result,
				environment: readFileSync(environment, 'utf8'),
				logs,
				...(contextFile ? { context: readFileSync(contextFile, 'utf8') } : {}),
			};
		});
	});
}

export function runIdentity(
	repository: Repository,
	run: Pick<Run, 'id' | 'headSha'>,
	file: string,
): FakeWorkflowRunIdentity {
	return { repository, runId: run.id, sha: run.headSha, file, actorId: botId };
}

export function configuredOperationNamed(name: string): ConfiguredOperation {
	return decodeSync(configuredOperation, name);
}

export function begin(
	world: World,
	identity: FakeWorkflowRunIdentity,
	executionId: string,
	stream: string,
	operation: Operation,
): Promise<ActionResult> {
	return runAction(world, 'begin', identity, { EXECUTION_ID: executionId, STREAM: stream, OPERATION: operation });
}

export function runRuntime(
	entry: 'prepare' | 'pull-request' | 'refs',
	env: Record<string, string>,
): Promise<string> {
	return withRuntime('beepboop-runtime-', async (directory, runtime) => {
		const result = Bun.spawnSync(['bun', '--no-install', join(runtime, `${entry}.ts`)], {
			cwd: directory,
			env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env },
			stdout: 'pipe',
			stderr: 'pipe',
		});
		const stdout = result.stdout.toString();
		const stderr = result.stderr.toString();
		if (result.exitCode !== 0) throw new Error(`${entry} exited ${result.exitCode}\n${stdout}${stderr}`);
		return stdout;
	});
}

export function materialize(files: Record<string, string>): { dir: string; sha: string } {
	const dir = mkdtempSync(join(tmpdir(), 'beepboop-checkout-'));
	gitOutput(dir, ['init', '-b', 'main']);
	gitOutput(dir, ['config', 'user.email', 'bot@example.com']);
	gitOutput(dir, ['config', 'user.name', 'Beepboop']);
	gitOutput(dir, ['config', 'commit.gpgsign', 'false']);
	gitOutput(dir, ['config', 'tag.gpgsign', 'false']);
	gitOutput(dir, ['config', 'core.hooksPath', '/dev/null']);
	for (const [path, content] of Object.entries(files)) {
		const target = join(dir, path);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, content);
	}
	return { dir, sha: commitAll(dir, 'Initial commit') };
}

export function commitAll(dir: string, message: string): string {
	gitOutput(dir, ['add', '-A']);
	gitOutput(dir, ['commit', '-m', message]);
	return gitOutput(dir, ['rev-parse', 'HEAD']);
}

export function gitOutput(dir: string, args: string[]): string {
	const result = git(args, { cwd: dir });
	if (!result.ok) throw new Error(`git ${args.join(' ')} failed\n${result.stderr}`);
	return result.stdout;
}
