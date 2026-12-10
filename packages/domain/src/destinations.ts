import type { ManagerDestinationId, ManifestDestinationId, RegistryDestinationId } from '@/domain/catalog.ts';
import { destinationLabels, downstreamManifestDestinationIds } from '@/domain/catalog.ts';

export type Destination =
	| { kind: 'registry'; id: RegistryDestinationId; label: string }
	| { kind: 'manifest'; id: ManifestDestinationId; label: string };

export function registryDestination(id: RegistryDestinationId): Destination {
	return { kind: 'registry', id, label: destinationLabels[id] };
}
export const winget: Destination = { kind: 'manifest', id: 'winget', label: destinationLabels.winget };

export type DownstreamManifest =
	| {
		destination: 'homebrew';
		kind: 'cask' | 'formula';
		repository: string;
		directory: string;
		name: string;
		manifest: string;
	}
	| { destination: 'scoop'; repository: string; directory: string; name: string; manifest: string }
	| { destination: 'aur'; name: string; manifest: string };
export type RepositoryDownstreamManifest = Exclude<DownstreamManifest, { destination: 'aur' }>;
export function downstreamManifestFile(downstream: RepositoryDownstreamManifest): string {
	return `${downstream.name}.${downstream.destination === 'scoop' ? 'json' : 'rb'}`;
}
export function downstreamManifestKey(downstream: DownstreamManifest): string {
	return downstream.destination === 'aur'
		? `aur:${downstream.name}`
		: `${downstream.destination}:${downstream.repository}/${downstream.directory}/${downstream.name}`;
}
export function tracksBranch(downstream: DownstreamManifest): boolean {
	return downstream.destination === 'aur' && downstream.name.endsWith('-git');
}

export type RegistryState =
	| { state: 'published'; version: string }
	| { state: 'missing' }
	| { state: 'failed'; reason: string }
	| { state: 'unchecked' };
export const registryStateNames = [
	'published',
	'missing',
	'failed',
	'unchecked',
] as const satisfies readonly RegistryState[
	'state'
][];
export type RegistryStateName = (typeof registryStateNames)[number];
export type DownstreamManifestOutcome = DownstreamManifest & (RegistryState | { state: 'tracking' });
export type RegistryOutcome = ({ destination: ManagerDestinationId } & RegistryState) | DownstreamManifestOutcome;
export function isDownstreamManifestOutcome(outcome: RegistryOutcome): outcome is DownstreamManifestOutcome {
	return downstreamManifestDestinationIds.some(id => id === outcome.destination);
}

export const notificationDestinationIdPattern = /^[\w-]{1,64}$/;
