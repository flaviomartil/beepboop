import { expect, test } from 'bun:test';
import { setupStream } from '@/domain/setup-choices-and-requests.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { streamCredentialRequests } from '@/setup/stream-credential-requests.ts';

const releaseWorkflow = `name: Release
on: workflow_dispatch
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: make
  ship:
    runs-on: ubuntu-latest
    environment: npm
    steps:
      - uses: kjanat/beepboop/actions/credentials@v1
        with:
          aliases: '["npm-token"]'
`;
const aliasesWorkflow = `name: Aliases
on: workflow_dispatch
jobs:
  aliases:
    runs-on: ubuntu-latest
    steps:
      - uses: kjanat/beepboop/actions/credentials@v1
        with:
          aliases: \${{ vars.ALIASES }}
`;

test('stream credential requests read declared aliases and the selected job, and name unresolved jobs', () => {
	const stream = decodeSync(setupStream, {
		name: 'main',
		packages: [],
		versionScope: 'one-for-stream',
		mustPublish: [],
		release: { file: 'release.yml', job: 'ship', credentials: { NPM_TOKEN: 'npm-token', JSR_TOKEN: 'jsr-token' } },
		operations: [{ name: 'aliases', file: 'aliases.yml', needs: ['release'] }],
	});
	const result = streamCredentialRequests(stream, {
		'.github/workflows/release.yml': releaseWorkflow,
		'.github/workflows/aliases.yml': aliasesWorkflow,
	});
	expect(result.requests).toEqual([
		{ operation: 'release', file: 'release.yml', alias: 'npm-token' },
		{ operation: 'release', file: 'release.yml', alias: 'jsr-token' },
		{ operation: 'release', file: 'release.yml', alias: 'npm-token', environment: 'npm' },
	]);
	expect(result.unresolvedJobs).toEqual([{ file: 'aliases.yml', job: 'aliases' }]);
});
