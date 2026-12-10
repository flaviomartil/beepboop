import { describe, expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { eachDirectory } from '@root/test/support/directories.ts';
import { Cause, Effect, Exit } from 'effect';
import { boundariesCommand, checkBoundaries, describe as describeViolation } from '@/tooling/workspace/boundaries.ts';
import { codeMask, references } from '@/tooling/workspace/modules.ts';
import { move, moveCommand, undo, verify } from '@/tooling/workspace/move.ts';

let root = '';
eachDirectory('beepboop-workspace-', directory => {
	root = directory;
});

const tsconfig = `{
\t"compilerOptions": {
\t\t"paths": {
\t\t\t"@/*": ["./src/*"],
\t\t\t"@root/*": ["./*"]
\t\t},
\t\t"strict": true
\t}
}
`;
const kernelAlias = '"@root/*": ["./*"],\n\t\t\t"@/kernel/*": ["./packages/kernel/src/*"]';
const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false'];

function git(...args: string[]): string {
	const result = Bun.spawnSync(['git', ...identity, ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
	if (result.exitCode !== 0) throw new Error(result.stderr.toString());
	return result.stdout.toString();
}

function write(path: string, text: string): void {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), text);
}

function repository(files: Record<string, string>): void {
	for (const [path, text] of Object.entries({ 'tsconfig.json': tsconfig, ...files })) write(path, text);
	git('init', '-q');
	git('add', '-A');
	git('commit', '-qm', 'fixture');
}

function read(path: string): string {
	return readFileSync(join(root, path), 'utf8');
}

async function refusal<A>(effect: Effect.Effect<A, unknown>): Promise<string> {
	const exit = await Effect.runPromiseExit(effect);
	return Exit.isFailure(exit) ? Cause.pretty(exit.cause) : 'succeeded';
}

describe('module references', () => {
	test('only imports in code count, never text inside strings, comments, templates or regexes', () => {
		const source = [
			"import a from './a';",
			'const fixture = "import { d } from \'./a\';";',
			"// moved from './a'",
			"/* import './a' */",
			"const pattern = /from '.\\/a'/;",
			"const template = `${import('./b')} import './a'`;",
			"export * from './c';",
			"import d = require('./d');",
			"await import(/* lazy */ './e');",
			"mock.module('./f', () => ({}));",
			"import /* why */ './g';",
			"import { h } from /* why */ './h';",
			"const i = import( // lazy\n './i');",
			"const j = require /* cjs */ ('./j');",
		].join('\n');

		expect(references('x.ts', source).map(reference => reference.specifier)).toEqual([
			'./a',
			'./b',
			'./c',
			'./d',
			'./e',
			'./f',
			'./g',
			'./h',
			'./i',
			'./j',
		]);
	});

	test('JSX text and attributes are never imports, while expressions inside JSX and type parameters stay code', () => {
		const source = [
			'const f = <T,>(x: T) => x;',
			'const g = <T extends object>(x: T) => x;',
			"const v = <div title=\"from './no'\" data={{ a: 1 }}>Don't import './no' {on && <b>{import('./c')}</b>}<br/></div>;",
			"const w = <>from './fragment'</>;",
			"import d from './d';",
		].join('\n');

		expect(references('view.tsx', source).map(reference => reference.specifier)).toEqual(['./c', './d']);
		expect(references('view.jsx', "export default <p>from './a'</p>;\nimport b from './b';\n").map(r => r.specifier))
			.toEqual(['./b']);
	});

	test('comment openers inside strings never hide later imports', () => {
		const source = `import './first';\n${"const s = 'from /*';\n".repeat(3000)}import './last';\n`;

		expect(references('x.ts', source).map(reference => reference.specifier)).toEqual(['./first', './last']);
	});

	test('a shebang line is neither code nor an import, with or without a following line', () => {
		expect(references('cli.ts', "#!/usr/bin/env bun\nimport { a } from './a';\n").map(r => r.specifier)).toEqual([
			'./a',
		]);
		expect([...codeMask('#!/usr/bin/env bun')]).toEqual(Array.from({ length: 18 }, () => 0));
	});

	test('a division is code and the template expression after it is still scanned', () => {
		const source = "const half = total / 2; const path = `${import('./x')}`;";
		const mask = codeMask(source);

		expect(mask[source.indexOf('2')]).toBe(1);
		expect(references('x.ts', source).map(reference => reference.specifier)).toEqual(['./x']);
	});

	test('postfix operators, keyword-named properties, line-broken identifiers and statement headers keep the lexer in step', () => {
		const prefixes = [
			'const h = i++ / 2 + `/`;',
			'const h = i-- / 2 + `/`;',
			'const b = a\nreturn /`/.test(b);',
			'for (const m of /`/g.exec(s) ?? []) {}',
			'async function f() { return await /`/.exec(s); }',
			'if (x) /`/.test(y);',
			'const n = obj.in / 2 + `/`;',
			'const ratio = value! / 2 + `/`;',
		];

		for (const prefix of prefixes) {
			expect([prefix, references('x.ts', `${prefix}\nimport('./a');\n`).map(r => r.specifier)]).toEqual([prefix, [
				'./a',
			]]);
		}
	});

	test('Astro files contribute frontmatter, inline script imports and script sources', () => {
		const source = [
			'---',
			"import Card from '@/Card.astro';",
			'---',
			"<p>import nothing from './text';</p>",
			'<script src="@/app.ts"></script>',
			"<script>import { run } from './inline.ts';</script>",
		].join('\n');

		expect(references('Page.astro', source).map(reference => reference.specifier)).toEqual([
			'@/Card.astro',
			'@/app.ts',
			'./inline.ts',
		]);
	});
});

describe('move', () => {
	test('a moved module keeps every importer, relative neighbour and tsconfig alias working', async () => {
		repository({
			'src/distinct.ts': "import { other } from './other';\nexport const distinct = other;\n",
			'src/other.ts': 'export const other = 1;\n',
			'src/uses.ts': "import { distinct } from '@/distinct';\nimport type { distinct as D } from '@/distinct.ts';\n",
			'src/nested/near.ts': "export { distinct } from '../distinct.ts';\nconst lazy = import('../distinct');\n",
			'src/Page.astro':
				'---\nimport { distinct } from \'@/distinct.ts\';\n---\n<script src="@/distinct.ts"></script>\n',
			'test/mocked.test.ts': "mock.module('@/distinct.ts', () => ({}));\nimport '@root/src/distinct.ts';\n",
			'docs/notes.md': 'See src/distinct.ts.\n',
			'test/fixtures/copy.ts': "import { distinct } from '@/distinct';\n",
		});
		const report = await Effect.runPromise(
			move(root, [['./src/distinct.ts', './packages/kernel/src/collections/distinct.ts']]),
		);

		expect(report).toEqual({
			moved: 1,
			rewritten: 10,
			files: 6,
			addedAliases: ['@/kernel/*'],
			mentions: ['docs/notes.md:1:See src/distinct.ts.'],
			review: [],
		});
		expect(read('packages/kernel/src/collections/distinct.ts')).toBe(
			"import { other } from '@/other.ts';\nexport const distinct = other;\n",
		);
		expect(read('src/uses.ts')).toBe(
			"import { distinct } from '@/kernel/collections/distinct.ts';\nimport type { distinct as D } from '@/kernel/collections/distinct.ts';\n",
		);
		expect(read('src/nested/near.ts')).toBe(
			"export { distinct } from '@/kernel/collections/distinct.ts';\nconst lazy = import('@/kernel/collections/distinct.ts');\n",
		);
		expect(read('src/Page.astro')).toBe(
			'---\nimport { distinct } from \'@/kernel/collections/distinct.ts\';\n---\n<script src="@/kernel/collections/distinct.ts"></script>\n',
		);
		expect(read('test/mocked.test.ts')).toBe(
			"mock.module('@/kernel/collections/distinct.ts', () => ({}));\nimport '@/kernel/collections/distinct.ts';\n",
		);
		expect(read('test/fixtures/copy.ts')).toBe("import { distinct } from '@/kernel/collections/distinct.ts';\n");
		expect(read('tsconfig.json')).toBe(tsconfig.replace('"@root/*": ["./*"]', kernelAlias));
		expect(git('status', '--short')).toBe(
			'RM src/distinct.ts -> packages/kernel/src/collections/distinct.ts\n M src/Page.astro\n M src/nested/near.ts\n M src/uses.ts\n M test/fixtures/copy.ts\n M test/mocked.test.ts\n M tsconfig.json\n',
		);
	});

	test('a directory moves file by file, keeps its internal relative imports and reuses the alias', async () => {
		repository({
			'tsconfig.json': tsconfig.replace('"@root/*": ["./*"]', kernelAlias),
			'packages/kernel/src/a.ts': 'export const a = 1;\n',
			'src/words/json.ts': "import { a } from '@/kernel/a.ts';\nexport { a };\n",
			'src/words/listing.ts': "export { a } from './json.ts';\n",
			'src/uses.ts': "import { a } from '@/words/listing';\n",
		});
		const report = await Effect.runPromise(move(root, [['src/words/', 'packages/kernel/src/words']]));

		expect(report).toEqual({ moved: 2, rewritten: 1, files: 1, addedAliases: [], mentions: [], review: [] });
		expect(read('tsconfig.json')).toBe(tsconfig.replace('"@root/*": ["./*"]', kernelAlias));
		expect(read('packages/kernel/src/words/json.ts')).toBe("import { a } from '@/kernel/a.ts';\nexport { a };\n");
		expect(read('packages/kernel/src/words/listing.ts')).toBe("export { a } from './json.ts';\n");
		expect(read('src/uses.ts')).toBe("import { a } from '@/kernel/words/listing.ts';\n");
	});

	test('a new package alias that would shadow an unmoved legacy folder falls back to a specifier that still works', async () => {
		repository({
			'src/distinct.ts': 'export const distinct = 1;\n',
			'src/kernel/foo.ts': 'export const f = 1;\n',
			'src/uses.ts': "import { f } from '@/kernel/foo';\nimport { distinct } from '@/distinct';\n",
		});
		await Effect.runPromise(move(root, [['src/distinct.ts', 'packages/kernel/src/distinct.ts']]));

		expect(read('src/uses.ts')).toBe(
			"import { f } from '@root/src/kernel/foo.ts';\nimport { distinct } from '@/kernel/distinct.ts';\n",
		);
	});

	test('JavaScript extensions, query suffixes, require, parent index imports and export star all follow the move', async () => {
		repository({
			'src/lib/index.ts': 'export const lib = 1;\n',
			'src/lib/raw.css': 'a {}\n',
			'src/lib/inner/use.ts': "import { lib } from '..';\nexport * from '../index.js';\n",
			'src/app.ts': "import l = require('./lib');\nimport css from './lib/raw.css?raw';\n",
		});
		await Effect.runPromise(move(root, [['src/lib', 'packages/kernel/src/lib']]));

		expect(read('packages/kernel/src/lib/inner/use.ts')).toBe(
			"import { lib } from '..';\nexport * from '../index.js';\n",
		);
		expect(read('src/app.ts')).toBe(
			"import l = require('@/kernel/lib/index.ts');\nimport css from '@/kernel/lib/raw.css?raw';\n",
		);
	});

	test('an executable script with a shebang has its imports rewritten and verified', async () => {
		repository({
			'src/a.ts': 'export const a = 1;\n',
			'scripts/run.ts': "#!/usr/bin/env bun\nimport { a } from '@/a';\nimport { b } from './b.ts';\n",
			'scripts/b.ts': 'export const b = 1;\n',
		});
		await Effect.runPromise(move(root, [['src/a.ts', 'packages/kernel/src/a.ts']]));

		expect(read('scripts/run.ts')).toBe(
			"#!/usr/bin/env bun\nimport { a } from '@/kernel/a.ts';\nimport { b } from './b.ts';\n",
		);
	});

	test('import.meta paths in moved files and paths that name moved files are rewritten', async () => {
		repository({
			'schemas/v1.json': '{}\n',
			'src/tooling/build.ts': [
				"const root = resolve(import.meta.dir, '../..');",
				"const schema = new URL('../../schemas/v1.json', import.meta.url).pathname;",
				'console.log(import.meta.url);',
			].join('\n'),
			'src/components/Executions.astro': '<p>runs</p>\n',
			'src/components/Overview.astro': '<p>overview</p>\n',
			'test/flows/runs.test.ts': [
				"const runs = join(import.meta.dir, '../../src/components/Executions.astro');",
				'const any = (name: string) => join(import.meta.dir, `../../src/components/${name}.astro`);',
				'const output = `${import.meta.dir}/prepared.json`;',
			].join('\n'),
		});
		const report = await Effect.runPromise(
			move(root, [['src/tooling', 'packages/tooling/src'], ['src/components', 'packages/ui/src/components']]),
		);

		expect(read('packages/tooling/src/build.ts')).toBe([
			"const root = resolve(import.meta.dir, '../../..');",
			"const schema = new URL('../../../schemas/v1.json', import.meta.url).pathname;",
			'console.log(import.meta.url);',
		].join('\n'));
		expect(read('test/flows/runs.test.ts')).toBe([
			"const runs = join(import.meta.dir, '../../packages/ui/src/components/Executions.astro');",
			'const any = (name: string) => join(import.meta.dir, `../../packages/ui/src/components/${name}.astro`);',
			'const output = `${import.meta.dir}/prepared.json`;',
		].join('\n'));
		expect(report.review).toEqual([
			'packages/tooling/src/build.ts:3 uses import.meta in a way the move cannot rewrite',
		]);
	});

	test('a dynamic path into a directory whose files scatter moves the files and asks for a review', async () => {
		repository({
			'src/components/Executions.astro': '<p>runs</p>\n',
			'src/components/Overview.astro': '<p>overview</p>\n',
			'test/flows/runs.test.ts':
				'const any = (name: string) => join(import.meta.dir, `../../src/components/${name}.astro`);\n',
		});
		const report = await Effect.runPromise(
			move(root, [['src/components/Executions.astro', 'packages/ui/src/Runs.astro']]),
		);

		expect(report.review).toEqual([
			'test/flows/runs.test.ts:1 ../../src/components/ names files that move to different places',
		]);
		expect(read('test/flows/runs.test.ts')).toBe(
			'const any = (name: string) => join(import.meta.dir, `../../src/components/${name}.astro`);\n',
		);
	});

	test('a moved file keeps reaching untracked, generated and out-of-repo paths at their old location', async () => {
		repository({
			'.gitignore': 'dist/\nsrc/tooling/generated.ts\n',
			'src/env.d.ts': 'declare const env: string;\n',
			'src/tooling/build.ts': [
				"import type { Env } from '../env';",
				"import { built } from './generated.ts';",
				"const cli = join(import.meta.dir, '../../dist/cli.js');",
				"const local = new URL('../../wrangler.local.jsonc', import.meta.url);",
				"const sibling = join(import.meta.dir, '../../../sibling-repo/config.ts');",
				'const data = `${import.meta.dir}/../../data/v.json`;',
				"const parts = join(import.meta.dir, '..', '..', 'dist', 'cli.js');",
			].join('\n'),
		});
		const report = await Effect.runPromise(move(root, [['src/tooling', 'packages/tooling/src']]));

		expect(read('packages/tooling/src/build.ts')).toBe([
			"import type { Env } from '@/env';",
			"import { built } from '../../../src/tooling/generated.ts';",
			"const cli = join(import.meta.dir, '../../../dist/cli.js');",
			"const local = new URL('../../../wrangler.local.jsonc', import.meta.url);",
			"const sibling = join(import.meta.dir, '../../../../sibling-repo/config.ts');",
			'const data = `${import.meta.dir}/../../../data/v.json`;',
			"const parts = join(import.meta.dir, '../../../dist/cli.js');",
		].join('\n'));
		expect(report.review).toEqual([]);
	});

	test('a tracked file deleted from the worktree refuses the move before anything changes', async () => {
		repository({
			'src/lib/a.ts': 'export const a = 1;\n',
			'src/lib/data.json': '{}\n',
			'src/use.ts': "import { a } from './lib/a';\n",
		});
		rmSync(join(root, 'src/lib/data.json'));

		expect(await refusal(move(root, [['src/lib', 'packages/kernel/src/lib']]))).toContain(
			'src/lib/data.json is tracked but missing from the worktree',
		);
		expect(git('status', '--short')).toBe(' D src/lib/data.json\n');
		expect(read('tsconfig.json')).toBe(tsconfig);
	});

	test('require.resolve and import.meta.resolve follow the move like imports', async () => {
		repository({
			'src/a.ts': 'export const a = 1;\n',
			'src/lib/use.ts': "const path = require.resolve('../a.ts');\nconst url = import.meta.resolve('../a.ts');\n",
		});
		await Effect.runPromise(move(root, [['src/lib', 'packages/kernel/src/lib']]));

		expect(read('packages/kernel/src/lib/use.ts')).toBe(
			"const path = require.resolve('@/a.ts');\nconst url = import.meta.resolve('@/a.ts');\n",
		);
	});

	test('verification also checks import-shaped text the lexer treats as data', async () => {
		const layout = {
			aliases: [{ pattern: '@/*', targets: ['./src/*'] }],
			files: new Set(['src/a.ts', 'src/b.ts']),
			workspaces: [],
		};
		const moved = { aliases: layout.aliases, files: new Set(['packages/k/src/b.ts', 'src/a.ts']), workspaces: [] };
		const plan = { files: new Map([['src/b.ts', 'packages/k/src/b.ts']]), directories: [] };
		const source = 'const text = "import { a } from \'./a.ts\'";\n';

		expect(await Effect.runPromise(verify('src/b.ts', 'packages/k/src/b.ts', source, source, layout, moved, plan)))
			.toEqual(['src/b.ts: the move would break ./a.ts']);
	});

	test('a missing source, a repeated or occupied target, an untracked file in the way and a file parent each refuse before anything moves', async () => {
		repository({
			'src/a.ts': 'export const a = 1;\n',
			'src/b.ts': 'export const b = 1;\n',
			'src/c.ts': "import './a';\n",
		});
		write('packages/k/src/b.ts', 'leftover\n');
		write('packages/file', 'not a directory\n');

		expect(await refusal(move(root, [['src/nope.ts', 'packages/kernel/src/nope.ts']]))).toContain(
			'Not a tracked file or directory: src/nope.ts',
		);
		expect(await refusal(move(root, [['src/a.ts', 'src/b.ts']]))).toContain(
			'Move target already exists or repeats: src/b.ts',
		);
		expect(await refusal(move(root, [['src/a.ts', 'packages/x.ts'], ['src/b.ts', 'packages/x.ts']]))).toContain(
			'Move target already exists or repeats: packages/x.ts',
		);
		const blocked = await refusal(move(root, [
			['src/a.ts', 'packages/k/src/a.ts'],
			['src/b.ts', 'packages/k/src/b.ts'],
			['src/c.ts', 'packages/file/c.ts'],
		]));
		expect(blocked).toContain('packages/k/src/b.ts already exists on disk');
		expect(blocked).toContain('packages/file/c.ts would sit under the file packages/file');
		expect(git('status', '--short')).toBe('?? packages/\n');
		expect(read('src/c.ts')).toBe("import './a';\n");
	});

	test('a tsconfig without paths entries refuses to take a package alias', async () => {
		repository({
			'tsconfig.json': '{ "compilerOptions": { "paths": {} } }\n',
			'src/a.ts': 'export const a = 1;\n',
		});

		expect(await refusal(move(root, [['src/a.ts', 'packages/kernel/src/a.ts']]))).toContain(
			'tsconfig.json has no compilerOptions.paths entries',
		);
		expect(git('status', '--short')).toBe('');
	});

	test('absolute URLs and absolute resolve arguments stay untouched when their file moves', async () => {
		repository({
			'src/lib/use.ts': [
				"const api = new URL('https://example.invalid/x', import.meta.url);",
				"const root = new URL('/etc/hosts', import.meta.url);",
				"const hosts = resolve(import.meta.dir, '/etc/hosts');",
			].join('\n'),
		});
		await Effect.runPromise(move(root, [['src/lib', 'packages/kernel/src/lib']]));

		expect(read('packages/kernel/src/lib/use.ts')).toBe([
			"const api = new URL('https://example.invalid/x', import.meta.url);",
			"const root = new URL('/etc/hosts', import.meta.url);",
			"const hosts = resolve(import.meta.dir, '/etc/hosts');",
		].join('\n'));
	});

	test('a target under another planned file target, an alias name already taken and a target outside the repository refuse', async () => {
		repository({
			'tsconfig.json': tsconfig.replace(
				'"@root/*": ["./*"]',
				'"@root/*": ["./*"],\n\t\t\t"@/kernel/*": ["./src/kernel/*"]',
			),
			'src/a.ts': 'export const a = 1;\n',
			'src/b.ts': 'export const b = 1;\n',
		});

		expect(await refusal(move(root, [['src/a.ts', 'out/file'], ['src/b.ts', 'out/file/b.ts']]))).toContain(
			'out/file/b.ts would sit under the planned file out/file',
		);
		expect(await refusal(move(root, [['src/a.ts', 'packages/kernel/src/a.ts']]))).toContain(
			'tsconfig.json already maps @/kernel/* to ./src/kernel/*',
		);
		expect(await refusal(move(root, [['src/a.ts', '../elsewhere/a.ts']]))).toContain(
			'Move target leaves the repository: ../elsewhere/a.ts',
		);
		expect(git('status', '--short')).toBe('');
	});

	test('a directory moved to the repository root lands at the root', async () => {
		repository({ 'src/lib/a.ts': 'export const a = 1;\n', 'src/use.ts': "import { a } from './lib/a.ts';\n" });
		await Effect.runPromise(move(root, [['src/lib', '.']]));

		expect(read('a.ts')).toBe('export const a = 1;\n');
		expect(read('src/use.ts')).toBe("import { a } from '@root/a.ts';\n");
	});

	test('an extensionless import of a JavaScript file follows its move', async () => {
		repository({ 'src/a.js': 'export const a = 1;\n', 'src/use.ts': "import { a } from './a';\n" });
		await Effect.runPromise(move(root, [['src/a.js', 'packages/kernel/src/a.js']]));

		expect(read('src/use.ts')).toBe("import { a } from '@/kernel/a.js';\n");
	});

	test('a directory move with a per-file override asks for a review of dynamic paths into it', async () => {
		repository({
			'src/widgets/a.ts': 'export const a = 1;\n',
			'src/widgets/b.ts': 'export const b = 1;\n',
			'test/load.ts': 'const load = (name: string) => import(join(import.meta.dir, `../src/widgets/${name}.ts`));\n',
		});
		const report = await Effect.runPromise(move(root, [
			['src/widgets', 'packages/kernel/src/widgets'],
			['src/widgets/b.ts', 'packages/ui/src/b.ts'],
		]));

		expect(report.review).toEqual(['test/load.ts:1 ../src/widgets/ names files that move to different places']);
	});

	test('TSX importers, URL queries and workspace package imports follow a move', async () => {
		repository({
			'packages/kernel/package.json': '{ "name": "@beepboop/kernel", "exports": { "./*": "./src/*" } }',
			'packages/kernel/src/a.ts': 'export const a = 1;\n',
			'src/data.json': '{}\n',
			'src/view.tsx':
				"import { a } from '@beepboop/kernel/a.ts';\nconst raw = new URL('./data.json?raw#part', import.meta.url);\n",
		});
		await Effect.runPromise(move(root, [
			['packages/kernel/src/a.ts', 'packages/kernel/src/b.ts'],
			['src/data.json', 'src/assets/data.json'],
		]));

		expect(read('src/view.tsx')).toBe(
			"import { a } from '@beepboop/kernel/b.ts';\nconst raw = new URL('./assets/data.json?raw#part', import.meta.url);\n",
		);
	});

	test('a workspace package import whose file leaves the package exports refuses the move', async () => {
		repository({
			'packages/kernel/package.json': '{ "name": "@beepboop/kernel", "exports": { "./*": "./src/*" } }',
			'packages/kernel/src/a.ts': 'export const a = 1;\n',
			'src/use.ts': "import { a } from '@beepboop/kernel/a.ts';\n",
		});

		expect(await refusal(move(root, [['packages/kernel/src/a.ts', 'packages/kernel/lib/a.ts']]))).toContain(
			'src/use.ts: no specifier reaches packages/kernel/lib/a.ts from src/use.ts',
		);
		expect(git('status', '--short')).toBe('');
	});

	test('self-referencing URLs stay put and percent-encoded URL paths follow their file', async () => {
		repository({
			'src/other.ts': 'export const other = 1;\n',
			'src/data file.json': '{}\n',
			"src/it's.json": '{}\n',
			'src/a.ts': [
				"const raw = new URL('?raw', import.meta.url);",
				"const part = new URL('#part', import.meta.url);",
				"const data = new URL('./data%20file.json', import.meta.url);",
				"const quote = new URL('./it%27s.json', import.meta.url);",
				'const double = new URL("./it\'s.json", import.meta.url);',
				"const template = new URL(`./it's.json`, import.meta.url);",
				"const escaped = new URL('./data\\x20file.json', import.meta.url);",
				"const joined = join(import.meta.dir, 'it\\'s.json');",
			].join('\n'),
		});
		await Effect.runPromise(move(root, [
			['src/a.ts', 'packages/kernel/src/a.ts'],
			['src/data file.json', 'src/assets/data file.json'],
			["src/it's.json", "src/assets/it's.json"],
		]));

		expect(read('packages/kernel/src/a.ts')).toBe([
			"const raw = new URL('?raw', import.meta.url);",
			"const part = new URL('#part', import.meta.url);",
			"const data = new URL('../../../src/assets/data%20file.json', import.meta.url);",
			"const quote = new URL('../../../src/assets/it%27s.json', import.meta.url);",
			'const double = new URL("../../../src/assets/it%27s.json", import.meta.url);',
			'const template = new URL(`../../../src/assets/it%27s.json`, import.meta.url);',
			"const escaped = new URL('../../../src/assets/data%20file.json', import.meta.url);",
			"const joined = join(import.meta.dir, '../../../src/assets/it\\'s.json');",
		].join('\n'));
	});

	test('import and require references follow the export condition they resolve through', async () => {
		repository({
			'packages/kernel/package.json': JSON.stringify({
				name: '@beepboop/kernel',
				exports: { './*': { import: './src/esm/*.ts', require: './src/cjs/*.ts' } },
			}),
			'packages/kernel/src/esm/a.ts': 'export const a = 1;\n',
			'packages/kernel/src/cjs/a.ts': 'exports.a = 1;\n',
			'src/use.ts': "import { a } from '@beepboop/kernel/a';\nconst b = require('@beepboop/kernel/a');\n",
		});
		await Effect.runPromise(move(root, [['packages/kernel/src/esm/a.ts', 'packages/kernel/src/esm/b.ts']]));

		expect(read('src/use.ts')).toBe(
			"import { a } from '@beepboop/kernel/b';\nconst b = require('@beepboop/kernel/a');\n",
		);
	});

	test('a require falls through an export condition whose nested branch does not match', async () => {
		repository({
			'packages/kernel/package.json': JSON.stringify({
				name: '@beepboop/kernel',
				exports: { './*': { require: { browser: './browser/*.cjs' }, default: './src/*.cjs' } },
			}),
			'packages/kernel/src/a.cjs': 'module.exports = 1;\n',
			'packages/kernel/browser/a.cjs': 'module.exports = 2;\n',
			'src/use.cjs': "const a = require('@beepboop/kernel/a');\n",
		});
		await Effect.runPromise(move(root, [['packages/kernel/src/a.cjs', 'packages/kernel/src/b.cjs']]));

		expect(read('src/use.cjs')).toBe("const a = require('@beepboop/kernel/b');\n");
	});

	test('import-shaped JSX text refuses a move of the file it names and stays as written', async () => {
		repository({ 'src/a.ts': 'export const a = 1;\n', 'src/view.jsx': "export default <p>from './a'</p>;\n" });

		expect(await refusal(move(root, [['src/a.ts', 'lib/a.ts']]))).toContain('src/view.jsx: the move would break ./a');
		expect(read('src/view.jsx')).toBe("export default <p>from './a'</p>;\n");
	});

	test('CommonJS, CTS and JSX files have their imports rewritten, and extensionless imports reach CommonJS files', async () => {
		repository({
			'src/b.ts': 'export const b = 1;\n',
			'src/legacy.cjs': "const { b } = require('./b.ts');\nmodule.exports = b;\n",
			'src/typed.cts': "import b = require('./b');\nexport = b;\n",
			'src/view.jsx': "import { b } from './b';\nexport const view = <p>{b}</p>;\n",
			'src/use.ts': "const legacy = require('./legacy');\n",
		});
		await Effect.runPromise(move(root, [
			['src/b.ts', 'packages/kernel/src/b.ts'],
			['src/legacy.cjs', 'packages/kernel/src/legacy.cjs'],
		]));

		expect(read('packages/kernel/src/legacy.cjs')).toBe("const { b } = require('./b.ts');\nmodule.exports = b;\n");
		expect(read('src/typed.cts')).toBe("import b = require('@/kernel/b.ts');\nexport = b;\n");
		expect(read('src/view.jsx')).toBe("import { b } from '@/kernel/b.ts';\nexport const view = <p>{b}</p>;\n");
		expect(read('src/use.ts')).toBe("const legacy = require('@/kernel/legacy.cjs');\n");
	});

	test('an extensionless import resolves in Bun order, so moving the JSX file Bun loads rewrites it', async () => {
		repository({
			'src/x.ts': 'export const x = 1;\n',
			'src/x.jsx': 'export const x = 2;\n',
			'src/use.ts': "import { x } from './x';\n",
		});
		await Effect.runPromise(move(root, [['src/x.jsx', 'packages/kernel/src/x.jsx']]));

		expect(read('src/use.ts')).toBe("import { x } from '@/kernel/x.jsx';\n");
	});

	test('a failed git mv rolls back the moves already made', async () => {
		repository({
			'src/lib/a.ts': 'export const a = 1;\n',
			'src/b.ts': 'export const b = 1;\n',
			'src/use.ts': "import { a } from './lib/a.ts';\nimport { b } from './b.ts';\n",
		});
		mkdirSync(join(root, 'locked'));
		chmodSync(join(root, 'locked'), 0o555);
		const failed = await refusal(
			move(root, [['src/lib/a.ts', 'packages/kernel/src/a.ts'], ['src/b.ts', 'locked/b.ts']]),
		);
		chmodSync(join(root, 'locked'), 0o755);

		expect(failed).toContain('Move failed and was rolled back: git failed');
		expect(failed).not.toContain('Rollback could not');
		expect(git('status', '--short')).toBe('');
		expect(read('tsconfig.json')).toBe(tsconfig);
		expect([existsSync(join(root, 'packages')), existsSync(join(root, 'src/lib/a.ts'))]).toEqual([false, true]);
	});

	test('a failed tsconfig write moves everything back and leaves tsconfig as it was', async () => {
		repository({ 'src/a.ts': 'export const a = 1;\n', 'src/use.ts': "import { a } from './a';\n" });
		chmodSync(join(root, 'tsconfig.json'), 0o444);
		const failed = await refusal(move(root, [['src/a.ts', 'packages/kernel/src/a.ts']]));
		chmodSync(join(root, 'tsconfig.json'), 0o644);

		expect(failed).toContain('Move failed and was rolled back');
		expect(failed).not.toContain('Rollback could not');
		expect(git('status', '--short')).toBe('');
		expect(read('src/use.ts')).toBe("import { a } from './a';\n");
	});

	test('a failed rewrite restores the files already rewritten and moves everything back', async () => {
		repository({
			'src/a.ts': 'export const a = 1;\n',
			'src/x.ts': "import { a } from './a';\n",
			'src/y.ts': "import { a } from './a';\n",
		});
		chmodSync(join(root, 'src/y.ts'), 0o444);
		const failed = await refusal(move(root, [['src/a.ts', 'packages/kernel/src/a.ts']]));
		chmodSync(join(root, 'src/y.ts'), 0o644);

		expect(failed).toContain('Move failed and was rolled back');
		expect(failed).not.toContain('Rollback could not');
		expect(git('status', '--short')).toBe('');
		expect(read('src/x.ts')).toBe("import { a } from './a';\n");
	});

	test('rollback reports each step it cannot undo and keeps going', async () => {
		repository({ 'src/a.ts': 'export const a = 1;\n', 'src/same.ts': 'same\n' });
		mkdirSync(join(root, 'directory'));
		mkdirSync(join(root, 'made/empty'), { recursive: true });
		chmodSync(join(root, 'src/same.ts'), 0o444);
		const left = await Effect.runPromise(undo(root, {
			moves: [['src/a.ts', 'src/gone.ts']],
			texts: new Map([['directory', 'text'], ['src/b.ts', 'restored\n'], ['src/same.ts', 'same\n']]),
			directories: ['made', 'made/empty', 'src'],
		}));
		chmodSync(join(root, 'src/same.ts'), 0o644);

		expect(left.map(problem => problem.split(':')[0])).toEqual([
			'restore directory',
			'move src/gone.ts back to src/a.ts',
			'remove src',
		]);
		expect([read('src/b.ts'), existsSync(join(root, 'made'))]).toEqual(['restored\n', false]);
	});

	test('a mention scan that fails is reported for review after the move', async () => {
		repository({ 'src/a.ts': 'export const a = 1;\n', 'README.md': 'Edit src/a.ts and src/b.ts.\n' });
		chmodSync(join(root, 'README.md'), 0o000);
		const unreadable = await Effect.runPromise(move(root, [['src/a.ts', 'src/b.ts']]));
		chmodSync(join(root, 'README.md'), 0o644);
		git('config', 'grep.threads', 'broken');
		const broken = await Effect.runPromise(move(root, [['src/b.ts', 'src/c.ts']]));

		expect([unreadable.mentions, unreadable.review]).toEqual([
			[],
			["could not scan for mentions of src/a.ts: error: failed to stat 'README.md': Permission denied"],
		]);
		expect([broken.mentions, broken.review]).toEqual([
			[],
			["could not scan for mentions of src/b.ts: fatal: bad numeric config value 'broken' for 'grep.threads' in file .git/config: invalid unit"],
		]);
	});

	test('the command takes pairs, reports what still mentions the old path, and refuses an odd argument list', async () => {
		repository({
			'src/a.ts': 'export const a = 1;\n',
			'README.md': 'Edit src/a.ts.\n',
			'docs/other.md': 'See packages/x/src/a.ts and lib/src/a.ts.\n',
		});

		expect(await refusal(moveCommand(root, ['src/a.ts']))).toContain('Usage: move <from> <to> [<from> <to>...]');
		expect(await refusal(moveCommand(root, []))).toContain('Usage: move <from> <to> [<from> <to>...]');
		expect(await Effect.runPromise(moveCommand(root, ['src/a.ts', 'packages/kernel/src/a.ts']))).toBe([
			'Moved 1 files; rewrote 0 references in 0 files',
			'Added tsconfig path @/kernel/*',
			'Still mentions the old path: README.md:1:Edit src/a.ts.',
		].join('\n'));
	});

	test('the move script runs as a process in the current repository', () => {
		repository({ 'src/a.ts': 'export const a = 1;\n' });
		const script = resolve(import.meta.dir, '../../src/tooling/workspace/move.ts');
		const moved = Bun.spawnSync(['bun', script, 'src/a.ts', 'packages/kernel/src/a.ts'], { cwd: root, stdout: 'pipe' });
		const failed = Bun.spawnSync(['bun', script, 'src/a.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' });

		expect([moved.exitCode, moved.stdout.toString()]).toEqual([
			0,
			'Moved 1 files; rewrote 0 references in 0 files\nAdded tsconfig path @/kernel/*\n',
		]);
		expect(failed.exitCode).toBe(1);
		expect(failed.stderr.toString()).toContain('Usage: move <from> <to>');
	});
});

describe('boundaries', () => {
	const aliases = tsconfig.replace(
		'"@root/*": ["./*"]',
		`${kernelAlias},\n\t\t\t"@/domain/*": ["./packages/domain/src/*"]`,
	);

	test('declared package and npm edges, own-package imports, builtins, root assets and declared build output pass', async () => {
		repository({
			'tsconfig.json': aliases,
			'schemas/v1.json': '{}\n',
			'packages/kernel/package.json':
				'{ "name": "@beepboop/kernel", "files": ["built.js"], "exports": { "./*": "./src/*" }, "dependencies": { "effect": "4", "yaml": "2" }, "devDependencies": { "@types/mdast": "4", "@types/scoped__thing": "1" } }',
			'packages/kernel/src/a.ts':
				"import { Effect } from 'effect';\nimport type { Root } from 'mdast';\nimport { type Point } from 'mdast/position';\nexport type { Root as Tree } from 'mdast';\nimport type { Thing } from '@scoped/thing';\nimport { b } from './b.ts';\nimport { c } from '@/kernel/b.ts';\nimport { join } from 'node:path';\nimport { readFileSync } from 'fs';\nimport { mock } from 'bun:test';\nimport raw from 'yaml?raw';\nimport schema from '@root/schemas/v1.json';\n",
			'packages/kernel/src/b.ts': 'export const b = 1;\n',
			'packages/kernel/mod.ts': "export * from './built.js';\n",
			'packages/domain/package.json':
				'{ "name": "@beepboop/domain", "devDependencies": { "@beepboop/kernel": "workspace:*" } }',
			'packages/domain/src/c.ts': "import { b } from '@/kernel/b.ts';\nexport * from '@beepboop/kernel/b.ts';\n",
			'src/legacy.ts': "import { b } from '@/kernel/b.ts';\n",
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report).toEqual({ files: 4, packages: 2, baselined: 0, violations: [] });
		expect(await Effect.runPromise(boundariesCommand(root))).toBe('Checked 4 files in 2 packages');
	});

	test('legacy imports, escapes, layer crossings, missing extensions, undeclared edges, unresolved specifiers, cycles and a second effect copy are each reported', async () => {
		repository({
			'tsconfig.json': aliases.replace(
				'"@/domain/*": ["./packages/domain/src/*"]',
				'"@/domain/*": ["./packages/domain/src/*"],\n\t\t\t"@/cli/*": ["./packages/cli/src/*"]',
			),
			'packages/kernel/package.json':
				'{ "name": "@beepboop/kernel", "exports": { "./*": "./src/*" }, "dependencies": { "@beepboop/domain": "workspace:*" } }',
			'packages/kernel/src/a.ts':
				"import { legacy } from '@/legacy.ts';\nconst c = await import('@/domain/c.ts');\nimport l = require('../../../src/legacy');\nimport 'jsonc-parser';\nimport { gone } from '@/kernel/gone.ts';\n",
			'packages/domain/package.json':
				'{ "name": "@beepboop/domain", "dependencies": { "@beepboop/cli": "workspace:*" } }',
			'packages/domain/src/c.ts': "export { a } from '@/kernel/a.ts';\nimport '@/cli/d.ts';\n",
			'packages/cli/package.json':
				'{ "name": "@beepboop/cli", "dependencies": { "@beepboop/kernel": "workspace:*" }, "devDependencies": { "@types/unist": "3", "@types/hast": "3" } }',
			'packages/cli/src/d.ts':
				"import '@beepboop/kernel/a.ts';\nimport '@beepboop/kernel/nope.ts';\nimport { type Node, visit } from 'unist';\n",
			'packages/cli/src/e.astro': "---\nimport type { Root } from 'hast';\n---\n<script>import 'hast';</script>\n",
			'packages/cli/src/f.js': "import type { Root } from 'hast';\n",
			'src/legacy.ts': 'export const legacy = 1;\n',
		});
		write('packages/domain/node_modules/effect/package.json', '{}');
		write('node_modules/effect/package.json', '{}');
		write('node_modules/dep/node_modules/effect/package.json', '{}');
		write('.claude/worktrees/agent/node_modules/effect/package.json', '{}');
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.violations.map(describeViolation)).toEqual([
			'packages/cli/src/d.ts imports @beepboop/kernel/nope.ts, which resolves to no tracked file',
			'packages/cli/src/d.ts imports unist without declaring unist',
			'packages/cli/src/e.astro imports hast without declaring hast',
			'packages/cli/src/e.astro imports hast without declaring hast',
			'packages/cli/src/f.js imports hast without declaring hast',
			'packages/domain/src/c.ts imports @/kernel/a.ts without declaring @beepboop/kernel',
			'packages/domain/src/c.ts imports @/cli/d.ts, which crosses from the domain layer into the adapter layer',
			'packages/kernel/src/a.ts imports @/legacy.ts, which resolves outside any package (src/legacy.ts)',
			'packages/kernel/src/a.ts imports @/domain/c.ts, which crosses from the kernel layer into the domain layer',
			'packages/kernel/src/a.ts imports ../../../src/legacy, which resolves outside any package (src/legacy.ts)',
			'packages/kernel/src/a.ts imports jsonc-parser without declaring jsonc-parser',
			'packages/kernel/src/a.ts imports @/kernel/gone.ts, which resolves to no tracked file',
			'packages/kernel/src/a.ts imports ../../../src/legacy without the extension of src/legacy.ts',
			'Package cycle: @beepboop/kernel -> @beepboop/domain -> @beepboop/kernel',
			'Package cycle: @beepboop/cli -> @beepboop/kernel -> @beepboop/domain -> @beepboop/cli',
			'A second copy of effect is installed at node_modules/dep/node_modules/effect/package.json',
			'A second copy of effect is installed at packages/domain/node_modules/effect/package.json',
		]);
		expect(await refusal(boundariesCommand(root))).toContain('17 package boundary violations');
	});

	test('a domain module imports only kernel and domain modules, and every local import names its extension', async () => {
		repository({
			'tsconfig.json': aliases.replace(
				'"@/domain/*": ["./packages/domain/src/*"]',
				'"@/domain/*": ["./packages/domain/src/*"],\n\t\t\t"@/release/*": ["./packages/release/src/*"]',
			),
			'packages/kernel/package.json': '{ "name": "@beepboop/kernel", "exports": { "./*": "./src/*" } }',
			'packages/kernel/src/k.ts': 'export const k = 1;\n',
			'packages/domain/package.json':
				'{ "name": "@beepboop/domain", "exports": { "./*": "./src/*" }, "dependencies": { "@beepboop/kernel": "workspace:*", "@beepboop/release": "workspace:*" } }',
			'packages/domain/src/d.ts':
				"import { k } from '@/kernel/k.ts';\nimport { r } from '@beepboop/release/adapters/r.ts';\n",
			'packages/release/package.json':
				'{ "name": "@beepboop/release", "exports": { "./*": "./src/*" }, "dependencies": { "@beepboop/kernel": "workspace:*", "@beepboop/domain": "workspace:*" } }',
			'packages/release/src/domain/model.ts':
				"import { k } from '@/kernel/k.ts';\nimport { d } from '@/domain/d.ts';\nimport { r } from '@/release/adapters/r.ts';\nimport { s } from '../services/s.ts';\n",
			'packages/release/src/adapters/r.ts':
				"import { model } from '@/release/domain/model.ts';\nimport { d } from '@/domain/d.ts';\n",
			'packages/release/src/services/s.ts':
				"import { r } from '@/release/adapters/r.ts';\nimport { k } from '@/kernel/k';\n",
			'packages/tooling/boundaries-baseline.json': JSON.stringify([
				{ file: 'packages/release/src/domain/model.ts', specifier: '../services/s.ts' },
			]),
			'src/app.ts': "import { r } from '@/release/adapters/r.ts';\nimport { k } from '@/kernel/k';\n",
			'test/app.test.ts': "import { model } from '@/release/domain/model';\n",
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.baselined).toBe(1);
		expect(report.violations.map(describeViolation)).toEqual([
			'packages/domain/src/d.ts imports @beepboop/release/adapters/r.ts, which crosses from the domain layer into the adapter layer',
			'packages/release/src/domain/model.ts imports @/release/adapters/r.ts, which crosses from the domain layer into the adapter layer',
			'packages/release/src/services/s.ts imports @/kernel/k without the extension of packages/kernel/src/k.ts',
			'src/app.ts imports @/kernel/k without the extension of packages/kernel/src/k.ts',
			'test/app.test.ts imports @/release/domain/model without the extension of packages/release/src/domain/model.ts',
			'Package cycle: @beepboop/domain -> @beepboop/release -> @beepboop/domain',
		]);
	});

	test('the contract package imports only the domain and kernel packages, by alias or by package name', async () => {
		repository({
			'tsconfig.json': aliases.replace(
				'"@/domain/*": ["./packages/domain/src/*"]',
				'"@/domain/*": ["./packages/domain/src/*"],\n\t\t\t"@/contract/*": ["./packages/contract/src/*"],\n\t\t\t"@/setup/*": ["./packages/setup/src/*"]',
			),
			'packages/kernel/package.json': '{ "name": "@beepboop/kernel", "exports": { "./*": "./src/*" } }',
			'packages/kernel/src/k.ts': 'export const k = 1;\n',
			'packages/domain/package.json':
				'{ "name": "@beepboop/domain", "exports": { "./*": "./src/*" }, "dependencies": { "@beepboop/kernel": "workspace:*" } }',
			'packages/domain/src/d.ts': "import { k } from '@/kernel/k.ts';\nexport const d = k;\n",
			'packages/setup/package.json':
				'{ "name": "@beepboop/setup", "exports": { "./*": "./src/*" }, "dependencies": { "@beepboop/domain": "workspace:*" } }',
			'packages/setup/src/s.ts': "import { d } from '@/domain/d.ts';\nexport const s = d;\n",
			'packages/contract/package.json': JSON.stringify({
				name: '@beepboop/contract',
				exports: { './*': './src/*' },
				dependencies: {
					'@beepboop/kernel': 'workspace:*',
					'@beepboop/domain': 'workspace:*',
					'@beepboop/setup': 'workspace:*',
				},
			}),
			'packages/contract/src/routes.ts': [
				"import { k } from '@/kernel/k.ts';",
				"import { d } from '@beepboop/domain/d.ts';",
				"import { v } from '@/contract/views.ts';",
				"import type { S } from '@/setup/s.ts';",
				"import { s } from '@beepboop/setup/s.ts';",
			].join('\n'),
			'packages/contract/src/views.ts': 'export const v = 1;\n',
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.violations.map(describeViolation)).toEqual([
			'packages/contract/src/routes.ts imports @/setup/s.ts from packages/setup, but packages/contract may import only packages/domain and packages/kernel',
			'packages/contract/src/routes.ts imports @beepboop/setup/s.ts from packages/setup, but packages/contract may import only packages/domain and packages/kernel',
		]);
	});

	test('the baseline tolerates the imports it lists and reports listed imports that stopped happening', async () => {
		const baseline = [
			{ file: 'packages/kernel/src/a.ts', specifier: '@/legacy.ts' },
			{ file: 'packages/kernel/src/a.ts', specifier: '@/gone.ts' },
			{ file: 'packages/kernel/src/b.ts', specifier: 'jsonc-parser' },
		];
		repository({
			'tsconfig.json': aliases,
			'packages/kernel/package.json': '{ "name": "@beepboop/kernel", "exports": { "./*": "./src/*" } }',
			'packages/kernel/src/a.ts': "import { legacy } from '@/legacy.ts';\nimport { other } from '@/other.ts';\n",
			'packages/kernel/src/b.ts': "import 'jsonc-parser';\n",
			'packages/tooling/boundaries-baseline.json': JSON.stringify(baseline),
			'src/legacy.ts': 'export const legacy = 1;\n',
			'src/other.ts': 'export const other = 1;\n',
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.baselined).toBe(1);
		expect(report.violations.map(describeViolation)).toEqual([
			'packages/kernel/src/a.ts imports @/other.ts, which resolves outside any package (src/other.ts)',
			'packages/kernel/src/b.ts imports jsonc-parser without declaring jsonc-parser',
			'packages/tooling/boundaries-baseline.json lists packages/kernel/src/a.ts importing @/gone.ts, which no longer happens',
			'packages/tooling/boundaries-baseline.json lists packages/kernel/src/b.ts importing jsonc-parser, which no longer happens',
		]);
		write('packages/tooling/boundaries-baseline.json', JSON.stringify(baseline.slice(0, 1)));
		write('packages/kernel/src/a.ts', "import { legacy } from '@/legacy.ts';\n");
		write('packages/kernel/src/b.ts', 'export const b = 1;\n');
		expect(await Effect.runPromise(boundariesCommand(root))).toBe(
			'Checked 2 files in 1 packages; 1 imports in packages/tooling/boundaries-baseline.json still break a package or layer boundary',
		);
	});

	test('exports resolve exact keys first, then the most specific pattern, through conditions and every wildcard', async () => {
		repository({
			'packages/kernel/package.json': JSON.stringify({
				name: '@beepboop/kernel',
				exports: {
					'.': { types: './src/index.d.ts', import: './src/index.ts' },
					'./*': './src/*.ts',
					'./ui/*': './src/ui/*/*.ts',
					'./feature': './missing.ts',
					'./sealed/*': { require: null, default: './src/*.ts' },
				},
			}),
			'packages/kernel/src/index.ts': 'export const index = 1;\n',
			'packages/kernel/src/feature.ts': 'export const feature = 1;\n',
			'packages/kernel/src/ui/button/button.ts': 'export const button = 1;\n',
			'packages/domain/package.json':
				'{ "name": "@beepboop/domain", "dependencies": { "@beepboop/kernel": "workspace:*" } }',
			'packages/domain/src/view.tsx': "import '@/legacy.ts';\n",
			'packages/domain/src/old.cjs': "require('@/legacy.ts');\n",
			'packages/domain/src/old.jsx': "import '@/legacy.ts';\n",
			'packages/domain/src/c.ts': [
				"import '@beepboop/kernel';",
				"import '@beepboop/kernel/ui/button';",
				"import '@beepboop/kernel/feature';",
				'await import(`@/legacy.ts`);',
				"import '@beepboop/kernel/sealed/index';",
				"require('@beepboop/kernel/sealed/index');",
			].join('\n'),
			'src/legacy.ts': 'export const legacy = 1;\n',
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.violations.map(describeViolation)).toEqual([
			'packages/domain/src/c.ts imports @beepboop/kernel/feature, which resolves to no tracked file',
			'packages/domain/src/c.ts imports @/legacy.ts, which resolves outside any package (src/legacy.ts)',
			'packages/domain/src/c.ts imports @beepboop/kernel/sealed/index, which resolves to no tracked file',
			'packages/domain/src/old.cjs imports @/legacy.ts, which resolves outside any package (src/legacy.ts)',
			'packages/domain/src/old.jsx imports @/legacy.ts, which resolves outside any package (src/legacy.ts)',
			'packages/domain/src/view.tsx imports @/legacy.ts, which resolves outside any package (src/legacy.ts)',
		]);
	});

	test('a pattern with a longer suffix beats an equal prefix in either declaration order, and a star never matches nothing', async () => {
		const exports = [['./*', './src/*.ts'], ['./*.js', './specific/*.ts']];
		repository({
			'packages/one/package.json': JSON.stringify({ name: '@beepboop/one', exports: Object.fromEntries(exports) }),
			'packages/two/package.json': JSON.stringify({
				name: '@beepboop/two',
				exports: Object.fromEntries([...exports].reverse()),
			}),
			'packages/one/src/a.js.ts': 'export const decoy = 1;\n',
			'packages/two/src/a.js.ts': 'export const decoy = 1;\n',
			'packages/one/specific/b.ts': 'export const b = 1;\n',
			'packages/two/specific/.ts': 'export const empty = 1;\n',
			'packages/use/package.json': JSON.stringify({
				name: '@beepboop/use',
				dependencies: { '@beepboop/one': 'workspace:*', '@beepboop/two': 'workspace:*' },
			}),
			'packages/use/src/u.ts': [
				"import '@beepboop/one/a.js';",
				"import '@beepboop/two/a.js';",
				"import '@beepboop/one/b.js';",
				"import '@beepboop/two/.js';",
			].join('\n'),
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.violations.map(describeViolation)).toEqual([
			'packages/use/src/u.ts imports @beepboop/one/a.js, which resolves to no tracked file',
			'packages/use/src/u.ts imports @beepboop/two/a.js, which resolves to no tracked file',
			'packages/use/src/u.ts imports @beepboop/two/.js, which resolves to no tracked file',
		]);
	});

	test('a path present in more than one target of an alias is reported with the file that wins', async () => {
		repository({
			'tsconfig.json': tsconfig.replace(
				'"@root/*": ["./*"]',
				[
					'"@/server/*": ["./packages/server/src/*", "./src/server/*"]',
					'"@/server/special/*": ["./special/*"]',
					'"@server": ["./packages/server/src/main.ts", "./src/server/main.ts"]',
					'"@/widget/*": ["./packages/server/src/widgets/*/widget.ts", "./src/widgets/*.ts"]',
					'"@x/*": ["./a/pre*", "./b/pre*"]',
					'"@entry": ["./src/entry", "./src/entry.ts"]',
					'"@fixed/*": ["./fixed/one.ts", "./fixed/two.ts"]',
					'"@js/foo": ["./ja/foo.ts"]',
					'"@js/*": ["./ja/*", "./jb/*"]',
					'"@exact": ["./ex/a*.ts", "./ex/b.ts"]',
					'"@empty/*": ["./ea/pre*.ts", "./eb/pre*.tsx"]',
				].join(',\n\t\t\t'),
			),
			'packages/server/package.json': '{ "name": "@beepboop/server", "exports": { "./*": "./src/*" } }',
			'packages/server/src/durable/shell.ts': 'export const shell = 1;\n',
			'packages/server/src/main.ts': 'export const main = 1;\n',
			'packages/server/src/only.ts': 'export const only = 1;\n',
			'packages/server/src/view.ts': 'export const view = 1;\n',
			'packages/server/src/layers/index.ts': 'export const layers = 1;\n',
			'packages/server/src/special/kept.ts': 'export const kept = 1;\n',
			'src/server/durable/shell.ts': 'export const shell = 2;\n',
			'src/server/main.ts': 'export const main = 2;\n',
			'src/server/legacy.ts': 'export const legacy = 1;\n',
			'src/server/view.tsx': 'export const view = 2;\n',
			'src/server/layers.ts': 'export const layers = 2;\n',
			'src/server/special/kept.ts': 'export const kept = 2;\n',
			'packages/server/src/widgets/dial/widget.ts': 'export const dial = 1;\n',
			'src/widgets/dial.ts': 'export const dial = 2;\n',
			'src/widgets/knob.ts': 'export const knob = 1;\n',
			'packages/server/src/esm.mts': 'export const esm = 1;\n',
			'src/server/esm.d.mts': 'export declare const esm: number;\n',
			'a/prefile.ts': 'export const file = 1;\n',
			'b/prefile.ts': 'export const file = 2;\n',
			'src/entry.ts': 'export const entry = 1;\n',
			'fixed/one.ts': 'export const one = 1;\n',
			'fixed/two.ts': 'export const two = 2;\n',
			'ja/foo.ts': 'export const foo = 1;\n',
			'jb/foo.d.ts': 'export declare const foo: number;\n',
			'ex/a.ts': 'export const a = 1;\n',
			'ex/b.ts': 'export const b = 2;\n',
			'ea/pre.ts': 'export const pre = 1;\n',
			'eb/pre.tsx': 'export const pre = 2;\n',
		});
		const report = await Effect.runPromise(checkBoundaries(root));

		expect(report.violations.map(describeViolation)).toEqual([
			'@/server/durable/shell.ts resolves to packages/server/src/durable/shell.ts and hides src/server/durable/shell.ts',
			'@/server/esm.mjs resolves to packages/server/src/esm.mts and hides src/server/esm.d.mts',
			'@/server/layers resolves to packages/server/src/layers/index.ts and hides src/server/layers.ts',
			'@/server/main.ts resolves to packages/server/src/main.ts and hides src/server/main.ts',
			'@/server/view resolves to packages/server/src/view.ts and hides src/server/view.tsx',
			'@server resolves to packages/server/src/main.ts and hides src/server/main.ts',
			'@/widget/dial resolves to packages/server/src/widgets/dial/widget.ts and hides src/widgets/dial.ts',
			'@x/file.ts resolves to a/prefile.ts and hides b/prefile.ts',
			'@fixed/* resolves to fixed/one.ts and hides fixed/two.ts',
			'@js/foo.js resolves to ja/foo.ts and hides jb/foo.d.ts',
			'@exact resolves to ex/a.ts and hides ex/b.ts',
			'@empty/ resolves to ea/pre.ts and hides eb/pre.tsx',
		]);
		expect(await refusal(boundariesCommand(root))).toContain('12 package boundary violations');
	});

	test('the boundaries script exits non-zero on violations', () => {
		repository({
			'packages/kernel/package.json': '{ "name": "@beepboop/kernel" }',
			'packages/kernel/src/a.ts': "import 'yaml';\n",
		});
		const script = resolve(import.meta.dir, '../../src/tooling/workspace/boundaries.ts');
		const result = Bun.spawnSync(['bun', script], { cwd: root, stdout: 'pipe', stderr: 'pipe' });

		expect(result.exitCode).toBe(1);
		expect(result.stderr.toString()).toContain('packages/kernel/src/a.ts imports yaml without declaring yaml');
	});

	test('a manifest without a name is rejected', async () => {
		repository({ 'packages/kernel/package.json': '{}', 'packages/kernel/src/a.ts': '' });

		expect(await refusal(checkBoundaries(root))).toContain('name');
	});
});
