import { Schema } from 'effect';
import { packageVersionChangedEvent } from '@/domain/automation-events.ts';
import type { DeliveryProblem, VersionChangedPayload } from '@/domain/notification-delivery-payloads.ts';
import type { NotificationKind } from '@/domain/notification-kinds.ts';
import type { WatchedPackageReference } from '@/domain/watched-registries.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';
import { packagePageHref } from '@/publication/domain/links.ts';

export const deliveryStates = ['pending', 'delivered', 'failed'] as const;
export type DeliveryState = (typeof deliveryStates)[number];

// Matches max_retries of the beepboop-notifications consumer in wrangler.toml.
export const notificationQueueMaxRetries = 4;

export function notificationRetryDelaySeconds(attempts: number): number {
	return Math.min(3600, 30 * 2 ** (attempts - 1));
}

export type DeliveryOutcome =
	| { state: 'delivered' }
	| { state: 'failed'; problem: DeliveryProblem }
	| { state: 'retryable'; problem: DeliveryProblem };

export type DeliveryRecord =
	| { readonly state: 'delivered' }
	| { readonly state: 'pending'; readonly problem: DeliveryProblem }
	| { readonly state: 'failed'; readonly problem: DeliveryProblem };

export type DeliveryDecision =
	| { readonly kind: 'retry'; readonly record: DeliveryRecord; readonly delaySeconds: number }
	| { readonly kind: 'settle'; readonly record: DeliveryRecord };

export function deliveryDecision(outcome: DeliveryOutcome, attempts: number): DeliveryDecision {
	if (outcome.state !== 'retryable') return { kind: 'settle', record: outcome };
	if (attempts <= notificationQueueMaxRetries) {
		return {
			kind: 'retry',
			record: { state: 'pending', problem: outcome.problem },
			delaySeconds: notificationRetryDelaySeconds(attempts),
		};
	}
	return { kind: 'settle', record: { state: 'failed', problem: outcome.problem } };
}

export interface NotificationDeliveryMessage {
	deliveryId: string;
}
export const notificationDeliveryMessage: Schema.Codec<NotificationDeliveryMessage, unknown> = mutableStruct({
	deliveryId: Schema.String.check(Schema.isMinLength(1)),
});

export interface NotificationDestination {
	id: string;
	name: string;
	kind: NotificationKind;
	credential: string;
	subscribeNew: boolean;
	enabled: boolean;
	createdAt: number;
}
export type RevisedDestination = NotificationDestination & { revision: number };
export type DestinationSettings = Pick<NotificationDestination, 'kind' | 'credential' | 'enabled'>;
export function changesDeliveryTarget(previous: DestinationSettings, next: DestinationSettings): boolean {
	return previous.kind !== next.kind || previous.credential !== next.credential || previous.enabled !== next.enabled;
}
export interface NotificationSubscription extends WatchedPackageReference {
	destinationId: string;
}
export interface DeliveryFields {
	id: string;
	eventId: string;
	destinationId: string;
	payload: VersionChangedPayload | null;
	payloadError?: string;
	attempts: number;
	updatedAt: number;
}

export type NotificationDelivery =
	& DeliveryFields
	& (
		| { state: 'pending'; problem?: DeliveryProblem }
		| { state: 'delivered'; problem?: never }
		| { state: 'failed'; problem: DeliveryProblem }
	);

export interface ClaimedDelivery {
	readonly kind: 'claimed';
	readonly delivery: NotificationDelivery;
	readonly lease: string;
	readonly leaseUntil: number;
}

export type DeliveryClaim =
	| ClaimedDelivery
	| { readonly kind: 'busy'; readonly delaySeconds: number }
	| { readonly kind: 'settled' };

export function versionChanged(
	id: string,
	reference: WatchedPackageReference,
	previous: string | null,
	current: string,
): VersionChangedPayload {
	return {
		id,
		type: packageVersionChangedEvent,
		package: { registry: reference.registry, name: reference.name },
		version: { previous, current },
		url: packagePageHref(reference.registry, reference.name),
	};
}
