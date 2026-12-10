import { Effect } from 'effect';
import type { Actor } from '@/domain/audit.ts';
import type { DestinationInput } from '@/domain/notification-request-and-view-schemas.ts';
import type { NotificationSubscription } from '@/notifications/notification.ts';
import type { Notifications } from '@/notifications/notifications.ts';

export function listNotifications(notifications: Notifications) {
	return Effect.all({
		destinations: notifications.destinations(),
		subscriptions: notifications.subscriptions(),
		deliveries: notifications.recent(),
	});
}

export function saveDestination(notifications: Notifications, destination: DestinationInput, actor: Actor) {
	return notifications.saveDestination(destination, actor).pipe(Effect.map(id => ({ id })));
}

export function removeDestination(notifications: Notifications, id: string, actor: Actor) {
	return notifications.removeDestination(id, actor).pipe(Effect.as({ ok: true }));
}

export function setSubscription(
	notifications: Notifications,
	input: NotificationSubscription & { readonly subscribed: boolean },
	actor: Actor,
) {
	return notifications.setSubscription(input, input.subscribed, actor).pipe(Effect.as({ ok: true }));
}
