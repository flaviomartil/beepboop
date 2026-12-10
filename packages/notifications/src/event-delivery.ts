import { Effect } from 'effect';
import { packageVersionChangedEvent, releaseAutomationEvent } from '@/domain/automation-events.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import { readiness, requireReady } from '@/domain/repository.ts';
import type { WatchedPackageReference } from '@/domain/watched-registries.ts';
import { parseWatchedPackage } from '@/domain/watched-registries.ts';
import type { ReleaseEvents } from '@/notifications/adapters/d1/events.ts';
import { matchesSubscription } from '@/notifications/subscriptions.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import type { AutomationEvent, Execution, SubscriptionDelivery } from '@/release/domain/execution/types.ts';
import { subscriptionIssueId } from '@/release/domain/identity-keys.ts';

export interface EventDelivery {
	readonly events: ReleaseEvents;
	readonly repositories: Effect.Effect<RepositoryRecord[], DomainError>;
	readonly repository: (id: number) => Effect.Effect<RepositoryRecord | undefined, DomainError>;
	readonly packagePublished: (
		repositoryId: number,
		reference: WatchedPackageReference,
		version: string,
	) => Effect.Effect<void, DomainError>;
	readonly openIssue: (
		repository: ReadyRepository,
		deliveryId: string,
		issue: { title: string; body: string },
	) => Effect.Effect<void, DomainError>;
	readonly enqueue: (repository: ReadyRepository, execution: Execution) => Effect.Effect<void, DomainError>;
}

export const deliverPending = Effect.fnUntraced(function*(delivery: EventDelivery) {
	for (const pending of yield* delivery.events.pending()) {
		const delivered = yield* Effect.gen(function*() {
			const repository = yield* delivery.repository(pending.repositoryId);
			if (!repository) return yield* precondition('Repository unavailable');
			const ready = yield* requireReady(repository);
			if ('issue' in pending) {
				yield* delivery.openIssue(ready, pending.id, pending.issue);
			} else yield* delivery.enqueue(ready, pending.execution);
		}).pipe(Effect.as(true), Effect.orElseSucceed(() => false));
		yield* delivery.events.settle(pending.id, delivered);
	}
});

export const deliverEvent = Effect.fnUntraced(function*(delivery: EventDelivery, event: AutomationEvent) {
	if (
		event.event === releaseAutomationEvent
		&& (!event.release || event.release.repository.name !== event.source
			|| event.release.version !== event.version)
	) {
		return yield* precondition('Release event requires its upstream identity');
	}
	const deliveries: SubscriptionDelivery[] = [];
	const reference = event.event === packageVersionChangedEvent ? parseWatchedPackage(event.source) : undefined;
	const published = reference && event.version ? { reference, version: event.version } : undefined;
	const repositories = yield* delivery.repositories;
	const upstream = event.event === releaseAutomationEvent ? event.release : undefined;
	const sourceStreams = upstream
		&& repositories.find(repository =>
			repository.id === upstream.repository.id && repository.name === upstream.repository.name
		)?.configuration?.streams;
	const sourceStream = upstream && sourceStreams && Object.hasOwn(sourceStreams, upstream.stream)
		? sourceStreams[upstream.stream]
		: undefined;
	for (const stored of repositories) {
		const state = readiness(stored);
		if (state.kind !== 'ready') continue;
		const repository = state.repository;
		if (
			published
			&& repository.inventory.packages.some(pkg =>
				pkg.manager === published.reference.registry && pkg.name === published.reference.name
			)
		) {
			yield* delivery.packagePublished(repository.id, published.reference, published.version);
		}
		for (const subscription of repository.configuration.subscriptions) {
			if (!matchesSubscription(subscription, event, sourceStream)) continue;
			if ('issue' in subscription) {
				if (!event.version) continue;
				const id = yield* subscriptionIssueId(repository.id, subscription.id, event.id);
				deliveries.push({
					id,
					eventId: event.id,
					repositoryId: repository.id,
					issue: {
						title: subscription.issue.title.replaceAll('{version}', event.version),
						body: subscription.issue.body.replaceAll('{version}', event.version),
					},
				});
				continue;
			}
			const execution = yield* (
				createExecution(repository, {
					stream: subscription.stream,
					operation: subscription.operation,
					trigger: { kind: 'subscription', subscriptionId: subscription.id, eventId: event.id },
					sourceSha: repository.sha,
					version: event.version,
					upstreamRelease: event.release,
				})
			);
			deliveries.push({ id: execution.id, eventId: event.id, repositoryId: repository.id, execution });
		}
	}
	yield* delivery.events.queue(event, deliveries);
	yield* deliverPending(delivery);
});
