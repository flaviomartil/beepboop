import { Context, Effect, Layer } from 'effect';
import type { Discoverer } from '@/discovery/domain/managers/registry.ts';
import { DiscoveryRegistry, uniqueDiagnostics } from '@/discovery/domain/managers/registry.ts';
import type { ManagerDestinationId, ManagerName } from '@/domain/catalog.ts';
import { destinationsOf, managerSpec } from '@/domain/catalog.ts';
import type { DownstreamManifest, DownstreamManifestOutcome, RegistryOutcome } from '@/domain/destinations.ts';
import { isDownstreamManifestOutcome } from '@/domain/destinations.ts';
import type { Inventory, Package } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { ioConcurrency } from '@/kernel/http/retry.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { publicationDestination } from '@/publication/domain/publication-destination.ts';
import { checkDownstreamManifest } from '@/publication/registries/channels.ts';
import type { VerificationContext } from '@/publication/registries/context.ts';
import type { CheckOutcome } from '@/publication/registries/outcome.ts';
import { LookupOutcome, publicationStatus, VerificationOutcome } from '@/publication/registries/outcome.ts';

const channelLookupBatchSize = 8;

export interface Manager extends Discoverer {
	verifyPublication?(
		publication: Publication,
		request: Fetcher,
		context?: VerificationContext,
	): Effect.Effect<CheckOutcome>;
	latest?(pkg: Package, request: Fetcher, context?: VerificationContext): Effect.Effect<LookupOutcome>;
	secondaryLatest?: Partial<Record<ManagerDestinationId, RegistryLookup>>;
	secondaryPublication?: Partial<Record<ManagerDestinationId, PublicationCheck>>;
}
export type PublicationCheck = (publication: Publication, request: Fetcher) => Effect.Effect<CheckOutcome>;
export type Adapter<M extends ManagerName> = Manager & { readonly name: M };
export type RegistryLookup = (
	pkg: Package,
	request: Fetcher,
	context?: VerificationContext,
) => Effect.Effect<LookupOutcome>;
export type Adapters = { readonly [M in ManagerName]: Adapter<M> };
export class ManagerRegistry extends DiscoveryRegistry {
	private readonly managers: ReadonlyMap<ManagerName, Manager>;
	constructor(adapters: Adapters) {
		super(adapters);
		this.managers = new Map(Object.values(adapters).map(manager => [manager.name, manager]));
	}
	verifyPublication(
		publication: Publication,
		request: Fetcher,
		context?: VerificationContext,
	): Effect.Effect<CheckOutcome> {
		const manager = this.managers.get(publication.manager);
		if (publication.identity?.qualifiers?.repository_url) {
			const destination = publicationDestination(publication.manager, publication.identity);
			if (!destination) return Effect.succeed(VerificationOutcome.Unverifiable());
			const secondary = manager?.secondaryPublication?.[destination];
			if (secondary) return secondary(publication, request);
			if (destination !== managerSpec(publication.manager).destinations?.primary) {
				return Effect.succeed(VerificationOutcome.Unverifiable());
			}
		}
		return manager?.verifyPublication
			? manager.verifyPublication(publication, request, context)
			: Effect.succeed(VerificationOutcome.Unverifiable());
	}
	verifySecondaryPublications(publication: Publication, request: Fetcher): Effect.Effect<CheckOutcome[]> {
		if (publication.identity?.qualifiers?.repository_url) return Effect.succeed([]);
		const checks = Object.values(this.managers.get(publication.manager)?.secondaryPublication ?? {})
			.filter(check => check !== undefined);
		return Effect.forEach(checks, check => check(publication, request), { concurrency: ioConcurrency });
	}
	resolvePublished(inventory: Inventory, request: Fetcher, context?: VerificationContext): Effect.Effect<Inventory> {
		const packages: Package[] = inventory.packages.map(pkg => {
			const { published: _published, previousModule: _previous, destinations: _destinations, ...rest } = pkg;
			return publishable(pkg)
				? {
					...rest,
					publicationStatus: 'unchecked',
					destinations: [
						...destinationsOf(pkg.manager).map(destination => unchecked({ destination })),
						...(pkg.downstreamManifests ?? []).map(unchecked),
					],
				}
				: { ...rest, publicationStatus: 'unchecked' };
		});
		const diagnostics: Diagnostic[] = [];
		const downstreamOutcomesOf = (
			list: DownstreamManifest[],
			label: (downstream: DownstreamManifest) => string,
		): Effect.Effect<DownstreamManifestOutcome[]> =>
			Effect.forEach(
				list,
				downstream =>
					checkDownstreamManifest(downstream, request).pipe(Effect.map(({ outcome, failure }) => {
						if (failure) {
							diagnostics.push({
								code: 'lookup-failed',
								severity: 'warning',
								message: `${label(downstream)}: ${failure}`,
							});
						}
						return outcome;
					})),
				{ concurrency: ioConcurrency },
			);
		const lookups = (pkg: Package): { destination: ManagerDestinationId; latest: RegistryLookup }[] => {
			const manager = this.managers.get(pkg.manager);
			const mapped = managerSpec(pkg.manager).destinations;
			if (!manager || !mapped || !publishable(pkg)) return [];
			const latest = manager.latest?.bind(manager);
			return [
				...(latest ? [{ destination: mapped.primary, latest }] : []),
				...mapped.secondary.flatMap(destination => {
					const latest = manager.secondaryLatest?.[destination];
					return latest ? [{ destination, latest }] : [];
				}),
			];
		};
		const pending = packages.filter(pkg =>
			lookups(pkg).length || (publishable(pkg) && pkg.downstreamManifests?.length)
		);
		const resolve = (pkg: Package) =>
			Effect.all([
				Effect.forEach(
					lookups(pkg),
					({ destination, latest }) =>
						latest(pkg, request, context).pipe(Effect.map(result => ({ destination, result }))),
					{ concurrency: ioConcurrency },
				),
				downstreamOutcomesOf(pkg.downstreamManifests ?? [], () => `${pkg.manager}:${pkg.name}`),
			], { concurrency: ioConcurrency }).pipe(Effect.flatMap(([results, checked]) =>
				Effect.sync(() => {
					const primary = managerSpec(pkg.manager).destinations?.primary;
					pkg.destinations = [
						...(pkg.destinations ?? []).filter(outcome => !isDownstreamManifestOutcome(outcome)),
						...checked,
					];
					for (const { destination, result } of results) {
						pkg.destinations = pkg.destinations?.map(outcome =>
							outcome.destination === destination ? registryOutcome(destination, result) : outcome
						);
						if (result._tag === 'LookupFailed') {
							diagnostics.push({
								code: 'lookup-failed',
								severity: 'warning',
								subject: { kind: 'package', key: packageId(pkg) },
								message: `${pkg.manager}:${pkg.name}: ${result.reason} from ${result.url}`,
							});
						}
						if (destination !== primary) continue;
						pkg.publicationStatus = publicationStatus(result);
						if (result.previousModule) pkg.previousModule = result.previousModule;
						if (result._tag === 'Published') pkg.published = result.version;
					}
				})
			));
		return Effect.gen(function*() {
			yield* Effect.forEach(pending, resolve, { concurrency: ioConcurrency, discard: true });
			const { destinations: _destinations, ...rest } = inventory;
			const repositoryDownstreamManifests = inventory.downstreamManifests ?? [];
			const destinations: DownstreamManifestOutcome[] = [];
			for (let offset = 0; offset < repositoryDownstreamManifests.length; offset += channelLookupBatchSize) {
				destinations.push(
					...yield* downstreamOutcomesOf(
						repositoryDownstreamManifests.slice(offset, offset + channelLookupBatchSize),
						downstream => downstream.manifest,
					),
				);
			}
			return {
				...rest,
				...(destinations.length ? { destinations } : {}),
				packages,
				diagnostics: uniqueDiagnostics([...inventory.diagnostics, ...diagnostics]),
			};
		});
	}
	canVerify(name: ManagerName): boolean {
		return Boolean(this.managers.get(name)?.verifyPublication);
	}
}
function unchecked<T extends object>(target: T): T & { state: 'unchecked' } {
	return { ...target, state: 'unchecked' };
}
function registryOutcome(destination: ManagerDestinationId, result: LookupOutcome): RegistryOutcome {
	return LookupOutcome.$match(result, {
		Published: ({ version }): RegistryOutcome => ({ destination, state: 'published', version }),
		Missing: (): RegistryOutcome => ({ destination, state: 'missing' }),
		LookupFailed: ({ reason }): RegistryOutcome => ({ destination, state: 'failed', reason }),
	});
}

export class Registry extends Context.Service<Registry, {
	readonly fetch: (url: string, init?: RequestInit) => Effect.Effect<Response, DomainError>;
}>()('beepboopbot/publication/Registry') {}

export function registryLayer(transport: Fetcher): Layer.Layer<Registry> {
	return Layer.succeed(Registry, {
		fetch: (url, init) =>
			fromPromise(signal =>
				transport(url, { ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal })
			),
	});
}
