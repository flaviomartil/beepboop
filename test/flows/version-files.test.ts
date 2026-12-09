import { expect, spyOn, test } from 'bun:test';
import { Cause, Effect, Exit, Result } from 'effect';
import { TestClock } from 'effect/testing';
import { RE2JS } from 're2js';
import { discover } from '@/discovery/discover.ts';
import { applyVersionFiles } from '@/discovery/editing/version-files.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import { requireReady } from '@/domain/repository.ts';
import { versionFileSchema } from '@/domain/version-files.ts';
import { decodeSync, safeDecode } from '@/kernel/schema/structs.ts';
import { createReleasePreparation } from '@/release/domain/managed.ts';
import { planVersionFiles } from '@/release/domain/planning/editors.ts';
import { planRelease } from '@/release/domain/planning/managers.ts';
import { planReleaseSet } from '@/release/domain/planning/plan.ts';

const literal = { path: 'README.md', format: 'text', prefix: 'version="', suffix: '"' };
const pattern = { path: 'README.md', format: 'text', pattern: 'version="(?<version>[^"\\n]+)"' };

const changelogRule = decodeSync(versionFileSchema, { path: 'CHANGELOG.md', format: 'keep-a-changelog' });
const packageVersionRule = decodeSync(versionFileSchema, { path: 'package.json', format: 'json', key: ['version'] });
const comparison = 'https://github.com/octo/tool/compare/';
const changelog = [
	'# Changelog',
	'',
	'## [Unreleased]',
	'',
	'### Added',
	'',
	'- Add a new command.',
	'',
	'```markdown',
	'## [Unreleased]',
	'```',
	'',
	'## [1.0.0] - 2026-01-01',
	'',
	'- Initial release.',
	'',
	`[Unreleased]: ${comparison}tool-v1.0.0...HEAD`,
	'[1.0.0]: https://github.com/octo/tool/releases/tag/tool-v1.0.0',
	'',
].join('\r\n');

const rotatedChangelog = changelog
	.replace('## [Unreleased]', '## [Unreleased]\r\n\r\n## [1.1.0] - 2026-06-14')
	.replace(
		`[Unreleased]: ${comparison}tool-v1.0.0...HEAD`,
		[
			`[Unreleased]: ${comparison}tool-v1.1.0...HEAD`,
			`[1.1.0]: ${comparison}tool-v1.0.0...tool-v1.1.0`,
		].join('\r\n'),
	);

function planChangelog(content: string, version: string, currentVersion = '1.0.0') {
	const files = {
		'CHANGELOG.md': content,
		'package.json': `{"version":"${currentVersion}"}\n`,
		'README.md': `Install version="${currentVersion}".\n`,
	};
	return Effect.runPromise(
		Effect.gen(function*() {
			yield* TestClock.setTime(Date.parse('2026-06-15T00:30:00+02:00'));
			return yield* planVersionFiles(
				{
					repository: { id: 1, name: 'octo/tool', defaultBranch: 'main' },
					sha: 'a'.repeat(40),
					files,
					paths: Object.keys(files),
				},
				version,
				[
					changelogRule,
					packageVersionRule,
					decodeSync(versionFileSchema, pattern),
				],
			).pipe(Effect.result);
		}).pipe(Effect.provide(TestClock.layer())),
	);
}

test('one version plan dates the changelog in UTC and updates source version files', async () => {
	const result = await planChangelog(changelog, '1.1.0');
	expect(Result.isSuccess(result) && result.success.edits.map(edit => [edit.path, edit.after])).toEqual([
		['CHANGELOG.md', rotatedChangelog],
		['package.json', '{"version":"1.1.0"}\n'],
		['README.md', 'Install version="1.1.0".\n'],
	]);
});

