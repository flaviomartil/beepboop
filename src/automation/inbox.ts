import { Clock, Context, Effect, Layer } from 'effect';
import { Automation } from '@/automation/service.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { InboxEvent } from '@/github/webhooks.ts';
import type { InboxEntry } from '@/release/adapters/do/keys.ts';
import { AlarmPlanner } from '@/release/services/coordinator/alarm-planner.ts';
import { InboxQueue } from '@/release/services/coordinator/retry-queue.ts';

function deprecatedKindWarning({ delivery, event }: InboxEntry): Effect.Effect<void> {
	if (!('deprecatedKind' in event)) return Effect.void;
	return Effect.logWarning('inbox.deprecated').pipe(
		Effect.annotateLogs({ delivery, kind: event.deprecatedKind, replacement: event.kind }),
	);
}

export class InboxRouter extends Context.Service<InboxRouter, {
	readonly route: (entry: InboxEntry) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/InboxRouter') {
	static readonly layer = Layer.effect(
		InboxRouter,
		Effect.map(
			Automation,
			automation =>
				InboxRouter.of({
					route: entry =>
						deprecatedKindWarning(entry).pipe(
							Effect.andThen(automation.receive(entry.delivery, entry.repositoryId, entry.event)),
						),
				}),
		),
	);
}

export class Inbox extends Context.Service<Inbox, {
	readonly accept: (delivery: string, repositoryId: number, event: InboxEvent) => Effect.Effect<void, DomainError>;
	readonly drain: (now: number) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/Inbox') {
	static readonly layer = Layer.effect(
		Inbox,
		Effect.gen(function*() {
			const planner = yield* AlarmPlanner;
			const queue = yield* InboxQueue;
			const router = yield* InboxRouter;
			return Inbox.of({
				accept: Effect.fnUntraced(function*(delivery: string, repositoryId: number, event: InboxEvent) {
					const clock = yield* Clock.Clock;
					if (yield* queue.has(delivery)) return;
					const now = clock.currentTimeMillisUnsafe();
					yield* queue.add(delivery, { delivery, repositoryId, event, attempts: 0, due: now });
					yield* planner.arm(now);
				}),
				drain: now => queue.drain(now, entry => router.route(entry).pipe(Effect.as(undefined))),
			});
		}),
	);
}
