import { NotificationDeliveryStore } from '@/notifications/adapters/d1/deliveries.ts';
import { NotificationDestinationStore } from '@/notifications/adapters/d1/destinations.ts';
import type { DeliveryStore, DestinationStore, NotificationAudit } from '@/notifications/notifications.ts';
import { AuditStore } from '@/persistence/d1/audit.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { sql } from '@/persistence/d1/database.ts';

export function d1NotificationStores(db: SqlDatabase | Sql): {
	readonly audit: NotificationAudit;
	readonly destinations: DestinationStore;
	readonly deliveries: DeliveryStore;
} {
	const statements = sql(db);
	const destinations = new NotificationDestinationStore(statements);
	const deliveries = new NotificationDeliveryStore(statements);
	return {
		audit: new AuditStore(statements),
		destinations: {
			list: destinations.list(),
			current: id => destinations.current(id),
			subscriptions: destinations.subscriptions(),
			save: (id, input, createdAt, revision) => destinations.save(id, input, createdAt, revision),
			remove: id => destinations.remove(id),
			setSubscription: (subscription, subscribed) => destinations.setSubscription(subscription, subscribed),
			subscribeNew: reference => destinations.subscribeNew(reference),
		},
		deliveries: {
			recent: deliveries.recent(),
			claim: id => deliveries.claim(id),
			stage: payload => deliveries.stage(payload),
			remainingLease: (claim, revision) => deliveries.remainingLease(claim, revision),
			record: (claim, record) => deliveries.record(claim, record),
			exhaust: id => deliveries.exhaust(id),
		},
	};
}