test('a later plan for the prepared version leaves the changelog and its date alone', async () => {
	const prepared = await planChangelog(changelog, '1.1.0');
	if (Result.isFailure(prepared)) throw prepared.failure;
	const content = prepared.success.edits.find(edit => edit.path === 'CHANGELOG.md')?.after;
	if (!content) throw new Error('Expected changelog edit');
	const next = await planChangelog(content.replace('2026-06-14', '2026-06-17'), '1.1.0', '1.1.0');
	expect(Result.isSuccess(next) && next.success.edits).toEqual([]);
	const permalink = content.replace(
		`${comparison}tool-v1.0.0...tool-v1.1.0`,
		'https://github.com/octo/tool/releases/tag/tool-v1.1.0',
	);
	const withPermalink = await planChangelog(permalink, '1.1.0', '1.1.0');
	expect(Result.isSuccess(withPermalink) && withPermalink.success.edits).toEqual([]);
	const wrongRepository = await planChangelog(
		permalink.replace('octo/tool/releases/tag/tool-v1.1.0', 'octo/other/releases/tag/tool-v1.1.0'),
		'1.1.0',
		'1.1.0',
	);
	expect(Result.isFailure(wrongRepository) && wrongRepository.failure.problem.code).toBe('precondition');
});

test('version plans refuse an invalid or ambiguous changelog and older releases', async () => {
	for (const content of [
		changelog.replace('## [Unreleased]', '## In progress'),
		changelog.replace('tool-v1.0.0...HEAD', 'tool-v0.9.0...HEAD'),
		changelog.replace('tool-v1.0.0...HEAD', 'tool-v11.0.0...HEAD'),
		changelog.replace('tool-v1.0.0...HEAD', 'tool-v0.9.0...tool-v1.0.0...HEAD'),
		changelog + `[unreleased]: ${comparison}tool-v1.0.0...HEAD\r\n`,
	]) {
		const result = await planChangelog(content, '1.1.0');
		expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
	}
	const older = await planChangelog(changelog, '0.9.0');
	expect(Result.isFailure(older) && older.failure.problem.code).toBe('precondition');
});

test('version plans refuse to release an empty Unreleased section', async () => {
	const unreleasedNotes = changelog.slice(
		changelog.indexOf('## [Unreleased]') + '## [Unreleased]'.length,
		changelog.indexOf('## [1.0.0]'),
	);
	for (const notes of ['\r\n\r\n', '\r\n \t\r\n\r\n']) {
		const result = await planChangelog(changelog.replace(unreleasedNotes, notes), '1.1.0');
		expect(Result.isFailure(result) && result.failure.message).toBe('The Unreleased section has no notes to release');
	}
});

