import { Effect } from 'effect';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { slackMessage } from '@/notifications/adapters/http/slack-message.ts';
import type { NotificationPoster, PostResult } from '@/notifications/send.ts';

export const notificationUserAgent = 'beepboop notifications';
const notificationTimeout = 10_000;

export function fetchNotificationPoster(request: Fetcher): NotificationPoster {
	return {
		post: (kind, url, payload, remainingLease = notificationTimeout) =>
			fromPromise(signal =>
				request(url, {
					method: 'POST',
					redirect: 'manual',
					signal: AbortSignal.any([signal, AbortSignal.timeout(Math.min(notificationTimeout, remainingLease))]),
					headers: {
						'Content-Type': 'application/json',
						'Idempotency-Key': payload.id,
						'User-Agent': notificationUserAgent,
					},
					body: JSON.stringify(kind === 'slack' ? slackMessage(payload) : payload),
				})
			).pipe(
				Effect.flatMap(response =>
					Effect.promise(() => response.body?.cancel().catch(() => undefined) ?? Promise.resolve()).pipe(
						Effect.as<PostResult>({ kind: 'responded', status: response.status }),
					)
				),
				Effect.orElseSucceed((): PostResult => ({ kind: 'unreachable' })),
			),
	};
}
