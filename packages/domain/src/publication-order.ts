import { Result } from 'effect';
import type { Package } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import { dependencyOrder } from '@/kernel/collections/dependency-order.ts';

export type PublicationOrder = { kind: 'ordered'; order: string[] } | { kind: 'cycle'; message: string };

export function publicationDependencyCycle(reference: string): string {
	return `Publication dependency cycle at ${reference}`;
}

export function publicationOrder(packages: Package[]): PublicationOrder {
	const byName = new Map(packages.map((p) => [packageId(p), p]));
	const ordered = dependencyOrder(
		[...byName.keys()].sort(),
		(key): Result.Result<string[] | undefined> => {
			const pkg = byName.get(key);
			return Result.succeed(
				pkg && [...pkg.dependencies].sort().flatMap(name => {
					const dependency = packages.find(candidate => candidate.manager === pkg.manager && candidate.name === name);
					return dependency ? [packageId(dependency)] : [];
				}),
			);
		},
		key => Result.fail(key),
	);
	if (Result.isFailure(ordered)) {
		return { kind: 'cycle', message: publicationDependencyCycle(ordered.failure) };
	}
	return {
		kind: 'ordered',
		order: ordered.success.filter(key => {
			const pkg = byName.get(key);
			return pkg !== undefined && publishable(pkg);
		}),
	};
}
