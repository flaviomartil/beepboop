import { expect, test } from 'bun:test';
import { resolvedRepositoryConfiguration } from '@root/test/support/setup.ts';
import { Effect } from 'effect';
import { discover } from '@/discovery/domain/discover.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { initialSetupBranch } from '@/domain/setup-branches.ts';
import { setupChoicesLegacyCodec } from '@/domain/setup-choices-and-requests.ts';
import { parseSetupPlan } from '@/domain/setup-plan.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { githubActionsSettings } from '@/github/actions-settings.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { setupBody } from '@/setup/body.ts';
import { previewSetup } from '@/setup/draft.ts';
import type { PublishingAccess } from '@/setup/publishing.ts';
import { checkPublishing } from '@/setup/publishing.ts';
import { streamSummary } from '@/setup/summary.ts';

test('observed release publishing is described without inventing tag triggers or version PRs', async () => {
	const files = {
		'package.json': JSON.stringify({ name: 'example', version: '1.0.0', private: false }),
		'.github/workflows/publish.yml':
			'on: { release: { types: [published] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
	};
	const snapshot: Snapshot = {
		repository: { id: 1, name: 'example/tool', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: Object.keys(files),
	};
	const plan = await Effect.runPromise(previewSetup(
		snapshot,
		discover(snapshot),
		decodeSync(setupChoicesLegacyCodec, {
			streams: [{
				name: 'main',
				packages: ['pkg:npm/example'],
				required: ['pkg:npm/example'],
				versioning: 'workspace',
				observe: [{ name: 'publish', file: 'publish.yml', ref: 'refs/tags/*', publications: ['pkg:npm/example'] }],
			}],
		}),
		{ head: null },
		await resolvedRepositoryConfiguration(snapshot),
	));
	const stream = plan.choices.streams[0];
	if (!stream) throw new Error('Missing release stream');
	const summary = streamSummary(stream, plan).join('\n');
	expect(summary).toContain('publishes example to npm');
	expect(summary).not.toContain('Tags matching');
	expect(summary).not.toContain('opens the version PR');
	const body = setupBody(plan, { branch: initialSetupBranch, defaultBranch: 'main' });
	expect(body).toContain('observes the existing release workflows');
	expect(body).toContain('Publication: observes `publish.yml`');
	expect(body).not.toContain('has no release workflow');
});

function cargoSnapshot(): Snapshot {
	const names = ['tool-error', 'tool-core', 'tool-output', 'tool-complete', 'tool'];
	const files: Record<string, string> = {
		'Cargo.toml': `[workspace]
members = ["crates/*"]
[workspace.package]
version = "0.1.0"
license = "MIT"
repository = "https://github.com/example/tool"
description = "Example CLI"
readme = "README.md"
`,
		'LICENSE': 'MIT license text',
		'README.md': '# Example',
		'.github/workflows/publish.yml': `on:
  push:
    tags: ["v[0-9]*"]
jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      id-token: write
    steps:
      - uses: rust-lang/crates-io-auth-action@v1
        id: auth
      - run: cargo publish --workspace --locked --all-features --registry crates-io
        env:
          CARGO_REGISTRY_TOKEN: \${{ steps.auth.outputs.token }}
`,
	};
	for (const name of names) {
		files[`crates/${name}/Cargo.toml`] = `[package]
name = "${name}"
version.workspace = true
license.workspace = true
repository.workspace = true
description.workspace = true
readme.workspace = true
`;
		files[`crates/${name}/src/lib.rs`] = '';
	}
	return {
		repository: { id: 1, name: 'example/tool', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: Object.keys(files),
	};
}

test('observed Cargo adoption distinguishes warnings, readiness, and tag filters while preserving the workspace', async () => {
	const snapshot = cargoSnapshot();
	const inventory = discover(snapshot);
	const draft = await Effect.runPromise(
		previewSetup(
			snapshot,
			inventory,
			undefined,
			{ head: null, publishing: missingCrates() },
			await resolvedRepositoryConfiguration(snapshot),
		),
	);
	const plan = await Effect.runPromise(parseSetupPlan(JSON.parse(JSON.stringify(draft))));
	const stream = plan.choices.streams[0];
	if (!stream) throw new Error('Missing Cargo stream');
	expect(plan.choices.streams).toHaveLength(1);
	expect([...stream.packages].sort()).toEqual(
		['tool-error', 'tool-core', 'tool-output', 'tool-complete', 'tool'].map(name => `pkg:cargo/${name}`).sort(),
	);
	expect(stream.mustPublish).toEqual(stream.packages);
	expect(stream.versionScope).toBe('one-for-stream');
	expect(stream.release).toEqual({
		file: 'release-main.yml',
		job: 'release',
		existingTriggers: 'keep-and-report',
		commands: '',
		publicationSteps: {},
		tagPrefix: 'v',
	});
	expect(stream.prepare?.commands).toBe('cargo test --workspace');
	expect(stream.observe).toEqual([{
		name: 'publish',
		file: 'publish.yml',
		ref: 'refs/tags/v*',
		publications: stream.packages,
		needs: ['release'],
	}]);
	expect(plan.edits.map(edit => edit.path)).toEqual([
		'.github/beepboop.json',
		'.github/workflows/prepare-release.yml',
		'.github/workflows/release-main.yml',
	]);
	expect(plan.blockers).toEqual([]);
	expect(plan.notes.some(note => note.includes('lacks a license file'))).toBe(false);
	const summary = streamSummary(stream, plan).join('\n');
	expect(summary).toContain('Tags matching v[0-9]* start publish.yml');
	expect(summary).not.toContain('Tags matching v* start');
	expect(summary).toContain('observation filter for publish.yml is refs/tags/v*');
	expect(summary).toContain('crates.io returned 404 for tool-core');
	expect(summary).toContain('Publish its first version with a crates.io API token before using Trusted Publishing');
	const body = setupBody(plan, { branch: initialSetupBranch, defaultBranch: 'main' });
	expect(body).toContain(summary.split('\n')[0] ?? 'missing summary');
	expect(body).toContain('crates.io returned 404 for tool-core');
	expect(body).not.toContain('unverified');
	expect(body).toContain('Start a release with `beepboop release` in a checkout or from the dashboard.');
	expect(body).not.toContain('lacks a license file');
	expect(body).not.toContain('### Held packages');
	expect(body).not.toContain('Beepboop holds its release');
});

test('saved plans without workflow tag evidence do not infer triggers from observation filters', async () => {
	const snapshot = cargoSnapshot();
	const draft = await Effect.runPromise(
		previewSetup(
			snapshot,
			discover(snapshot),
			undefined,
			{ head: null },
			await resolvedRepositoryConfiguration(snapshot),
		),
	);
	for (const workflow of draft.workflows) delete workflow.tagPatterns;
	const plan = await Effect.runPromise(parseSetupPlan(JSON.parse(JSON.stringify(draft))));
	const stream = plan.choices.streams[0];
	if (!stream) throw new Error('Missing Cargo stream');
	const summary = streamSummary(stream, plan).join('\n');
	expect(summary).toContain('runs on its own triggers');
	expect(summary).toContain('observation filter for publish.yml is refs/tags/v*');
	expect(summary).not.toContain('Tags matching');
});

test('metadata remains advisory when no publishing workflow is selected', async () => {
	const snapshot = cargoSnapshot();
	snapshot.files['Cargo.toml'] = snapshot.files['Cargo.toml']?.replace('license = "MIT"', '') ?? '';
	const plan = await Effect.runPromise(
		previewSetup(
			snapshot,
			discover(snapshot),
			decodeSync(setupChoicesLegacyCodec, {
				streams: [{
					name: 'main',
					packages: ['pkg:cargo/tool'],
					required: ['pkg:cargo/tool'],
					versioning: 'workspace',
				}],
			}),
			{ head: null },
			await resolvedRepositoryConfiguration(snapshot),
		),
	);
	const notes = plan.notes.join('\n');
	expect(notes).toContain('Advisory: address this metadata before publishing.');
	expect(notes).not.toContain('Beepboop holds its release');
	expect(notes).not.toContain('the existing release workflow controls publication');
});

function missingCrates(): PublishingAccess {
	return {
		request: async () => new Response(null, { status: 404 }),
		newActionsSettingsReader: () => githubActionsSettings(() => Effect.succeed(null), 'example/tool'),
		cargoToken: () => Effect.undefined,
	};
}

function registeredCrates(configs: unknown[] = [], status = 200): PublishingAccess {
	return {
		...missingCrates(),
		request: async (input) =>
			String(input).includes('/trusted_publishing/')
				? Response.json({ github_configs: configs, meta: { next_page: null } }, { status })
				: Response.json({ crate: { max_stable_version: '0.1.0' } }),
	};
}

async function checkedCargo(access: PublishingAccess, snapshot = cargoSnapshot()) {
	return Effect.runPromise(
		previewSetup(
			snapshot,
			discover(snapshot),
			undefined,
			{ head: null, publishing: access },
			await resolvedRepositoryConfiguration(snapshot),
		),
	);
}

test('adoption checks existing crates and the exact trusted publisher using the Worker credential', async () => {
	const access = registeredCrates();
	const calls: string[] = [];
	access.cargoToken = () => Effect.succeed('fixture-registry-token');
	access.request = async (input, init) => {
		const url = new URL(String(input));
		calls.push(url.pathname);
		if (!url.pathname.includes('/trusted_publishing/')) {
			return Response.json({ crate: { max_stable_version: '0.1.0' } });
		}
		expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer fixture-registry-token');
		return Response.json({
			github_configs: [{
				crate: url.searchParams.get('crate'),
				repository_owner: 'example',
				repository_name: 'tool',
				workflow_filename: 'publish.yml',
				environment: null,
			}],
			meta: { next_page: null },
		});
	};
	const plan = await checkedCargo(access);
	expect(calls.filter(path => path.includes('/trusted_publishing/'))).toHaveLength(5);
	expect(plan.publishingChecks?.filter(check => check.status !== 'passed')).toEqual([]);
	expect(plan.publishingChecks?.some(check => check.message.includes('id-token: write'))).toBe(true);
	expect(plan.publishingChecks?.filter(check => check.message.includes('has a trusted publisher'))).toHaveLength(5);
	const saved = await Effect.runPromise(parseSetupPlan(JSON.parse(JSON.stringify(plan))));
	expect(saved.publishingChecks).toEqual(plan.publishingChecks);
	expect(JSON.stringify(plan)).not.toContain('fixture-registry-token');
});

test('adoption distinguishes missing publisher bindings, access failures and registry outages', async () => {
	const noBinding = await checkedCargo(
		registeredCrates([{
			crate: 'tool',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'other.yml',
			environment: null,
		}]),
	);
	expect(noBinding.publishingChecks?.filter(check => check.message.includes('No matching publisher'))).toHaveLength(5);
	const forbidden = await checkedCargo(registeredCrates([], 403));
	expect(forbidden.publishingChecks?.filter(check => check.status === 'failed' && check.message.includes('HTTP 403')))
		.toHaveLength(5);
	expect(forbidden.publishingChecks?.some(check => check.message.includes('returned 404'))).toBe(false);
	const outage = await checkedCargo({ ...missingCrates(), request: async () => new Response(null, { status: 503 }) });
	expect(outage.publishingChecks?.filter(check => check.status === 'failed' && check.message.includes('HTTP 503')))
		.toHaveLength(5);
	expect(outage.publishingChecks?.some(check => check.message.includes('Publish its first version'))).toBe(false);
});

test('adoption verifies environment variables, secret availability and OIDC permissions', async () => {
	const snapshot = cargoSnapshot();
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v[0-9]*'] } }
jobs:
  publish:
    environment: \${{ vars.RELEASE_ENV }}
    runs-on: ubuntu-latest
    permissions: { contents: read }
    steps:
      - uses: rust-lang/crates-io-auth-action@v1
      - run: cargo publish --workspace
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.CARGO_TOKEN }}
`;
	const paths: string[] = [];
	const access = missingCrates();
	access.newActionsSettingsReader = () =>
		githubActionsSettings(path => {
			paths.push(path);
			if (path.endsWith('/variables/RELEASE_ENV')) return Effect.succeed({ name: 'RELEASE_ENV', value: 'release' });
			if (path.endsWith('/environments/release')) return Effect.succeed({ name: 'release' });
			if (path.endsWith('/environments/release/secrets/CARGO_TOKEN')) return Effect.succeed({ name: 'CARGO_TOKEN' });
			return Effect.succeed(null);
		}, 'example/tool');
	const plan = await checkedCargo(access, snapshot);
	expect(paths).toContain('/repos/example/tool/environments/release/secrets/CARGO_TOKEN');
	expect(
		plan.publishingChecks?.some(check =>
			check.status === 'passed' && check.message.includes('secret CARGO_TOKEN is available')
		),
	).toBe(true);
	expect(
		plan.publishingChecks?.some(check =>
			check.status === 'action-required' && check.message.includes('needs id-token: write')
		),
	).toBe(true);
	access.newActionsSettingsReader = () => githubActionsSettings(() => Effect.succeed(null), 'example/tool');
	delete snapshot.files['.github/workflows/publish.yml'];
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v[0-9]*'] } }
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - run: cargo publish --workspace
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.CARGO_TOKEN }}
`;
	const missing = await checkedCargo(access, snapshot);
	expect(
		missing.publishingChecks?.some(check =>
			check.status === 'action-required' && check.message.includes('secret CARGO_TOKEN is missing')
		),
	).toBe(true);
});

