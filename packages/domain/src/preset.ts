import { repositoryNameText } from '@/domain/repository-name.ts';

export const builtinPresetNames = ['default', 'github-action', 'maintenance', 'npm', 'rust-workspace'] as const;
export type BuiltinPresetName = (typeof builtinPresetNames)[number];
export type PresetReference =
	| { kind: 'github'; repository: string; preset: string; ref?: string }
	| { kind: 'builtin'; preset: BuiltinPresetName };
const builtinPresetPrefix = 'beepboop:';
export const defaultPreset = `${builtinPresetPrefix}default`;
export const presetReferencePattern = new RegExp(
	`^(?:github>(${repositoryNameText}):([\\w-]+)(?:#([\\w./-]+))?|${builtinPresetPrefix}(${
		builtinPresetNames.join('|')
	}))$`,
);
export type GitHubPresetReference = Extract<PresetReference, { kind: 'github' }>;
export interface PublicRepositoryJsonFile {
	readonly repository: string;
	readonly path: string;
	readonly ref?: string;
}
export function presetFile(reference: GitHubPresetReference): PublicRepositoryJsonFile {
	return {
		repository: reference.repository,
		path: `${reference.preset}.json`,
		...(reference.ref === undefined ? {} : { ref: reference.ref }),
	};
}
export function parsePresetReference(reference: string): PresetReference | undefined {
	const [, repository, preset, ref, builtin] = presetReferencePattern.exec(reference) ?? [];
	const named = builtinPresetNames.find(name => name === builtin);
	if (named) return { kind: 'builtin', preset: named };
	if (!repository || !preset) return undefined;
	return { kind: 'github', repository, preset, ...(ref ? { ref } : {}) };
}
