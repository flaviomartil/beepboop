import type { FakeGitHub, Repository } from '@root/test/support/github.ts';
import { Effect, Schema, Struct } from 'effect';
import type { PublishWhen } from '@/domain/setup-terms.ts';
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

export function dispatchedPublishWorkflow(name: string, stream: string, step: string, steps: string): string {
	return `name: ${name}
run-name: \${{ inputs.beepboop_title || github.workflow }}
on:
  workflow_dispatch:
    inputs:
      beepboop_execution_id:
        required: true
        type: string
      beepboop_title:
        required: false
        type: string
permissions: { contents: read, id-token: write }
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: kjanat/beepboop/actions/begin@actions
        id: ${step}
        with:
          execution-id: \${{ inputs.beepboop_execution_id }}
          stream: ${stream}
          operation: release
${steps}`;
}

export const publishWorkflow = dispatchedPublishWorkflow(
	'Publish',
	'main',
	'begin',
	`      - run: npm publish
      - uses: kjanat/beepboop/actions/report@actions
        with:
          execution-id: \${{ steps.begin.outputs.execution-id }}
          publications: '[{"id":"pkg:npm/widget","manager":"npm","name":"widget","version":"\${{ fromJSON(steps.begin.outputs.context).version }}","outcome":"succeeded"}]'
`,
);

export function workflowJob(on: string, steps: string, job = ''): string {
	return `on: ${on}\njobs:\n  publish:\n    runs-on: ubuntu-latest\n${job}    steps:\n${steps}`;
}

export function runWorkflow(on: string, ...runs: string[]): string {
	return workflowJob(on, runs.map(run => `      - run: ${run}\n`).join(''));
}

export const ciWorkflow = `name: CI
on:
  push: { branches: [main] }
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`;

export interface WidgetOptions {
	publishWhen?: PublishWhen;
	configured?: boolean;
	version?: string;
}

export function jsonFile(value: unknown, indent: 2 | '\t' = 2): string {
	return `${JSON.stringify(value, null, indent)}\n`;
}

export const npmMetadata = {
	description: 'A test package',
	license: 'MIT',
	repository: 'https://github.com/octo/example',
};
export const crateMetadata =
	'description = "A test crate"\nlicense-file = "../../LICENSE"\nrepository = "https://github.com/octo/example"\nreadme = "../../README.md"\n';
export const licenseText = 'MIT License\n';
export const pythonMetadata =
	'readme = { text = "A test project", content-type = "text/plain" }\nlicense = "MIT"\nurls = { Repository = "https://github.com/octo/example" }\n';

export function npmManifest(name: string, version: string, fields: Record<string, unknown> = {}): string {
	return jsonFile({ name, version, ...npmMetadata, ...fields });
}

export function widgetConfiguration(publishWhen: PublishWhen = 'approved-in-beepboop'): string {
	return jsonFile({
		$schema: 'https://beepboop.kjanat.dev/schema/v1.json',
		managers: ['npm', 'workflow'],
		streams: {
			main: {
				packages: ['pkg:npm/widget'],
				mustPublish: ['pkg:npm/widget'],
				credentials: ['npm-token'],
				prepare: { strategy: 'managed' },
				release: {
					publishWhen,
					workflow: { file: 'publish.yml', publications: ['pkg:npm/widget'] },
				},
			},
		},
	}, '\t');
}

const releasedConfiguration = looseStruct({
	streams: looseStruct({ main: looseStruct({ release: looseStruct({ workflow: looseStruct({}) }) }) }),
});

export function editableConfiguration() {
	return decodeSync(releasedConfiguration, JSON.parse(widgetConfiguration()));
}

export function widget(github: FakeGitHub, options: WidgetOptions = {}): Repository {
	const files: Record<string, string> = {
		'package.json': npmManifest('widget', options.version ?? '1.0.0'),
		'README.md': '# widget\n',
		LICENSE: licenseText,
		'.github/workflows/publish.yml': publishWorkflow,
		'.github/workflows/ci.yml': ciWorkflow,
	};
	if (options.configured !== false) files['.github/beepboop.json'] = widgetConfiguration(options.publishWhen);
	const repository = github.create('octo/widget', files);
	passChecks(repository, github.head(repository));
	return repository;
}

export function passChecks(repository: Repository, sha: string): void {
	repository.checks.set(sha, [{ name: 'test', status: 'completed', conclusion: 'success', runId: 1 }]);
}

export const pluginReleaseWorkflow = `name: Release
on:
  push: { tags: ['v*'] }
permissions: { contents: write }
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: cargo build --release --target wasm32-unknown-unknown
      - run: gh release create "$GITHUB_REF_NAME" plugin.wasm schema.json
`;

export function plugin(github: FakeGitHub): Repository {
	const repository = github.create('octo/plugin', {
		'Cargo.toml': '[package]\nname = "plugin"\nversion = "0.1.0"\npublish = false\n',
		'.github/workflows/release.yml': pluginReleaseWorkflow,
	});
	passChecks(repository, github.head(repository));
	return repository;
}
