import { Schema } from 'effect';
import { jsrPackageNamePattern, npmPackageNamePattern } from '@/domain/catalog.ts';
import { credentialAlias } from '@/domain/credential-names.ts';
import { notificationDestinationIdPattern } from '@/domain/destinations.ts';
import { deliveryProblem, versionChangedPayload } from '@/domain/notification-delivery-payloads.ts';
import { notificationKinds } from '@/domain/notification-kinds.ts';
import type { WatchedRegistry } from '@/domain/watched-registries.ts';
import { watchedRegistries } from '@/domain/watched-registries.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { looseStruct, mapped, matchesPattern, mutableArray, mutableStruct, refined } from '@/kernel/schema/structs.ts';

const packageNames: Record<WatchedRegistry, RegExp> = {
	npm: npmPackageNamePattern,
	jsr: jsrPackageNamePattern,
};
export const watchInput = refined(
	mutableStruct({
		registry: Schema.Literals(watchedRegistries),
		name: mapped(Schema.String, Schema.String, value => value.trim(), value => value).check(Schema.isMinLength(1))
			.check(Schema.isMaxLength(214)),
	}),
	input => packageNames[input.registry].test(input.name),
	{ message: 'Invalid package name', path: ['name'] },
);

export const destinationInput = mutableStruct({
	id: Schema.optional(Schema.String.check(matchesPattern(notificationDestinationIdPattern))),
	name: mapped(Schema.String, Schema.String, value => value.trim(), value => value).check(Schema.isMinLength(1)).check(
		Schema.isMaxLength(80),
	),
	kind: Schema.Literals(notificationKinds),
	credential: credentialAlias,
	subscribeNew: Schema.Boolean,
	enabled: Schema.Boolean,
});
export type DestinationInput = Decoded<typeof destinationInput>;
export const subscriptionInput = mutableStruct({
	destinationId: Schema.String.check(Schema.isMinLength(1)),
	registry: Schema.Literals(watchedRegistries),
	name: Schema.String.check(Schema.isMinLength(1)),
	subscribed: Schema.Boolean,
});

export const destinationView = looseStruct({
	id: Schema.String,
	name: Schema.String,
	kind: Schema.Literals(notificationKinds),
	credential: Schema.String,
	subscribeNew: Schema.Boolean,
	enabled: Schema.Boolean,
});
const deliveryViewFields = {
	id: Schema.String,
	eventId: Schema.String,
	destinationId: Schema.String,
	payload: Schema.NullOr(versionChangedPayload),
	payloadError: Schema.optional(Schema.String),
	attempts: Schema.Finite,
	updatedAt: Schema.Finite,
};
export const notificationDeliveryView = Schema.Union([
	looseStruct({ ...deliveryViewFields, state: Schema.Literal('pending'), problem: Schema.optional(deliveryProblem) }),
	looseStruct({ ...deliveryViewFields, state: Schema.Literal('delivered') }),
	looseStruct({ ...deliveryViewFields, state: Schema.Literal('failed'), problem: deliveryProblem }),
]);
export const notificationsView = looseStruct({
	destinations: mutableArray(destinationView),
	subscriptions: mutableArray(
		looseStruct({
			destinationId: Schema.String,
			registry: Schema.Literals(watchedRegistries),
			name: Schema.String,
		}),
	),
	deliveries: mutableArray(notificationDeliveryView),
});
export type NotificationsView = Decoded<typeof notificationsView>;
