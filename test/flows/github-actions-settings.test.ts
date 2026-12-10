import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { decodeError } from '@/domain/problems/decoding.ts';
import { githubActionsSettings } from '@/github/actions-settings.ts';

function reader(responses: (path: string) => unknown) {
	const paths: string[] = [];
	const settings = githubActionsSettings(path => {
		paths.push(path);
		return Effect.succeed(responses(path));
	}, 'octo/tool');
	return { settings, paths };
}
const failure = (effect: Effect.Effect<unknown, { readonly message: string }>) =>
	Effect.runPromise(Effect.flip(effect).pipe(Effect.map(error => decodeError(error))));

test('a variable resolves from the environment, then the repository, then the organization', async () => {
	const { settings, paths } = reader(path =>
		path === '/repos/octo/tool/environments/release%2Fnpm/variables/REGISTRY'
			? { name: 'REGISTRY', value: 'npm' }
			: path === '/repos/octo/tool/actions/variables/OWNER'
			? { name: 'OWNER', value: 'octo' }
			: path === '/repos/octo/tool/actions/organization-variables?per_page=100&page=1'
			? { variables: [{ name: 'SHARED', value: 'yes' }] }
			: null
	);
	expect(await Effect.runPromise(settings.findVariableInEnvironmentRepositoryOrOrganization('REGISTRY', 'release/npm')))
		.toEqual({ name: 'REGISTRY', value: 'npm' });
	expect(await Effect.runPromise(settings.findVariableInEnvironmentRepositoryOrOrganization('OWNER', 'release/npm')))
		.toEqual({ name: 'OWNER', value: 'octo' });
	expect(await Effect.runPromise(settings.findVariableInEnvironmentRepositoryOrOrganization('SHARED')))
		.toEqual({ name: 'SHARED', value: 'yes' });
	expect(await Effect.runPromise(settings.findVariableInEnvironmentRepositoryOrOrganization('ABSENT'))).toBeUndefined();
	await Effect.runPromise(settings.findVariableInEnvironmentRepositoryOrOrganization('SHARED'));
	expect(paths.filter(path => path.includes('organization-variables'))).toHaveLength(1);
});

test('an organization secret is found on a later page, and a short page ends the search', async () => {
	const full = Array.from({ length: 100 }, (_, index) => ({ name: `OTHER_${index}` }));
	const { settings, paths } = reader(path =>
		path.endsWith('organization-secrets?per_page=100&page=1')
			? { secrets: full }
			: path.endsWith('organization-secrets?per_page=100&page=2')
			? { secrets: [{ name: 'CARGO_TOKEN' }] }
			: null
	);
	expect(await Effect.runPromise(settings.secretExistsInRepositoryOrOrganization('CARGO_TOKEN'))).toBe(true);
	expect(await Effect.runPromise(settings.secretExistsInRepositoryOrOrganization('NPM_TOKEN'))).toBe(false);
	expect(paths).toContain('/repos/octo/tool/actions/secrets/CARGO_TOKEN');
	expect(paths).toContain('/repos/octo/tool/actions/organization-secrets?per_page=100&page=2');
});

test('environments and environment secrets exist when GitHub returns them', async () => {
	const { settings } = reader(path =>
		path === '/repos/octo/tool/environments/release' || path === '/repos/octo/tool/environments/release/secrets/TOKEN'
			? { name: 'found' }
			: null
	);
	expect(await Effect.runPromise(settings.environmentExists('release'))).toBe(true);
	expect(await Effect.runPromise(settings.environmentExists('staging'))).toBe(false);
	expect(await Effect.runPromise(settings.secretExistsInEnvironment('release', 'TOKEN'))).toBe(true);
	expect(await Effect.runPromise(settings.secretExistsInEnvironment('release', 'OTHER'))).toBe(false);
});

test('malformed setting responses and endless organization pages fail', async () => {
	const malformedItem = reader(path => path.endsWith('/actions/variables/BROKEN') ? 'not an object' : null).settings;
	expect(await failure(malformedItem.findVariableInEnvironmentRepositoryOrOrganization('BROKEN'))).toBe(
		'Invalid GitHub variables response',
	);
	const malformedPage = reader(path => path.includes('organization-secrets') ? { variables: [] } : null).settings;
	expect(await failure(malformedPage.secretExistsInRepositoryOrOrganization('TOKEN'))).toBe(
		'Invalid GitHub secrets response',
	);
	const full = Array.from({ length: 100 }, (_, index) => ({ name: `OTHER_${index}` }));
	const endless = reader(path => path.includes('organization-variables') ? { variables: full } : null).settings;
	expect(await failure(endless.findVariableInEnvironmentRepositoryOrOrganization('NEVER'))).toBe(
		'GitHub variables pagination limit exceeded',
	);
});
