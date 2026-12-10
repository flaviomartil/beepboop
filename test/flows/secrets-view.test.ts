import { expect, test } from 'bun:test';
import type { Grant } from '@/domain/credential-grants.ts';
import { secretsPage } from '@/server/views/secrets.ts';

test('the secrets view shows the first copy state of each grant for the active secret version', () => {
	const grant: Grant = {
		id: 'grant-1',
		alias: 'npm-token',
		repositoryId: 42,
		repository: 'octo/widget',
		operation: 'release',
		workflow: 'release.yml',
		ref: 'refs/heads/main',
		delivery: 'repository',
		secretName: 'NPM_TOKEN',
	};
	const page = secretsPage({
		section: 'secrets',
		keys: [],
		secrets: [{ alias: 'npm-token', version: 2, createdAt: 1 }],
		grants: [grant, { ...grant, id: 'grant-2' }],
		deliveries: [
			{ grantId: 'grant-1', version: 1, state: 'failed', updatedAt: 1 },
			{ grantId: 'grant-1', version: 2, state: 'succeeded', updatedAt: 3 },
			{ grantId: 'grant-1', version: 2, state: 'failed', updatedAt: 2 },
		],
		repositories: [],
	});
	expect(page.secrets.map(secret => secret.grants.map(entry => [entry.id, entry.copy]))).toEqual([[
		['grant-1', 'succeeded'],
		['grant-2', undefined],
	]]);
	expect(page.versions).toBe('{"npm-token":2}');
});
