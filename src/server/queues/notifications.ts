import { Context, Effect, Layer } from 'effect';
import type { AutomationBindings } from '@/automation/service.ts';
import { Automation, applicationLayer } from '@/automation/service.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { logRecovered } from '@/domain/problems/failure-log.ts';
import { jsonLogging } from '@/kernel/logging/json-logging.ts';
import { notificationRetryDelaySeconds } from '@/notifications/notification.ts';
import type { NotificationQueueMessage } from '@/notifications/notifications.ts';
import { parseBindings } from '@/server/bindings.ts';

export const notificationDeadLetterQueue = 'beepboop-notifications-dead-letters';

export interface NotificationQueueBatch {
	readonly queue: string;
	readonly messages: readonly NotificationQueueMessage[];
}

export class NotificationQueueConsumer extends Context.Service<NotificationQueueConsumer, {
	readonly consume: (batch: NotificationQueueBatch) => Effect.Effect<void, DomainError>;
}>()('beepboop/server/NotificationQueueConsumer') {
	static readonly layer = Layer.effect(
		NotificationQueueConsumer,
		Effect.gen(function*() {
			const automation = yield* Automation;
			return NotificationQueueConsumer.of({
				consume: batch =>
					Effect.forEach(batch.messages, message => {
						const notifications = automation.notifications();
						const work = batch.queue === notificationDeadLetterQueue
							? notifications.exhausted(message)
							: notifications.deliver(message);
						return work.pipe(
							Effect.tapError(() =>
								Effect.sync(() => message.retry({ delaySeconds: notificationRetryDelaySeconds(message.attempts) }))
							),
							logRecovered('notification.delivery.failed', { queue: batch.queue }),
						);
					}, { discard: true }),
			});
		}),
	);
}

export function consumeNotificationQueue(batch: NotificationQueueBatch, env: AutomationBindings): Promise<void> {
	return Effect.runPromise(
		parseBindings(env).pipe(
			Effect.flatMap(parsed =>
				NotificationQueueConsumer.use(consumer => consumer.consume(batch)).pipe(
					Effect.provide(NotificationQueueConsumer.layer.pipe(Layer.provide(applicationLayer(parsed)))),
				)
			),
			Effect.provide(jsonLogging),
		),
	);
}