test('package and release set plans rotate the changelog with the manager version edits', async () => {
	const files = {
		'CHANGELOG.md': changelog,
		'package.json': '{"name":"tool","version":"1.0.0"}\n',
	};
	const snapshot = {
		repository: { id: 1, name: 'octo/tool', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: Object.keys(files),
	};
	const inventory = discover(snapshot, ['npm']);
	const plans = await Effect.runPromise(
		Effect.gen(function*() {
			yield* TestClock.setTime(Date.parse('2026-06-15T00:30:00+02:00'));
			return [
				yield* planRelease(snapshot, inventory, { version: '1.1.0' }, undefined, undefined, [changelogRule]),
				yield* planReleaseSet(
					snapshot,
					inventory,
					{ groups: [{ id: 'tool', packages: ['pkg:npm/tool'], version: '1.1.0' }] },
					undefined,
					[changelogRule],
				),
			];
		}).pipe(Effect.provide(TestClock.layer())),
	);
	for (const plan of plans) {
		expect(Object.fromEntries(plan.edits.map(edit => [edit.path, edit.after]))).toEqual({
			'CHANGELOG.md': rotatedChangelog,
			'package.json': '{"name":"tool","version":"1.1.0"}\n',
		});
	}
});

function pnpmVersionPreparation(options: {
	files?: Record<string, string>;
	paths?: string[];
	dependencyEdit?: boolean;
	workflow?: boolean;
} = {}) {
	const repository = { id: 1, name: 'octo/tool', defaultBranch: 'main' };
	const sha = 'a'.repeat(40);
	const files = {
		'package.json': '{"version":"1.0.0","dependencies":{"tool":"1.0.0"}}\n',
		'pnpm-lock.yaml': '',
		'pnpm-workspace.yaml': 'allowBuilds:\n  esbuild: true\n',
		'README.md': 'Install version="1.0.0".\n',
		'CHANGELOG.md': changelog,
		...(options.workflow
			? {
				'.github/workflows/prepare.yml': [
					'name: Prepare release',
					'on:',
					'  workflow_dispatch:',
					'    inputs:',
					'      beepboop_execution_id:',
					'        required: true',
					'        type: string',
					'jobs:',
					'  prepare:',
					'    runs-on: ubuntu-latest',
					'    steps:',
					'      - run: echo prepare',
				].join('\n'),
			}
			: {}),
		...options.files,
	};
	const rules = [
		packageVersionRule,
		decodeSync(versionFileSchema, pattern),
		changelogRule,
		...(options.dependencyEdit
			? [decodeSync(versionFileSchema, { path: 'package.json', format: 'json', key: ['dependencies', 'tool'] })]
			: []),
	];
	const configuration = decodeSync(configurationSchema, {
		streams: {
			main: options.workflow
				? { prepare: { strategy: 'managed', workflow: { file: 'prepare.yml' } } }
				: {},
		},
	});
	const snapshot = { repository, sha, files, paths: [...Object.keys(files), ...options.paths ?? []] };
	return Effect.gen(function*() {
		const ready = yield* requireReady({
			...repository,
			access: { kind: 'active' },
			sha,
			configuration,
			presetShas: {},
			inventory: discover(snapshot, ['workflow']),
			diagnostics: [],
			updatedAt: 0,
		});
		const plan = yield* planVersionFiles(snapshot, '1.1.0', rules);
		const execution = yield* createReleasePreparation(ready, 'main', plan);
		return { plan, execution };
	});
}

test('one pnpm package with only version metadata edits gets a managed version PR without a workflow', async () => {
	const { plan, execution } = await Effect.runPromise(pnpmVersionPreparation());
	expect(plan.requiresPreparation).toBe(false);
	expect(plan.lockfiles).toEqual(['pnpm-lock.yaml']);
	expect(plan.edits.map(edit => edit.path)).toEqual(['package.json', 'README.md', 'CHANGELOG.md']);
	expect(execution.managed?.plan).toEqual(plan);
});

test('dependency changes, workspaces, pnpm hooks, npmrc files and other lockfiles still need preparation', async () => {
	const cases: NonNullable<Parameters<typeof pnpmVersionPreparation>[0]>[] = [
		{ dependencyEdit: true },
		{ files: { 'pnpm-workspace.yaml': 'packages: [packages/*]\n' } },
		{ paths: ['packages/member/package.json'] },
		{ paths: ['.pnpmfile.cjs'] },
		{ paths: ['.npmrc'] },
		{ files: { 'pnpm-workspace.yaml': 'pnpmfile: ./hooks.cjs\n' } },
		{ files: { 'package-lock.json': '' } },
	];
	for (const options of cases) {
		const result = await Effect.runPromise(pnpmVersionPreparation(options).pipe(Effect.result));
		expect(Result.isFailure(result) && result.failure.message).toMatch(/Lockfiles need regenerating/);
	}
	const { plan, execution } = await Effect.runPromise(
		pnpmVersionPreparation({ dependencyEdit: true, workflow: true }),
	);
	expect(plan.requiresPreparation).toBe(true);
	expect(execution.managed).toBeUndefined();
	expect(execution.plan).toEqual(plan);
});

test('adversarial version patterns finish within an externally enforced deadline', () => {
	const child = Bun.spawnSync([
		process.execPath,
		'-e',
		`
		import { textVersionPattern } from './packages/domain/src/version-files.ts';
		import { Result } from 'effect';
		for (const expression of ['(?<version>(a+)+)$', '(?<version>(a|aa)+)$']) {
			const compiled = textVersionPattern(expression);
			if (Result.isFailure(compiled)) throw new Error('Expected supported pattern');
			if (compiled.success.matcher('a'.repeat(100_000) + '!').find()) throw new Error('Unexpected match');
		}
	`,
	], { cwd: new URL('../..', import.meta.url).pathname, timeout: 5000, killSignal: 'SIGKILL' });
	expect(child.exitedDueToTimeout).not.toBe(true);
	expect({ code: child.exitCode, error: child.stderr.toString() }).toEqual({ code: 0, error: '' });
});

test('pattern replacement preserves UTF-16 offsets around astral Unicode characters', async () => {
	const source = '😀 version="1.0.0" 🦀\n𐐀 version="1.0.0"';
	const { result, content } = await update(source, [pattern]);
	expect(Result.isSuccess(result)).toBe(true);
	expect(content).toBe('😀 version="1.1.0" 🦀\n𐐀 version="1.1.0"');
});

async function update(original: string, rules: unknown[], current = original) {
	const files = { 'README.md': current };
	const result = await Effect.runPromise(
		applyVersionFiles(
			{
				repository: { id: 1, name: 'octo/tool', defaultBranch: 'main' },
				sha: 'a'.repeat(40),
				files: { 'README.md': original },
				paths: ['README.md'],
			},
			files,
			rules.map(rule => decodeSync(versionFileSchema, rule)),
			{ release: '1.1.0' },
		).pipe(Effect.result),
	);
	return { result, content: files['README.md'] };
}

test('one literal text rule updates every selected version and preserves surrounding text', async () => {
	const original = 'Current version="1.0.0".\r\nInstall version="1.0.0"; dependency="9.0.0".\r\n';
	const { result, content } = await update(original, [literal]);
	expect(Result.isSuccess(result)).toBe(true);
	expect(content).toBe('Current version="1.1.0".\r\nInstall version="1.1.0"; dependency="9.0.0".\r\n');
});

test('a pattern updates version captures across varied README formatting', async () => {
	const original = [
		'```toml',
		'fujo = "1.0.0"',
		"fujo     = '1.0.0' # aligned example",
		'fujo={ default-features = false, version = "1.0.0" }',
		'fujo = { version = "1.0.0", default-features = false }',
		'other = "7.0.0"',
		'```',
	].join('\n');
	const rule = {
		path: 'README.md',
		format: 'text',
		pattern: '^fujo[ \\t]*=[ \\t]*(?:\\{[^\\n}]*?\\bversion[ \\t]*=[ \\t]*)?["\'](?<version>[^"\'\\n]+)["\']',
	};
	const { result, content } = await update(original, [rule]);
	expect(Result.isSuccess(result)).toBe(true);
	expect(content).toBe(original.replaceAll('1.0.0', '1.1.0'));
});

test('patterns select repeated versions in plain prose without dependency syntax', async () => {
	const original = 'Current release: v1.0.0\nDownload tool-v1.0.0.tar.gz\nDependency 8.0.0\n';
	const { result, content } = await update(original, [{
		path: 'README.md',
		format: 'text',
		pattern: '(?:release: v|tool-v)(?<version>\\d+\\.\\d+\\.\\d+)',
	}]);
	expect(Result.isSuccess(result)).toBe(true);
	expect(content).toBe('Current release: v1.1.0\nDownload tool-v1.1.0.tar.gz\nDependency 8.0.0\n');
});

for (const rule of [literal, pattern]) {
	test(`${'pattern' in rule ? 'pattern' : 'literal'} rules reject conflicts in later occurrences`, async () => {
		const original = 'version="1.0.0"\nversion="1.0.0"\n';
		const current = 'version="1.1.0"\nversion="2.0.0"\n';
		const { result, content } = await update(original, [rule], current);
		expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
		expect(content).toBe(current);
	});

	test(`${'pattern' in rule ? 'pattern' : 'literal'} rules compose old and already updated occurrences`, async () => {
		const original = 'version="1.0.0"\nversion="1.0.0"\n';
		const { result, content } = await update(original, [rule], 'version="1.0.0"\nversion="1.1.0"\n');
		expect(Result.isSuccess(result)).toBe(true);
		expect(content).toBe('version="1.1.0"\nversion="1.1.0"\n');
	});

	test(`${'pattern' in rule ? 'pattern' : 'literal'} rules reject changed occurrence counts`, async () => {
		for (const current of ['version="1.0.0"\n', 'version="1.0.0"\nversion="1.0.0"\nversion="1.0.0"\n']) {
			const { result, content } = await update('version="1.0.0"\nversion="1.0.0"\n', [rule], current);
			expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
			expect(content).toBe(current);
		}
	});

	test(`${'pattern' in rule ? 'pattern' : 'literal'} rules fail when no occurrence matches`, async () => {
		const original = 'No version here.\n';
		const { result, content } = await update(original, [rule]);
		expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
		expect(content).toBe(original);
	});

	test(`${'pattern' in rule ? 'pattern' : 'literal'} replacements treat dollar expressions literally`, async () => {
		const { result, content } = await update('version="1.0.0"\nversion="1.0.0"', [{
			...rule,
			template: '{version}-$&-$$-$1',
		}]);
		expect(Result.isSuccess(result)).toBe(true);
		expect(content).toBe('version="1.1.0-$&-$$-$1"\nversion="1.1.0-$&-$$-$1"');
	});

	test(`${'pattern' in rule ? 'pattern' : 'literal'} rules reject duplicate selectors`, async () => {
		const { result } = await update('version="1.0.0"', [rule, rule]);
		expect(Result.isFailure(result) && result.failure.message).toContain('Duplicate version field');
	});
}

test('literal rules reject a missing suffix in any occurrence without changing the file', async () => {
	for (const original of ['version="1.0.0"\nversion="unfinished', 'version="1.0.0\nversion="1.0.0"\n']) {
		const { result, content } = await update(original, [literal]);
		expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
		expect(content).toBe(original);
	}
});

test('patterns reject missing, empty, unmatched and overlapping version captures', async () => {
	for (
		const [source, expression] of [
			['1.0.0', '1\\.0\\.0'],
			['version=', 'version=(?<version>)'],
			['other', '(?<version>1\\.0\\.0)?other'],
		] as const
	) {
		const { result, content } = await update(source, [{ path: 'README.md', format: 'text', pattern: expression }]);
		expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
		expect(content).toBe(source);
	}
});

test('configuration rejects invalid regex syntax and mixed text selectors', () => {
	for (const rule of [
		{ ...pattern, pattern: '(' },
		{ ...pattern, pattern: '' },
		{ ...pattern, pattern: '(?=(?<version>aa))' },
		{ ...pattern, pattern: '(?<version>a)\\1' },
		{ ...pattern, pattern: 'a'.repeat(4097) },
		{ ...literal, pattern: pattern.pattern },
	]) expect(safeDecode(versionFileSchema, rule).success).toBe(false);
});

function patternEdit(expression: string) {
	const original = 'version="1.0.0"\nversion="1.0.0"\n';
	const files = { 'README.md': original };
	const effect = applyVersionFiles(
		{
			repository: { id: 1, name: 'octo/tool', defaultBranch: 'main' },
			sha: 'a'.repeat(40),
			files: { ...files },
			paths: ['README.md'],
		},
		files,
		[{ path: 'README.md', format: 'text', pattern: expression, template: '{version}' }],
		{ release: '1.1.0' },
	);
	return { effect, files, original };
}

test('invalid regex syntax remains a recoverable failure when applying a rule directly', () => {
	const { effect, files, original } = patternEdit('(');
	const result = Effect.runSync(Effect.result(effect));
	expect(Result.isFailure(result) && result.failure.problem.code).toBe('precondition');
	expect(Result.isFailure(result) && result.failure.message).toBe('Invalid text version pattern');
	expect(files['README.md']).toBe(original);
});

test('unexpected scanner exceptions remain defects and leave the file unchanged', () => {
	for (const bug of [new Error('scanner defect'), new SyntaxError('unexpected scanner syntax failure')]) {
		const { effect, files, original } = patternEdit(pattern.pattern);
		const scanner = spyOn(RE2JS.prototype, 'matcher').mockImplementation(() => {
			throw bug;
		});
		let exit: Exit.Exit<void, unknown>;
		try {
			exit = Effect.runSyncExit(effect);
		} finally {
			scanner.mockRestore();
		}
		expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
		expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toBe(bug);
		expect(files['README.md']).toBe(original);
	}
});
