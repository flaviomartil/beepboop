import type { World } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import { CredentialStore } from '@/credentials/adapters/d1/credentials.ts';
import type { Actor } from '@/domain/audit.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { d1NotificationStores } from '@/notifications/adapters/d1/notification-stores.ts';
import { fetchNotificationPoster } from '@/notifications/adapters/http/notification-poster.ts';
import { Notifications } from '@/notifications/notifications.ts';

export interface TestNotificationOptions {
	readonly request?: Fetcher;
	readonly reveal?: (alias: string, actor: Actor) => Effect.Effect<string, DomainError>;
}

export function testNotifications(world: World, options: TestNotificationOptions = {}): Notifications {
	const credentials = new CredentialStore(world.db);
	return new Notifications({
		...d1NotificationStores(world.db),
		credentials: { reveal: options.reveal ?? (() => Effect.succeed('https://example.test/hook')) },
		credentialStored: alias => credentials.activeVersion(alias).pipe(Effect.map(version => version !== undefined)),
		poster: fetchNotificationPoster(options.request ?? world.network.fetch),
		queue: world.notificationQueue,
	});
}
