import { Clock, Effect } from 'effect';
import { packageVersionChangedEvent } from '@/domain/automation-events.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { recover } from '@/domain/problems/classify.ts';
import { decodeError } from '@/domain/problems/decoding.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { WatchedPackageReference, WatchedRegistry } from '@/domain/watched-registries.ts';
import { formatWatchedPackage } from '@/domain/watched-registries.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import type { WatchedPackageStore } from '@/notifications/adapters/d1/watched-packages.ts';
import { versionChanged } from '@/notifications/notification.ts';
import type { Notifications } from '@/notifications/notifications.ts';
import type { WatchedPackage } from '@/notifications/watched-package.ts';
import { watchlist } from '@/notifications/watchlist.ts';
import { jsrLatest } from '@/publication/registries/jsr.ts';
import { npmLatest } from '@/publication/registries/npm.ts';
import type { LookupOutcome } from '@/publication/registries/outcome.ts';
import { VerificationOutcome } from '@/publication/registries/outcome.ts';
import type { AutomationEvent } from '@/release/domain/execution/types.ts';

const lookups: Record<WatchedRegistry, (name: string, request: Fetcher) => Effect.Effect<LookupOutcome>> = {
	npm: npmLatest,
	jsr: jsrLatest,
};

export function watchedPackages(
	store: WatchedPackageStore,
	repositories: RepositoryRecord[],
): Effect.Effect<WatchedPackage[], DomainError> {
	return Effect.gen(function*() {
		const listed = new Map(watchlist(repositories).map(entry => [formatWatchedPackage(entry), entry]));
		const watches = new Map<string, WatchedPackage>();
		for (const state of yield* store.list()) {
			const entry = listed.get(formatWatchedPackage(state));
			if (!entry && !state.manual) continue;
			watches.set(formatWatchedPackage(state), {
				...state,
				publishers: entry?.publishers ?? [],
				dependents: entry?.dependents ?? [],
			});
		}
		for (const [id, entry] of listed) {
			if (!watches.has(id)) {
				watches.set(id, { ...entry, manual: false, release: { kind: 'unseen' }, lastCheck: { kind: 'never' } });
			}
		}
		return [...watches.values()].sort((a, b) => formatWatchedPackage(a).localeCompare(formatWatchedPackage(b)));
	});
}

export function addWatch(
	store: WatchedPackageStore,
	notifications: Pick<Notifications, 'subscribeNew'>,
	reference: WatchedPackageReference,
	manual: boolean,
): Effect.Effect<void, DomainError> {
	return Effect.gen(function*() {
		const inserted = yield* store.insert(reference, manual, yield* Clock.currentTimeMillis);
		if (inserted) {
			yield* notifications.subscribeNew(reference);
		} else if (manual) {
			yield* store.markManual(reference);
		}
	});
}

export function clearManualWatch(
	store: WatchedPackageStore,
	reference: WatchedPackageReference,
): Effect.Effect<void, DomainError> {
	return store.clearManual(reference);
}

export function packageEventId(reference: WatchedPackageReference, version: string): string {
	return `package:${formatWatchedPackage(reference)}@${version}`;
}

export function pollPackages(
	store: WatchedPackageStore,
	repositories: RepositoryRecord[],
	request: Fetcher,
	emit: (event: AutomationEvent) => Effect.Effect<void, DomainError>,
	notifications: Pick<Notifications, 'subscribeNew' | 'stage'>,
): Effect.Effect<void, DomainError> {
	return Effect.gen(function*() {
		const now = yield* Clock.currentTimeMillis;
		for (const watch of yield* watchedPackages(store, repositories)) {
			yield* addWatch(store, notifications, watch, false);
			const latest = yield* lookups[watch.registry](watch.name, request).pipe(
				recover(error => Effect.succeed(VerificationOutcome.LookupFailed({ url: '', reason: decodeError(error) }))),
			);
			if (latest._tag !== 'Published') {
				yield* store.unpublished(
					watch,
					now,
					latest._tag === 'Missing' ? { kind: 'missing' } : { kind: 'lookup-failed', reason: latest.reason },
				);
				continue;
			}
			const previous = watch.release.kind === 'seen' ? watch.release.version : null;
			const firstRelease = watch.release.kind === 'awaiting-first-release';
			if (firstRelease || (previous !== null && previous !== latest.version)) {
				const id = packageEventId(watch, latest.version);
				yield* emit({
					id,
					source: formatWatchedPackage(watch),
					event: packageVersionChangedEvent,
					version: latest.version,
				});
				yield* notifications.stage(versionChanged(id, watch, previous, latest.version));
			}
			yield* store.published(watch, latest.version, now);
		}
	});
}
