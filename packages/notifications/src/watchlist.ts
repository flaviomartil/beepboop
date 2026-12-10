import { packageVersionChangedEvent } from '@/domain/automation-events.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { publishable } from '@/domain/package-publication.ts';
import { readiness } from '@/domain/repository.ts';
import type { WatchedPackageReference } from '@/domain/watched-registries.ts';
import { formatWatchedPackage, parseWatchedPackage, watchedRegistry } from '@/domain/watched-registries.ts';
import type { WatchedPackageSources } from '@/notifications/watched-package.ts';

export function watchlist(repositories: RepositoryRecord[]): WatchedPackageSources[] {
	const packages = new Map<string, WatchedPackageSources>();
	const entry = (reference: WatchedPackageReference): WatchedPackageSources => {
		const key = formatWatchedPackage(reference);
		const existing = packages.get(key);
		if (existing) return existing;
		const created: WatchedPackageSources = { ...reference, publishers: [], dependents: [] };
		packages.set(key, created);
		return created;
	};
	for (const repository of repositories) {
		if (readiness(repository).kind === 'suspended') continue;
		for (const pkg of repository.inventory.packages) {
			const registry = watchedRegistry(pkg.manager);
			if (!registry || !publishable(pkg)) continue;
			const watched = entry({ registry, name: pkg.name });
			if (!watched.publishers.includes(repository.name)) watched.publishers.push(repository.name);
		}
		for (const subscription of repository.configuration?.subscriptions ?? []) {
			if (subscription.event !== packageVersionChangedEvent) continue;
			const reference = parseWatchedPackage(subscription.source);
			if (!reference) continue;
			const watched = entry(reference);
			if (!watched.dependents.includes(repository.name)) watched.dependents.push(repository.name);
		}
	}
	return [...packages.values()].sort((a, b) => formatWatchedPackage(a).localeCompare(formatWatchedPackage(b)));
}
