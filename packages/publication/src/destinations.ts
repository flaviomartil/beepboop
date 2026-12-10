import type { ManagerDestinationId, ManifestDestinationId } from '@/domain/catalog.ts';
import { managerSpec } from '@/domain/catalog.ts';
import type {
	DownstreamManifest,
	DownstreamManifestOutcome,
	RegistryOutcome,
	RegistryState,
} from '@/domain/destinations.ts';
import { downstreamManifestFile, downstreamManifestKey, isDownstreamManifestOutcome } from '@/domain/destinations.ts';
import type { Inventory, Package } from '@/domain/inventory.ts';
import type { WinGetSubmission, WinGetSubmissionState } from '@/domain/winget-submission.ts';
import { githubHref, registryHref } from '@/publication/domain/links.ts';
import { winGetSubmissionPullRequest } from '@/publication/winget/submission.ts';

export type ManifestOutcome =
	| { destination: ManifestDestinationId; state: 'unsubmitted' }
	| { destination: ManifestDestinationId; state: WinGetSubmissionState; version: string; url?: string };

export function wingetOutcome(submission: WinGetSubmission | undefined): ManifestOutcome {
	if (!submission) return { destination: 'winget', state: 'unsubmitted' };
	const pullRequest = winGetSubmissionPullRequest(submission);
	return {
		destination: 'winget',
		state: submission.state,
		version: submission.plan.version,
		...(pullRequest ? { url: pullRequest.url } : {}),
	};
}

export function downstreamManifestHref(downstream: DownstreamManifest): string {
	if (downstream.destination === 'aur') {
		return `https://aur.archlinux.org/packages/${encodeURIComponent(downstream.name)}`;
	}
	return githubHref(downstream.repository, 'blob', 'HEAD', downstream.directory, downstreamManifestFile(downstream));
}

export function destinationOutcomes(pkg: Package): RegistryOutcome[] {
	if (pkg.destinations) return pkg.destinations;
	const primary = managerSpec(pkg.manager).destinations?.primary;
	if (!primary) return [];
	if (pkg.published !== undefined) return [{ destination: primary, state: 'published', version: pkg.published }];
	if (pkg.publicationStatus === 'missing') return [{ destination: primary, state: 'missing' }];
	if (pkg.publicationStatus === 'failed') {
		return [{ destination: primary, state: 'failed', reason: 'inspect diagnostics' }];
	}
	return [{ destination: primary, state: 'unchecked' }];
}

export function primaryState(pkg: Package): RegistryState {
	const primary = managerSpec(pkg.manager).destinations?.primary;
	const outcome = destinationOutcomes(pkg).find(outcome => outcome.destination === primary);
	return outcome && !isDownstreamManifestOutcome(outcome) ? outcome : { state: 'unchecked' };
}

export function repositoryDownstreamManifestOutcomes(inventory: Inventory): DownstreamManifestOutcome[] {
	const checked = new Map((inventory.destinations ?? []).map(outcome => [downstreamManifestKey(outcome), outcome]));
	return (inventory.downstreamManifests ?? []).map(downstream =>
		checked.get(downstreamManifestKey(downstream)) ?? { ...downstream, state: 'unchecked' }
	);
}

export function destinationHref(
	outcome: { destination: ManagerDestinationId } & RegistryState,
	pkg: Package,
	repository: string,
): string | undefined {
	const version = outcome.state === 'published' ? outcome.version : undefined;
	const reference = pkg.manager === 'goreleaser' && outcome.destination === 'github-release' && version
		? `v${version.replace(/^v/, '')}`
		: version;
	return registryHref(outcome.destination, pkg.name, reference, repository);
}
