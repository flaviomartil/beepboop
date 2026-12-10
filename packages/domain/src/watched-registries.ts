import type { ManagerDestinationId } from '@/domain/catalog.ts';

export const watchedRegistries = ['npm', 'jsr'] as const satisfies readonly ManagerDestinationId[];
export type WatchedRegistry = (typeof watchedRegistries)[number];
export const watchedPackagePattern = new RegExp(`^(?:${watchedRegistries.join('|')}):.+$`);
export interface WatchedPackageReference {
	registry: WatchedRegistry;
	name: string;
}
export function watchedRegistry(value: string): WatchedRegistry | undefined {
	return watchedRegistries.find(candidate => candidate === value);
}
export function parseWatchedPackage(source: string): WatchedPackageReference | undefined {
	const separator = source.indexOf(':');
	if (separator < 1) return undefined;
	const registry = watchedRegistry(source.slice(0, separator));
	const name = source.slice(separator + 1);
	return registry && name ? { registry, name } : undefined;
}
export function formatWatchedPackage(reference: WatchedPackageReference): string {
	return `${reference.registry}:${reference.name}`;
}
