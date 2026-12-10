import { Result } from 'effect';
import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { githubActionsYaml } from '@/domain/parsing/yaml.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import { rootPackageManifestFields } from '@/setup/workflows/root-package-manifest.ts';

/** Entry points are a starting list; owners add chunks, licenses and runtime assets. */
export function actionReleaseOffer(snapshot: Snapshot): SetupPlan['actionReleaseOffer'] {
	const manifests = snapshot.paths.filter(path => /(?:^|\/)action\.ya?ml$/.test(path)).sort();
	if (!manifests.length) return undefined;
	const files = new Set<string>();
	for (const path of manifests) {
		const parsed = githubActionsYaml(snapshot.files[path] ?? '');
		if (Result.isFailure(parsed)) continue;
		const runs = object(parsed.success.runs);
		if (typeof runs.using !== 'string' || !/^node\d+$/.test(runs.using)) continue;
		const directory = path.slice(0, path.lastIndexOf('/') + 1);
		for (const key of ['main', 'pre', 'post']) {
			const entry = runs[key];
			if (typeof entry !== 'string' || !/^[\w./-]+$/.test(entry) || entry.startsWith('/')) continue;
			const parts = directory.split('/').filter(Boolean);
			let escaped = false;
			for (const part of entry.split('/')) {
				if (part === '.') continue;
				if (part === '..') { if (!parts.pop()) escaped = true; }
				else if (!part || part === '.git') escaped = true;
				else parts.push(part);
			}
			if (!escaped && parts.length) files.add(parts.join('/'));
		}
	}
	let commands = '';
	const manifest = rootPackageManifestFields(snapshot);
	if (manifest.scripts?.build !== undefined) {
		const packageManager = manifest.packageManager ?? '';
		const manager = packageManager.split('@')[0];
		if (manager === 'bun') commands = 'bun install --frozen-lockfile\nbun run build';
		else if (manager === 'pnpm') commands = 'pnpm install --frozen-lockfile\npnpm run build';
		else if (manager === 'yarn') {
			commands = /^yarn@1(?:\.|$)/.test(packageManager)
				? 'yarn install --frozen-lockfile\nyarn build'
				: 'yarn install --immutable\nyarn build';
		} else if (manager === 'npm' || snapshot.paths.includes('package-lock.json')) commands = 'npm ci\nnpm run build';
	}
	const entries = [...files].sort();
	return { manifests, files: entries, missing: entries.filter(path => !snapshot.paths.includes(path)), commands };
}
