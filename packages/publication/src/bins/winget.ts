import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { cli, command, flag } from '@kjanat/dreamcli';
import { Effect, Result } from 'effect';
import { attemptPromise, HostFailure, parse, readJson } from '@/host/files.ts';
import { outputEntry } from '@/host/github-output.ts';
import { hostEnvironment } from '@/host/host-environment.ts';
import { stableVersion } from '@/publication/distribution/assets.ts';
import { generateManifests, renderManifests, winGetConfiguration } from '@/publication/distribution/winget/generate.ts';

export const generate = command('generate')
	.description('Write WinGet version, installer, and locale manifests for a published release')
	.flag('config', flag.path({ type: 'file' }).env().required().describe('Package metadata JSON file'))
	.flag(
		'version',
		flag.string({ pattern: stableVersion }).env().required().describe(
			'Stable release version, MAJOR.MINOR.PATCH',
		),
	)
	.flag('tag', flag.string().env().describe('Release tag; defaults to v followed by the version'))
	.flag(
		'checksums',
		flag.path({ type: 'file' }).env().required().describe('Release SHA-256 checksums file'),
	)
	.flag(
		'releaseNotes',
		flag.path({ type: 'file' }).env().required().describe('Release notes Markdown file'),
	)
	.flag(
		'releaseDate',
		flag.date().env().required().describe('Release date in YYYY-MM-DD format (UTC)'),
	)
	.flag(
		'out',
		flag.path({ type: 'directory', create: true }).env().required().describe(
			'Directory for the three generated manifests',
		),
	)
	.action(({ flags, out }) =>
		Effect.runPromise(Effect.gen(function*() {
			const configuration = yield* parse(winGetConfiguration, yield* readJson(flags.config));
			const checksums = yield* attemptPromise(() => readFile(flags.checksums, 'utf8'));
			const releaseNotes = yield* attemptPromise(() => readFile(flags.releaseNotes, 'utf8'));
			const manifests = yield* generateManifests({
				configuration,
				version: flags.version,
				tag: flags.tag || undefined,
				releaseDate: flags.releaseDate.toISOString().slice(0, 10),
				checksums,
				releaseNotes,
			}).pipe(Effect.mapError(error => new HostFailure({ message: error.detail ?? error.message, cause: error })));
			const directory = resolve(flags.out);
			const files: string[] = [];
			for (const [name, content] of Object.entries(renderManifests(manifests))) {
				const path = join(directory, name);
				yield* attemptPromise(() => writeFile(path, content, { flag: 'wx' }));
				files.push(path);
				out.log(path);
			}
			const output = yield* Effect.fromResult(
				Result.all([outputEntry('directory', directory), outputEntry('files', JSON.stringify(files))]),
			).pipe(
				Effect.map(entries => entries.join('')),
				Effect.mapError(error => new HostFailure({ message: error.message, cause: error })),
			);
			const target = hostEnvironment().GITHUB_OUTPUT;
			if (target) yield* attemptPromise(() => appendFile(target, output));
			else process.stderr.write(output);
		}))
	);

export const app = cli('beepboop-winget')
	.envPrefix('WINGET_')
	.help({ flagSpelling: 'kebab' })
	.description('Generate WinGet manifests from package metadata and release assets')
	.default(generate, { route: true });
