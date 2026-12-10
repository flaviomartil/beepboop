import type { DownstreamManifestOutcome, RegistryOutcome, RegistryState } from '@/domain/destinations.ts';
import { isDownstreamManifestOutcome, registryDestination, winget } from '@/domain/destinations.ts';
import type { Inventory, Package } from '@/domain/inventory.ts';
import type { WinGetSubmissionReviewOutcome, WinGetSubmissionState } from '@/domain/winget-submission.ts';
import type { ManifestOutcome } from '@/publication/destinations.ts';
import {
	destinationHref,
	destinationOutcomes,
	downstreamManifestHref,
	primaryState,
	repositoryDownstreamManifestOutcomes,
} from '@/publication/destinations.ts';

export interface DestinationEntry {
	label: string;
	status: string;
	href?: string;
}

export function packageDestinations(pkg: Package, repository: string): DestinationEntry[] {
	return destinationOutcomes(pkg).map(outcome => registryEntry(outcome, pkg, repository));
}

export function primaryStatus(pkg: Package): string {
	return stateLabel(primaryState(pkg));
}

export const submissionLabels = {
	pending: 'Submission pending',
	open: 'Awaiting Microsoft review',
	merged: 'Merged by Microsoft',
	closed: 'Closed without merging',
	failed: 'Submission failed',
} as const satisfies Record<WinGetSubmissionState, string>;

export const submissionReviewLabels = {
	'changes-requested': 'Changes requested',
	'awaiting-review': 'Awaiting review',
} as const satisfies Record<WinGetSubmissionReviewOutcome, string>;

export function manifestEntry(outcome: ManifestOutcome): DestinationEntry {
	if (outcome.state === 'unsubmitted') return { label: winget.label, status: 'No submission yet' };
	return {
		label: winget.label,
		status: `${submissionLabels[outcome.state]} (${outcome.version})`,
		...(outcome.url ? { href: outcome.url } : {}),
	};
}

export function repositoryDownstreamManifests(
	inventory: Inventory,
): { outcome: DownstreamManifestOutcome; entry: DestinationEntry }[] {
	return repositoryDownstreamManifestOutcomes(inventory).map(outcome => ({
		outcome,
		entry: downstreamManifestEntry(outcome),
	}));
}

function stateLabel(outcome: RegistryState): string {
	return outcome.state === 'published'
		? `Released ${outcome.version}`
		: outcome.state === 'missing'
		? 'Not published'
		: outcome.state === 'failed'
		? `Lookup failed (${outcome.reason})`
		: 'Not checked';
}

function downstreamManifestEntry(outcome: DownstreamManifestOutcome): DestinationEntry {
	return {
		label: `${registryDestination(outcome.destination).label} ${outcome.name}`,
		status: outcome.state === 'tracking' ? 'Tracks the default branch' : stateLabel(outcome),
		href: downstreamManifestHref(outcome),
	};
}

function registryEntry(outcome: RegistryOutcome, pkg: Package, repository: string): DestinationEntry {
	if (isDownstreamManifestOutcome(outcome)) return downstreamManifestEntry(outcome);
	const { label } = registryDestination(outcome.destination);
	const href = destinationHref(outcome, pkg, repository);
	return { label, status: stateLabel(outcome), ...(href ? { href } : {}) };
}
