import { join, resolve } from 'node:path';
import { Effect } from 'effect';
import { leakedSpecifiers, packageManifest } from '@/tooling/cli/manifest.ts';
import type { ToolFailure } from '@/tooling/runtime.ts';
import {
	attempt,
	attemptPromise,
	capture,
	main,
	parse,
	readJson,
	refuse,
	temporaryDirectory,
} from '@/tooling/runtime.ts';

const root = resolve(import.meta.dir, '../../..');
const directory = resolve(root, 'packages/cli');

function expect(condition: boolean, message: string): Effect.Effect<void, ToolFailure> {
	return condition ? Effect.void : refuse(message);
}

await main(Effect.scoped(Effect.gen(function*() {
	const manifest = yield* parse(
		packageManifest,
		yield* readJson(`${directory}/package.json`),
	);
	const bundle = yield* attemptPromise(() => Bun.file(`${directory}/cli.js`).text());
	const leaked = yield* attempt(() => leakedSpecifiers(bundle));
	yield* expect(!leaked.length, `cli.js imports workspace modules: ${leaked.join(', ')}`);
	const temporary = yield* temporaryDirectory('beepboop-package-');
	const tarball = join(temporary, 'cli.tgz');
	yield* capture(['bun', 'pm', 'pack', '--ignore-scripts', '--filename', tarball], { cwd: directory });
	const second = join(temporary, 'second.tgz');
	yield* capture(['bun', 'pm', 'pack', '--ignore-scripts', '--filename', second], { cwd: directory });
	const [first, repeated] = yield* attemptPromise(() =>
		Promise.all([Bun.file(tarball).bytes(), Bun.file(second).bytes()])
	);
	yield* expect(Buffer.from(first).equals(Buffer.from(repeated)), 'Publish retry requires deterministic tarballs');
	yield* attemptPromise(() =>
		Bun.write(join(temporary, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
	);
	yield* capture(['bun', 'add', '--ignore-scripts', tarball], { cwd: temporary });
	const binary = join(temporary, 'node_modules/.bin/beepboop');
	const version = (yield* capture([binary, '--version'], { cwd: temporary })).trim();
	yield* expect(version === manifest.version, `beepboop --version printed ${version}`);
	yield* expect(/auth/.test(yield* capture([binary, '--help'], { cwd: temporary })), 'Help omits auth');
	const releaseHelp = yield* capture([binary, 'release', '--help'], { cwd: temporary });
	yield* expect(
		releaseHelp.includes('[version]') && releaseHelp.includes('--repository') && releaseHelp.includes('--yes'),
		'release help omits optional version or release controls',
	);
	for (const command of ['adopt', 'setup']) {
		yield* expect(
			/--plan/.test(yield* capture([binary, 'repositories', command, '--help'], { cwd: temporary })),
			`repositories ${command} help omits reviewed-plan application`,
		);
	}
	yield* expect(
		/releaseVersion/.test(yield* capture([binary, 'releases', 'plan', '--help'], { cwd: temporary })),
		'releases plan help omits releaseVersion',
	);
	yield* expect(
		/^\s+release\)$/m.test(yield* capture([binary, 'completions', 'bash'], { cwd: temporary })),
		'Bash completions omit release',
	);
	yield* capture([
		'bun',
		'-e',
		"const {run} = await import('@kjanat/beepboop'); if(typeof run !== 'function') throw Error('missing run export')",
	], { cwd: temporary });
	console.log(
		`Verified installed ${manifest.name}@${manifest.version}: bundle without workspace imports, executable, manifest, completions and module export`,
	);
})));