test('trusted publisher pagination never sends the Worker credential off crates.io', async () => {
	const access = registeredCrates();
	const requested: string[] = [];
	access.cargoToken = () => Effect.succeed('fixture-registry-token');
	access.request = async input => {
		const url = String(input);
		requested.push(url);
		return url.includes('/trusted_publishing/')
			? Response.json({ github_configs: [], meta: { next_page: 'https://example.invalid/steal' } })
			: Response.json({ crate: { max_stable_version: '0.1.0' } });
	};
	const plan = await checkedCargo(access);
	expect(requested.every(url => new URL(url).origin === 'https://crates.io')).toBe(true);
	expect(
		plan.publishingChecks?.filter(check => check.status === 'failed' && check.message.includes('pagination failed')),
	).toHaveLength(5);
});

test('adoption checks organization secret pagination after environment and repository scopes', async () => {
	const snapshot = cargoSnapshot();
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v[0-9]*'] } }
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - run: cargo publish --workspace
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.CARGO_TOKEN }}
`;
	const access = missingCrates();
	const paths: string[] = [];
	access.newActionsSettingsReader = () =>
		githubActionsSettings(path => {
			paths.push(path);
			if (path.includes('organization-secrets') && path.endsWith('page=1')) {
				return Effect.succeed({ secrets: Array.from({ length: 100 }, (_, index) => ({ name: `OTHER_${index}` })) });
			}
			if (path.includes('organization-secrets') && path.endsWith('page=2')) {
				return Effect.succeed({ secrets: [{ name: 'CARGO_TOKEN' }] });
			}
			return Effect.succeed(null);
		}, 'example/tool');
	const plan = await checkedCargo(access, snapshot);
	expect(paths).toContain('/repos/example/tool/actions/organization-secrets?per_page=100&page=2');
	expect(
		plan.publishingChecks?.some(check =>
			check.status === 'passed' && check.message.includes('secret CARGO_TOKEN is available')
		),
	).toBe(true);
});

test('each publishing job checks only its selected crate and environment', async () => {
	const snapshot = cargoSnapshot();
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v*'] } }
jobs:
  core:
    environment: core
    permissions: { id-token: write }
    steps:
      - uses: rust-lang/crates-io-auth-action@v1
      - run: cargo publish -p tool-core
  cli:
    environment: cli
    permissions: { id-token: write }
    steps:
      - uses: rust-lang/crates-io-auth-action@v1
      - run: cargo publish --manifest-path crates/tool/Cargo.toml
`;
	const requested: string[] = [];
	const access = registeredCrates([
		{
			crate: 'tool-core',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'publish.yml',
			environment: 'core',
		},
		{
			crate: 'tool',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'publish.yml',
			environment: 'cli',
		},
	]);
	const request = access.request;
	access.request = (input, init) => {
		const url = new URL(String(input));
		if (url.pathname.includes('/trusted_publishing/')) requested.push(url.searchParams.get('crate') ?? '');
		return request(input, init);
	};
	access.newActionsSettingsReader = () =>
		githubActionsSettings(() => Effect.succeed({ name: 'environment' }), 'example/tool');
	const plan = await checkedCargo(access, snapshot);
	expect(requested.sort()).toEqual(['tool', 'tool-core']);
	expect(plan.publishingChecks?.filter(check => check.status !== 'passed')).toEqual([]);
});

