import type { FlagBuilder, FlagConfig } from '@kjanat/dreamcli';
import { flag } from '@kjanat/dreamcli';
import { binaryCandidates, packageCandidates } from '@/cli/commands/adopt/complete.ts';
import type { SetupFlagPath } from '@/cli/commands/adopt/flags.ts';
import { setupFlagPaths } from '@/cli/commands/adopt/flags.ts';
import { binaryTargets } from '@/domain/binary-platforms.ts';
import { configurableStarts } from '@/domain/release-start.ts';
import {
	companionModulesSentence,
	existingTriggersChoices,
	existingTriggersQuestion,
	legacyApprovalPolicies,
	legacyVersionings,
	legacyVersionLandings,
	legacyWorkflowTriggers,
	mustPublishSentence,
	publicationNeedsSentence,
	publishWhenQuestion,
	publishWhens,
	startFromQuestion,
	versionLandings,
	versionLandsQuestion,
	versionPrMergeQuestion,
	versionPrMerges,
	versionScopeQuestion,
	versionScopes,
} from '@/domain/setup-terms.ts';

export const describedSetupFlags = {
	stream: flag.string().describe('Release stream the setup flags change; needed when the proposal has several'),
	package: flag.array(flag.string()).complete(packageCandidates).describe(
		'Package to release, by name or package URL; repeat it',
	),
	'must-publish': flag.array(flag.string()).complete(packageCandidates).describe(
		`${mustPublishSentence.slice(0, -1)}; repeat it; defaults to --package`,
	),
	'version-scope': flag.enum(versionScopes).describe(versionScopeQuestion),
	'start-from': flag.array(flag.enum(configurableStarts)).describe(startFromQuestion),
	'version-lands': flag.enum(versionLandings).describe(versionLandsQuestion),
	'publish-when': flag.enum(publishWhens).describe(publishWhenQuestion),
	'version-pr-merge': flag.enum(versionPrMerges).describe(versionPrMergeQuestion),
	required: flag.array(flag.string()).deprecated('Use --must-publish'),
	versioning: flag.enum(legacyVersionings).deprecated('Use --version-scope'),
	start: flag.array(flag.enum(configurableStarts)).deprecated('Use --start-from'),
	bump: flag.enum(legacyVersionLandings).deprecated('Use --version-lands'),
	approval: flag.enum(legacyApprovalPolicies).deprecated('Use --publish-when'),
	'version-source': flag.string().describe('Advanced: versionSource as JSON'),
	'version-files': flag.string().describe('Advanced: versionFiles as JSON'),
	'companion-module': flag.array(flag.string()).describe(`${companionModulesSentence.slice(0, -1)}; repeat it`),
	observe: flag.string().describe('Advanced: observed workflows as JSON'),
	'publication-needs': flag.string().describe(`Advanced: ${publicationNeedsSentence}, as JSON`),
	needs: flag.string().deprecated('Use --publication-needs'),
	operations: flag.string().describe('Advanced: extra operations as JSON'),
	'prepare-file': flag.string().describe('Preparation workflow file'),
	'prepare-job': flag.string().describe('Job in the preparation workflow'),
	'prepare-existing-triggers': flag.enum(existingTriggersChoices).describe(
		`Preparation workflow: ${existingTriggersQuestion}`,
	),
	'prepare-triggers': flag.enum(legacyWorkflowTriggers).deprecated('Use --prepare-existing-triggers'),
	'prepare-commands': flag.string().describe('Bash commands of the preparation job'),
	'prepare-publication-steps': flag.string().describe('Advanced: preparation publicationSteps as JSON'),
	'prepare-credentials': flag.string().describe('Advanced: preparation credentials as JSON'),
	'release-file': flag.string().describe('Release workflow file'),
	'release-job': flag.string().describe('Job in the release workflow'),
	'release-existing-triggers': flag.enum(existingTriggersChoices).describe(
		`Release workflow: ${existingTriggersQuestion}`,
	),
	'release-triggers': flag.enum(legacyWorkflowTriggers).deprecated('Use --release-existing-triggers'),
	'release-commands': flag.string().describe('Bash commands of the release job'),
	'release-publication-steps': flag.string().describe('Advanced: publicationSteps as JSON'),
	'release-credentials': flag.string().describe('Advanced: release credentials as JSON'),
	'release-tag-prefix': flag.string().describe('Version tag prefix of the release workflow'),
	'promote-file': flag.string().deprecated('Use --release-file'),
	'promote-job': flag.string().deprecated('Use --release-job'),
	'promote-existing-triggers': flag.enum(existingTriggersChoices).deprecated('Use --release-existing-triggers'),
	'promote-triggers': flag.enum(legacyWorkflowTriggers).deprecated('Use --release-existing-triggers'),
	'promote-commands': flag.string().deprecated('Use --release-commands'),
	'promote-publication-steps': flag.string().deprecated('Use --release-publication-steps'),
	'promote-credentials': flag.string().deprecated('Use --release-credentials'),
	'promote-tag-prefix': flag.string().deprecated('Use --release-tag-prefix'),
	binary: flag.array(flag.string()).complete(binaryCandidates).describe(
		'Binary to build for the GitHub release; repeat it',
	),
	target: flag.array(flag.enum(binaryTargets)).describe('Binary target to build; repeat it'),
	'actions-revision': flag.string().describe('Advanced: Actions version tag or full commit'),
};

export const setupFlagsWithoutEffect = {
	'prepare-tag-prefix': flag.string().deprecated(
		'Only the release workflow takes a version tag prefix. Use --release-tag-prefix',
	),
	'prepare-binaries': flag.string().deprecated('Only the release workflow builds binaries. Use --binary and --target'),
};

export function setupFlagRecord(
	paths: readonly SetupFlagPath[] = setupFlagPaths,
	described: Readonly<Record<string, FlagBuilder<FlagConfig>>> = { ...describedSetupFlags, ...setupFlagsWithoutEffect },
): Record<string, FlagBuilder<FlagConfig>> {
	const derived = paths.flatMap(({ path, kind, names }) =>
		names.filter(name => !Object.hasOwn(described, name)).map((name): [string, FlagBuilder<FlagConfig>] => [
			name,
			kind === 'list' || kind === 'packages' || kind === 'binaries'
				? flag.array(flag.string()).describe(`${path}; repeat it`)
				: flag.string().describe(kind === 'json' ? `Advanced: ${path} as JSON` : path),
		])
	);
	return { ...Object.fromEntries(derived), ...described };
}
