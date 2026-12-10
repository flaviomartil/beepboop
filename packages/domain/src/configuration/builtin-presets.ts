import defaultPreset from '@root/presets/default.json' with { type: 'json' };
import githubActionPreset from '@root/presets/github-action.json' with { type: 'json' };
import maintenancePreset from '@root/presets/maintenance.json' with { type: 'json' };
import npmPreset from '@root/presets/npm.json' with { type: 'json' };
import rustWorkspacePreset from '@root/presets/rust-workspace.json' with { type: 'json' };
import { Effect } from 'effect';
import type { BuiltinPresetName } from '@/domain/preset.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { digestHex } from '@/kernel/crypto/digest.ts';

export const builtinPresets: Readonly<Record<BuiltinPresetName, unknown>> = {
	default: defaultPreset,
	'github-action': githubActionPreset,
	maintenance: maintenancePreset,
	npm: npmPreset,
	'rust-workspace': rustWorkspacePreset,
};

export function builtinPreset(name: BuiltinPresetName): Effect.Effect<{ value: unknown; digest: string }, DomainError> {
	const value = builtinPresets[name];
	return fromPromise(() => digestHex('SHA-1', JSON.stringify(value))).pipe(
		Effect.map(digest => ({ value: structuredClone(value), digest })),
	);
}