function reusableCargoSnapshot(): Snapshot {
	const snapshot = cargoSnapshot();
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v*'] } }
jobs:
  publish:
    strategy:
      matrix:
        include:
          - { crate: tool-core, environment: core }
          - { crate: tool, environment: cli }
    permissions: { id-token: write }
    uses: ./.github/workflows/wrapper.yml
    with:
      crate: \${{ matrix.crate }}
      environment: \${{ matrix.environment }}
    secrets:
      caller_token: \${{ secrets.OWNER_TOKEN }}
`;
	snapshot.files['.github/workflows/wrapper.yml'] = `on:
  workflow_call:
    inputs:
      crate: { type: string }
      environment: { type: string }
jobs:
  delegate:
    uses: ./.github/workflows/cargo.yml
    with:
      crate: \${{ inputs.crate }}
      environment: \${{ inputs.environment }}
    secrets:
      registry_token: \${{ secrets.caller_token }}
`;
	snapshot.files['.github/workflows/cargo.yml'] = `on:
  workflow_call:
    inputs:
      crate: { type: string }
      environment: { type: string }
jobs:
  publish:
    environment: \${{ inputs.environment }}
    steps:
      - uses: rust-lang/crates-io-auth-action@v1
      - run: cargo publish -p \${{ inputs.crate }}
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.registry_token }}
`;
	snapshot.paths = Object.keys(snapshot.files);
	return snapshot;
}

test('nested reusable publishers preserve matrix inputs, secret aliases, permissions and the entry workflow identity', async () => {
	const snapshot = reusableCargoSnapshot();
	snapshot.files['.github/workflows/publish.yml'] =
		snapshot.files['.github/workflows/publish.yml']?.replace('secrets.OWNER_TOKEN', 'secrets.owner_token') ?? '';
	snapshot.files['.github/workflows/wrapper.yml'] =
		snapshot.files['.github/workflows/wrapper.yml']?.replace('secrets.caller_token', 'secrets.CALLER_TOKEN') ?? '';
	snapshot.files['.github/workflows/cargo.yml'] =
		snapshot.files['.github/workflows/cargo.yml']?.replace('secrets.registry_token', 'secrets.REGISTRY_TOKEN') ?? '';
	const paths: string[] = [], credentials: unknown[] = [];
	const access = registeredCrates([
		{
			crate: 'tool-core',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'publish.yml',
			environment: 'core',
		},
		{
			crate: 'tool',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'publish.yml',
			environment: 'cli',
		},
	]);
	access.newActionsSettingsReader = () =>
		githubActionsSettings(path => {
			paths.push(path);
			return Effect.succeed(
				/\/environments\/(core|cli)$|\/actions\/secrets\/OWNER_TOKEN$/.test(path) ? { name: 'available' } : null,
			);
		}, 'example/tool');
	access.cargoToken = (file, names) => {
		credentials.push({ file, names });
		return Effect.undefined;
	};
	const plan = await checkedCargo(access, snapshot);
	expect(plan.publishingChecks?.filter(check => check.status !== 'passed')).toEqual([]);
	expect(plan.publishingChecks?.filter(check => check.message.includes('has a trusted publisher'))).toHaveLength(2);
	expect(paths).toContain('/repos/example/tool/actions/secrets/OWNER_TOKEN');
	expect(paths).not.toContain('/repos/example/tool/actions/secrets/registry_token');
	expect(credentials).toEqual([
		{ file: 'publish.yml', names: ['OWNER_TOKEN'] },
		{ file: 'publish.yml', names: ['OWNER_TOKEN'] },
	]);

	snapshot.files['.github/workflows/publish.yml'] =
		snapshot.files['.github/workflows/publish.yml']?.replace('id-token: write', 'contents: read') ?? '';
	snapshot.files['.github/workflows/cargo.yml'] = snapshot.files['.github/workflows/cargo.yml']?.replace(
		'    environment:',
		'    permissions: { id-token: write }\n    environment:',
	) ?? '';
	const denied = await checkedCargo(access, snapshot);
	expect(denied.publishingChecks?.filter(check => check.message.includes('needs id-token: write'))).toHaveLength(2);
	const missingBindings = await checkedCargo({ ...access, request: registeredCrates().request }, snapshot);
	expect(missingBindings.publishingChecks?.filter(check => check.message.includes('No matching publisher')))
		.toHaveLength(2);
});

test('reusable environment secrets require forwarding before taking precedence', async () => {
	const access = missingCrates();
	const paths: string[] = [];
	access.newActionsSettingsReader = () =>
		githubActionsSettings(path => {
			paths.push(path);
			return Effect.succeed(
				/\/environments\/(core|cli)(\/secrets\/REGISTRY_TOKEN)?$/.test(path) ? { name: 'available' } : null,
			);
		}, 'example/tool');
	for (const forwarding of ['missing', 'explicit', 'inherit']) {
		const snapshot = reusableCargoSnapshot();
		if (forwarding === 'missing') {
			snapshot.files['.github/workflows/wrapper.yml'] = snapshot.files['.github/workflows/wrapper.yml']?.replace(
				'    secrets:\n      registry_token: ${{ secrets.caller_token }}\n',
				'',
			) ?? '';
		} else if (forwarding === 'inherit') {
			for (const file of ['publish.yml', 'wrapper.yml']) {
				snapshot.files[`.github/workflows/${file}`] =
					snapshot.files[`.github/workflows/${file}`]?.replace(/    secrets:\n      [^\n]+\n/, '    secrets: inherit\n')
						?? '';
			}
		}
		paths.length = 0;
		const plan = await checkedCargo(access, snapshot);
		const message = forwarding === 'missing'
			? 'secret registry_token is missing'
			: 'secret registry_token is available';
		expect(plan.publishingChecks?.filter(check => check.message.includes(message))).toHaveLength(2);
		expect(paths.some(path => path.includes('/secrets/'))).toBe(forwarding !== 'missing');
		expect(paths.some(path => path.includes('/actions/secrets/'))).toBe(false);
	}
});

test('customized setup exposes publishing prerequisites in notes and its PR body without inferred adoption text', async () => {
	const snapshot = cargoSnapshot();
	const inferred = await checkedCargo(missingCrates(), snapshot);
	const choices = {
		streams: inferred.choices.streams.map(stream => ({ ...stream, name: decodeSync(streamNameSchema, 'custom') })),
	};
	const plan = await Effect.runPromise(
		previewSetup(
			snapshot,
			discover(snapshot),
			choices,
			{ head: null, publishing: missingCrates() },
			await resolvedRepositoryConfiguration(snapshot),
		),
	);
	expect(plan.releasePlanMarkdownLines).toBeUndefined();
	expect(plan.notes.some(note => note.includes('crates.io returned 404 for tool-core'))).toBe(true);
	const body = setupBody(plan, { branch: initialSetupBranch, defaultBranch: 'main' });
	expect(body).toContain('crates.io returned 404 for tool-core');
	expect(body).toContain('Publish its first version with a crates.io API token');
});

test('matrix step guards restrict publisher bindings to the crates actually published in each environment', async () => {
	const snapshot = cargoSnapshot();
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v*'] } }
jobs:
  publish:
    strategy:
      matrix:
        include:
          - { crate: core, environment: core, enabled: false }
          - { crate: cli, environment: cli, enabled: false }
    environment: \${{ matrix.environment }}
    permissions: { id-token: write }
    steps:
      - uses: rust-lang/crates-io-auth-action@v1
      - if: matrix.crate == 'core'
        run: cargo publish -p tool-core
      - if: \${{ matrix.crate == 'cli' }}
        run: cargo publish -p tool
      - if: false
        run: cargo publish -p tool-error
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.FALSE_TOKEN }}
      - if: \${{ matrix.enabled }}
        run: cargo publish -p tool-error
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.MATRIX_TOKEN }}
      - if: matrix.crate == 'disabled'
        run: cargo publish -p tool-error
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.UNUSED_TOKEN }}
`;
	const requested: string[] = [], paths: string[] = [];
	const access = registeredCrates([
		{
			crate: 'tool-core',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'publish.yml',
			environment: 'core',
		},
		{
			crate: 'tool',
			repository_owner: 'example',
			repository_name: 'tool',
			workflow_filename: 'publish.yml',
			environment: 'cli',
		},
	]);
	const request = access.request;
	access.request = (input, init) => {
		const url = new URL(String(input));
		if (url.pathname.includes('/trusted_publishing/')) requested.push(url.searchParams.get('crate') ?? '');
		return request(input, init);
	};
	access.newActionsSettingsReader = () =>
		githubActionsSettings(path => {
			paths.push(path);
			return Effect.succeed({ name: 'environment' });
		}, 'example/tool');
	const plan = await checkedCargo(access, snapshot);
	expect(requested.sort()).toEqual(['tool', 'tool-core']);
	expect(plan.publishingChecks?.filter(check => check.status !== 'passed')).toEqual([]);
	expect(paths.some(path => path.includes('/secrets/'))).toBe(false);
});

