import type { DownstreamManifest } from '@/domain/destinations.ts';
import type { Package } from '@/domain/inventory.ts';
import type { PackagePublication } from '@/domain/package-publication.ts';
import { excluded, registry } from '@/domain/package-publication.ts';

export type StoredPackage = Omit<Package, 'publication'> & {
	publication?: PackagePublication;
	publish?: boolean;
	channels?: DownstreamManifest[];
};
export function normalizePublication({ publish, publication, channels, ...pkg }: StoredPackage): Package {
	const downstreamManifests = pkg.downstreamManifests ?? channels;
	return {
		...pkg,
		...(downstreamManifests === undefined ? {} : { downstreamManifests }),
		publication: publication ?? (publish === false ? excluded('unrecorded') : registry),
	};
}
