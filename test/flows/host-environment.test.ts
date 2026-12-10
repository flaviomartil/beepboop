import { expect, test } from 'bun:test';
import { hostEnvironment, inGitHubActions } from '@/host/host-environment.ts';

test('the host environment names the output file and whether a workflow runs', () => {
	const workflow = hostEnvironment({ GITHUB_OUTPUT: '/tmp/output', GITHUB_ACTIONS: 'true', HOME: '/home/runner' });
	expect([workflow.GITHUB_OUTPUT, inGitHubActions(workflow)]).toEqual(['/tmp/output', true]);
	const local = hostEnvironment({ GITHUB_ACTIONS: 'false' });
	expect([local.GITHUB_OUTPUT, inGitHubActions(local)]).toEqual([undefined, false]);
	expect(inGitHubActions(hostEnvironment({}))).toBe(false);
});
