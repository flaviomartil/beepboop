import { expect, test } from 'bun:test';
import type { Snapshot } from '@/domain/inventory.ts';
import { actionReleaseOffer } from '@/setup/workflows/action-release.ts';

function snapshot(manifest: string | undefined, paths: string[] = []): Snapshot {
	const files: Record<string, string> = { 'action.yml': 'runs:\n  using: node24\n  main: dist/index.js\n' };
	if (manifest !== undefined) files['package.json'] = manifest;
	return {
		repository: { id: 1, name: 'octo/action', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: [...Object.keys(files), ...paths],
	};
}
const build = (packageManager?: string) =>
	JSON.stringify({ ...(packageManager ? { packageManager } : {}), scripts: { build: 'tsc' } });

test.each<[string, Snapshot, string]>([
	['bun', snapshot(build('bun@1.2.0')), 'bun install --frozen-lockfile\nbun run build'],
	['pnpm', snapshot(build('pnpm@9.0.0')), 'pnpm install --frozen-lockfile\npnpm run build'],
	['yarn 1', snapshot(build('yarn@1.22.0')), 'yarn install --frozen-lockfile\nyarn build'],
	['yarn berry', snapshot(build('yarn@4.1.0')), 'yarn install --immutable\nyarn build'],
	['npm', snapshot(build('npm@10.0.0')), 'npm ci\nnpm run build'],
	['an npm lockfile', snapshot(build(), ['package-lock.json']), 'npm ci\nnpm run build'],
	['no package manager', snapshot(build()), ''],
	['no build script', snapshot(JSON.stringify({ packageManager: 'bun@1.2.0' })), ''],
	['invalid package metadata', snapshot('{ not json'), ''],
	['no package.json', snapshot(undefined), ''],
])('an action release with %s gets its build commands', (_, source, commands) => {
	expect(actionReleaseOffer(source)?.commands).toBe(commands);
});
