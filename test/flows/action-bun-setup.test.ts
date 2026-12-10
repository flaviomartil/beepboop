import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { githubActionsMappingKeysAreDuplicates } from '@/domain/parsing/yaml.ts';

interface Step {
	if?: string;
	uses?: string;
	run?: string;
}

interface Action {
	outputs?: unknown;
	runs: { steps: Step[] };
}

const actionsDirectory = new URL('../../packages/actions/actions/', import.meta.url).pathname;
const bunSetupAction = '$/packages/actions/actions/deps/bun';
const bunReadyCondition = "env.BEEPBOOP_BUN_READY != 'true'";

function action(path: string): Action {
	return parse(readFileSync(join(actionsDirectory, path), 'utf8'), {
		uniqueKeys: githubActionsMappingKeysAreDuplicates,
	});
}

test('every composite that invokes Bun first checks the job marker', () => {
	for (const path of new Bun.Glob('**/action.yml').scanSync(actionsDirectory)) {
		const steps = action(path).runs.steps;
		const setup = steps.findIndex(step => step.uses === bunSetupAction);
		for (const step of steps.filter(step => step.uses === bunSetupAction)) {
			expect(step.if).toBe(bunReadyCondition);
		}
		if (dirname(path) === 'deps/bun') continue;
		const firstBunCommand = steps.findIndex(step => /^bun\s/m.test(step.run ?? ''));
		if (firstBunCommand !== -1) {
			expect(setup, path).toBeGreaterThanOrEqual(0);
			expect(setup, path).toBeLessThan(firstBunCommand);
		}
	}
});

test.each([false, true])('begin, token and publish-refs set up Bun once with preinstalled Bun = %s', preinstalled => {
	const directory = mkdtempSync(join(tmpdir(), 'beepboop-action-bun-'));
	try {
		const bin = join(directory, 'bin');
		const githubEnvironment = join(directory, 'env');
		const githubOutput = join(directory, 'output');
		mkdirSync(bin);
		writeFileSync(githubEnvironment, '');
		writeFileSync(githubOutput, '');
		const installBun = () => writeFileSync(join(bin, 'bun'), '#!/bin/sh\necho 1.4.5\n', { mode: 0o755 });
		if (preinstalled) installBun();
		const bash = Bun.which('bash');
		if (!bash) throw new Error('The composite action requires Bash');
		const run = (script: string) =>
			Bun.spawnSync([bash, '-euo', 'pipefail', '-c', script], {
				env: { PATH: bin, GITHUB_ENV: githubEnvironment, GITHUB_OUTPUT: githubOutput },
			});
		const helper = action('deps/bun/action.yml');
		expect(helper.outputs).toBeUndefined();
		let helperCalls = 0;
		let installCalls = 0;
		for (const name of ['begin', 'token', 'publish-refs']) {
			const setup = action(`${name}/action.yml`).runs.steps.find(step => step.uses === bunSetupAction);
			expect(setup?.if).toBe(bunReadyCondition);
			if (!readFileSync(githubEnvironment, 'utf8').includes('BEEPBOOP_BUN_READY=true\n')) {
				helperCalls++;
				for (const step of helper.runs.steps) {
					if (step.run !== undefined) {
						const result = run(step.run);
						expect(result.exitCode, result.stderr.toString()).toBe(0);
					} else {
						expect(step.uses).toStartWith('oven-sh/setup-bun@');
						expect(step.if).toBe(`${bunReadyCondition} && steps.check-bun.outputs.available != 'true'`);
						if (readFileSync(githubOutput, 'utf8') !== 'available=true\n') {
							installBun();
							installCalls++;
						}
					}
				}
			}
			expect(run('bun --version').stdout.toString()).toBe('1.4.5\n');
		}
		expect(helperCalls).toBe(1);
		expect(installCalls).toBe(preinstalled ? 0 : 1);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
