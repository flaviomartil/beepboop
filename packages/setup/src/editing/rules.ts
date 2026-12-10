import type { WorkflowEvidence } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import type { BinaryBuild, BinaryCandidate, BinaryTarget } from '@/domain/binary-platforms.ts';
import { candidateOf, defaultBinaryTargets, unconfigured } from '@/domain/binary-platforms.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { ReservedOperation } from '@/domain/release-operation.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import type {
	ExistingTriggersChoice,
	PublishWhen,
	VersionLanding,
	VersionPrMerge,
	VersionScope,
} from '@/domain/setup-terms.ts';
import { defaultExistingTriggers, publishWhens, versionLandings, versionPrMerges } from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import type { Selection } from '@/setup/editing/commands.ts';
import { ledgerCommand } from '@/setup/editing/commands.ts';
import type { SetupWorkflow } from '@/setup/types.ts';
import { generatedJobNames } from '@/setup/workflows/generated-job-names.ts';

export function packageCandidates(plan: SetupPlan): Selection['packages'] {
	return plan.inventory.packages.flatMap((pkg, index) => {
		const id = plan.packageIds[index];
		return id && publishable(pkg) ? [{ ...pkg, id }] : [];
	});
}

export function binaryLabel(build: BinaryBuild): string {
	return `${build.name} (${
		build.toolchain === 'cargo'
			? `Cargo, ${build.manifest}`
			: `Go, ${build.package === '.' ? build.module : `${build.module}/${build.package.slice(2)}`}`
	})`;
}

export interface OfferedBinary {
	build: BinaryBuild;
	candidate?: BinaryCandidate;
}

export function offeredBinaries(
	plan: SetupPlan,
	packages: readonly string[],
	previous: SetupWorkflow | undefined,
): OfferedBinary[] {
	const candidates = (plan.binaryCandidates ?? []).filter(candidate => packages.includes(candidate.package));
	const existing = previous?.binaries?.builds ?? [];
	return [
		...existing.map(build => {
			const candidate = candidateOf(candidates, build);
			return candidate ? { build, candidate } : { build };
		}),
		...unconfigured(candidates, existing).map(
			candidate => ({ build: candidate.build, candidate }),
		),
	];
}

export function binaryTicked(build: BinaryBuild, previous: SetupWorkflow | undefined): boolean {
	return previous ? previous.binaries?.builds.some(entry => entry.name === build.name) ?? false : true;
}

export function binaryTargetDefaults(
	ticked: readonly OfferedBinary[],
	previous: SetupWorkflow | undefined,
): BinaryTarget[] {
	return previous?.binaries?.targets
		?? defaultBinaryTargets.filter(target => ticked.every(entry => entry.candidate?.targets.includes(target) ?? true));
}

export function generatedJob(role: ReservedOperation): string {
	return generatedJobNames[role];
}

export function inferredJob(
	role: ReservedOperation,
	stream: StreamName | undefined,
	file: string,
	evidence: WorkflowEvidence | undefined,
	previous: SetupWorkflow | undefined,
	usable: readonly string[] = evidence?.jobs ?? [],
): string | undefined {
	const fits = (job: string) => !evidence || usable.includes(job);
	if (previous?.file === file && previous.job && fits(previous.job)) return previous.job;
	const roles = evidence?.roles.filter(entry => entry.stream === stream && entry.operation === role) ?? [];
	const [only] = roles;
	if (only && roles.length === 1 && fits(only.job)) return only.job;
	const [single] = usable;
	return evidence && single !== undefined && usable.length === 1 ? single : undefined;
}

export function defaultExistingTriggersFor(file: string, previous: SetupWorkflow | undefined): ExistingTriggersChoice {
	return previous?.file === file ? previous.existingTriggers : defaultExistingTriggers;
}

export function existingTriggersChoicesFor(current: ExistingTriggersChoice): ExistingTriggersChoice[] {
	return [
		'keep-and-report',
		'replace-with-dispatch',
		...(current === 'keep-and-block-conflicts' ? ['keep-and-block-conflicts' as const] : []),
	];
}

export function versionScopeChoicesFor(current: VersionScope): VersionScope[] {
	return ['one-for-stream', 'per-package', ...(current === 'none' ? ['none' as const] : [])];
}

export function publicationStepDefault(
	pkg: string,
	file: string,
	job: string,
	steps: readonly { id: string; label: string }[],
	packages: number,
	previous: SetupWorkflow | undefined,
): string {
	if (previous?.file === file && previous.job === job) {
		const step = previous.publicationSteps[pkg];
		if (step !== undefined) return step;
	}
	const [only] = steps;
	return packages === 1 && only && steps.length === 1 && /publish/i.test(only.label) ? only.id : '';
}

export function keptDistributionCommands(previous: SetupWorkflow | undefined): string | undefined {
	return previous?.commands && previous.commands !== ledgerCommand ? previous.commands : undefined;
}

export function distributionCommands(previous: SetupWorkflow | undefined, build: string, suggested: string): string {
	return [build, previous?.commands || suggested].filter(Boolean).join('\n');
}

export function chosenVersionLanding(value: string): VersionLanding | undefined {
	return versionLandings.find(entry => entry === value);
}

export function chosenPublishWhen(value: string): PublishWhen | undefined {
	return publishWhens.find(entry => entry === value);
}

export function chosenMerge(value: string, previous: VersionPrMerge | undefined): VersionPrMerge | undefined {
	const chosen = versionPrMerges.find(entry => entry === value);
	return chosen && (chosen !== 'manual' || previous) ? chosen : undefined;
}
