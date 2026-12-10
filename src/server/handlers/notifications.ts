import type { AutomationService } from '@/automation/service.ts';
import { routes } from '@/contract/routes.ts';
import {
	listNotifications,
	removeDestination,
	saveDestination,
	setSubscription,
} from '@/notifications/http/notifications.ts';
import type { WatchEndpoints } from '@/notifications/http/packages.ts';
import { clearManualPackageWatch, watchPackage } from '@/notifications/http/packages.ts';
import { AuditStore } from '@/persistence/d1/audit.ts';
import { admin } from '@/server/handlers/kit.ts';

function watchEndpoints(service: AutomationService): WatchEndpoints {
	return {
		watches: service.watchedPackages(),
		audit: new AuditStore(service.store.db),
		notifications: service.notifications(),
	};
}

export const notificationEndpoints = {
	notificationsList: admin(routes.notificationsList, (_, { service }) => listNotifications(service.notifications())),
	notificationsSave: admin(
		routes.notificationsSave,
		(input, { service, adminActor }) => saveDestination(service.notifications(), input.destination, adminActor),
	),
	notificationsRemove: admin(
		routes.notificationsRemove,
		(input, { service, adminActor }) => removeDestination(service.notifications(), input.id, adminActor),
	),
	watchedPackagesAdd: admin(
		routes.watchedPackagesAdd,
		(input, { service, adminActor }) => watchPackage(watchEndpoints(service), input, adminActor),
	),
	watchedPackagesRemove: admin(
		routes.watchedPackagesRemove,
		(input, { service, adminActor }) => clearManualPackageWatch(watchEndpoints(service), input, adminActor),
	),
	notificationsSubscription: admin(
		routes.notificationsSubscription,
		(input, { service, adminActor }) => setSubscription(service.notifications(), input, adminActor),
	),
} as const;
