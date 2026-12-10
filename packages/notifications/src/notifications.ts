import { Clock, Effect } from 'effect';
import type { CredentialReader } from '@/credentials/vault.ts';
import type { Actor, AuditAction } from '@/domain/audit.ts';
import type { VersionChangedPayload } from '@/domain/notification-delivery-payloads.ts';
import type { DestinationInput } from '@/domain/notification-request-and-view-schemas.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { conflict, precondition } from '@/domain/problems/domain-error.ts';
import type { WatchedPackageReference } from '@/domain/watched-registries.ts';
import { formatWatchedPackage } from '@/domain/watched-registries.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import type {
	ClaimedDelivery,
	DeliveryClaim,
	DeliveryRecord,
	NotificationDelivery,
	NotificationDeliveryMessage,
	NotificationDestination,
	NotificationSubscription,
	RevisedDestination,
} from '@/notifications/notification.ts';
import {
	changesDeliveryTarget,
	deliveryDecision,
	notificationDeliveryMessage,
	notificationRetryDelaySeconds,
} from '@/notifications/notification.ts';
import type { NotificationPoster } from '@/notifications/send.ts';
import { send } from '@/notifications/send.ts';

export interface NotificationQueue {
	sendBatch(messages: Iterable<MessageSendRequest<NotificationDeliveryMessage>>): Promise<unknown>;
}
export interface NotificationQueueMessage {
	readonly body: unknown;
	readonly attempts: number;
	ack(): void;
	retry(options: { delaySeconds: number }): void;
}

export interface DestinationStore {
	readonly list: Effect.Effect<NotificationDestination[], DomainError>;
	current(id: string): Effect.Effect<RevisedDestination | undefined, DomainError>;
	readonly subscriptions: Effect.Effect<NotificationSubscription[], DomainError>;
	save(
		id: string,
		input: DestinationInput,
		createdAt: number,
		revision: { readonly expected: number | null; readonly next: number },
	): Effect.Effect<boolean, DomainError>;
	remove(id: string): Effect.Effect<void, DomainError>;
	setSubscription(subscription: NotificationSubscription, subscribed: boolean): Effect.Effect<void, DomainError>;
	subscribeNew(reference: WatchedPackageReference): Effect.Effect<void, DomainError>;
}

export interface DeliveryStore {
	readonly recent: Effect.Effect<NotificationDelivery[], DomainError>;
	claim(id: string): Effect.Effect<DeliveryClaim, DomainError>;
	stage(payload: VersionChangedPayload): Effect.Effect<string[], DomainError>;
	remainingLease(claim: ClaimedDelivery, revision: number): Effect.Effect<number, DomainError>;
	record(claim: ClaimedDelivery, record: DeliveryRecord): Effect.Effect<boolean, DomainError>;
	exhaust(id: string): Effect.Effect<number | undefined, DomainError>;
}

export interface NotificationAudit {
	record(actor: Actor, action: AuditAction, target: string): Effect.Effect<void, DomainError>;
}

export interface NotificationPorts {
	readonly audit: NotificationAudit;
	readonly destinations: DestinationStore;
	readonly deliveries: DeliveryStore;
	readonly credentials: CredentialReader['Service'];
	readonly credentialStored: (alias: string) => Effect.Effect<boolean, DomainError>;
	readonly poster: NotificationPoster;
	readonly queue: NotificationQueue;
}

export class Notifications {
	constructor(private readonly ports: NotificationPorts) {}
	destinations(): Effect.Effect<NotificationDestination[], DomainError> {
		return this.ports.destinations.list;
	}
	subscriptions(): Effect.Effect<NotificationSubscription[], DomainError> {
		return this.ports.destinations.subscriptions;
	}
	recent(): Effect.Effect<NotificationDelivery[], DomainError> {
		return this.ports.deliveries.recent;
	}
	saveDestination(input: DestinationInput, actor: Actor): Effect.Effect<string, DomainError> {
		return Effect.gen({ self: this }, function*() {
			if (!(yield* this.ports.credentialStored(input.credential))) {
				return yield* precondition('Store the webhook URL under this credential alias before using it');
			}
			const id = input.id ?? crypto.randomUUID();
			const current = yield* this.ports.destinations.current(id);
			const revision = current === undefined
				? { expected: null, next: 0 }
				: { expected: current.revision, next: current.revision + Number(changesDeliveryTarget(current, input)) };
			const saved = yield* this.ports.destinations.save(id, input, yield* Clock.currentTimeMillis, revision);
			if (!saved) return yield* conflict('stale-revision', 'The destination changed while saving; save it again');
			yield* this.ports.audit.record(actor, 'notification.save', id);
			return id;
		});
	}
	removeDestination(id: string, actor: Actor): Effect.Effect<void, DomainError> {
		return this.ports.destinations.remove(id).pipe(
			Effect.andThen(this.ports.audit.record(actor, 'notification.remove', id)),
		);
	}
	setSubscription(
		subscription: NotificationSubscription,
		subscribed: boolean,
		actor: Actor,
	): Effect.Effect<void, DomainError> {
		return this.ports.destinations.setSubscription(subscription, subscribed).pipe(Effect.andThen(
			this.ports.audit.record(
				actor,
				subscribed ? 'notification.subscribe' : 'notification.unsubscribe',
				`${formatWatchedPackage(subscription)} ${subscription.destinationId}`,
			),
		));
	}
	subscribeNew(reference: WatchedPackageReference): Effect.Effect<void, DomainError> {
		return this.ports.destinations.subscribeNew(reference);
	}
	stage(payload: VersionChangedPayload): Effect.Effect<void, DomainError> {
		return this.ports.deliveries.stage(payload).pipe(
			Effect.flatMap(ids =>
				ids.length
					? fromPromise(() =>
						this.ports.queue.sendBatch(
							ids.map(deliveryId => ({ body: { deliveryId } satisfies NotificationDeliveryMessage })),
						)
					)
					: Effect.void
			),
		);
	}
	deliver(message: NotificationQueueMessage): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const parsed = safeDecode(notificationDeliveryMessage, message.body);
			if (!parsed.success) return message.ack();
			const claim = yield* this.ports.deliveries.claim(parsed.data.deliveryId);
			if (claim.kind === 'settled') return message.ack();
			if (claim.kind === 'busy') return message.retry({ delaySeconds: claim.delaySeconds });
			const { delivery } = claim;
			const destination = yield* this.ports.destinations.current(delivery.destinationId);
			const outcome = yield* send(
				{
					credentials: this.ports.credentials,
					poster: this.ports.poster,
					remainingLease: revision => this.ports.deliveries.remainingLease(claim, revision),
				},
				delivery,
				destination,
			);
			const attempts = Math.max(message.attempts, delivery.attempts);
			const decision = deliveryDecision(outcome, attempts);
			if (!(yield* this.ports.deliveries.record(claim, decision.record))) {
				return message.retry({ delaySeconds: notificationRetryDelaySeconds(attempts) });
			}
			return decision.kind === 'retry' ? message.retry({ delaySeconds: decision.delaySeconds }) : message.ack();
		});
	}
	exhausted(message: NotificationQueueMessage): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const parsed = safeDecode(notificationDeliveryMessage, message.body);
			if (parsed.success) {
				const body = parsed.data;
				const delaySeconds = yield* this.ports.deliveries.exhaust(body.deliveryId);
				// A dead letter cannot retry on its own queue. Give an active lease time to settle on the primary queue.
				if (delaySeconds !== undefined) {
					yield* fromPromise(() => this.ports.queue.sendBatch([{ body, delaySeconds }]));
				}
			}
			message.ack();
		});
	}
}