test.each(['string', 'boolean', 'number'])(
	'reusable job guards respect the implicit falsy %s input default',
	async type => {
		const snapshot = reusableCargoSnapshot();
		const inventory = discover(snapshot);
		const original = await checkedCargo(missingCrates(), snapshot);
		snapshot.files['.github/workflows/cargo.yml'] = snapshot.files['.github/workflows/cargo.yml']?.replace(
			'    inputs:\n',
			`    inputs:\n      enabled: { type: ${type} }\n`,
		).replace('  publish:\n', '  publish:\n    if: ${{ inputs.enabled }}\n') ?? '';
		const checks = await Effect.runPromise(checkPublishing(snapshot, inventory, original.choices, missingCrates()));
		expect(checks.some(check => check.subject.includes(' / publish'))).toBe(false);
		expect(checks.some(check => check.message.includes('returned 404'))).toBe(true);
	},
);

test.each([
	{ value: "'false'", active: true },
	{ value: "'0'", active: true },
	{ value: 'false', active: false },
	{ value: '0', active: false },
	{ value: "''", active: false },
])('matrix step guards preserve the type of $value', async ({ value, active }) => {
	const snapshot = cargoSnapshot();
	const inventory = discover(snapshot);
	const original = await checkedCargo(missingCrates(), snapshot);
	snapshot.files['.github/workflows/publish.yml'] = `on: { push: { tags: ['v*'] } }
jobs:
  publish:
    strategy:
      matrix:
        enabled: [${value}]
    permissions: { id-token: write }
    steps:
      - if: \${{ matrix.enabled }}
        uses: rust-lang/crates-io-auth-action@v1
      - if: \${{ matrix.enabled }}
        run: cargo publish -p tool
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.CARGO_TOKEN }}
`;
	const access = registeredCrates();
	const paths: string[] = [];
	access.newActionsSettingsReader = () =>
		githubActionsSettings(path => {
			paths.push(path);
			return Effect.succeed({ name: 'available' });
		}, 'example/tool');
	const checks = await Effect.runPromise(checkPublishing(snapshot, inventory, original.choices, access));
	expect(paths.some(path => path.endsWith('/secrets/CARGO_TOKEN'))).toBe(active);
	expect(checks.filter(check => check.message.includes('id-token: write'))).toHaveLength(active ? 1 : 0);
	expect(checks.filter(check => check.message.includes('trusted publisher'))).toHaveLength(active ? 1 : 0);
});

test.each(['false', '0'])('reusable guards keep string input %s truthy', async value => {
	const snapshot = reusableCargoSnapshot();
	snapshot.files['.github/workflows/cargo.yml'] = snapshot.files['.github/workflows/cargo.yml']?.replace(
		'    inputs:\n',
		`    inputs:\n      enabled: { type: string, default: '${value}' }\n`,
	).replace('  publish:\n', '  publish:\n    if: ${{ inputs.enabled }}\n')
		.replace('      - uses:', '      - if: ${{ inputs.enabled }}\n        uses:')
		.replace('      - run:', '      - if: ${{ inputs.enabled }}\n        run:') ?? '';
	const access = registeredCrates();
	access.newActionsSettingsReader = () =>
		githubActionsSettings(() => Effect.succeed({ name: 'available' }), 'example/tool');
	const plan = await checkedCargo(access, snapshot);
	expect(plan.publishingChecks?.filter(check => check.message.includes('secret registry_token is available')))
		.toHaveLength(2);
	expect(plan.publishingChecks?.filter(check => check.message.includes('id-token: write'))).toHaveLength(2);
	expect(plan.publishingChecks?.filter(check => check.message.includes('trusted publisher'))).toHaveLength(2);
});
