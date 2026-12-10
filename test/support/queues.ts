import type { NotificationDeliveryMessage } from '@/notifications/notification.ts';
import type { NotificationQueue, NotificationQueueMessage } from '@/notifications/notifications.ts';

export class FakeNotificationQueue implements NotificationQueue {
	readonly sent: NotificationDeliveryMessage[] = [];
	async sendBatch(messages: Iterable<MessageSendRequest<NotificationDeliveryMessage>>): Promise<void> {
		for (const message of messages) this.sent.push(message.body);
	}
	take(): NotificationDeliveryMessage[] {
		return this.sent.splice(0);
	}
}

export type QueueDecision = { kind: 'pending' } | { kind: 'acked' } | { kind: 'retried'; delaySeconds: number };

export class FakeQueueMessage implements NotificationQueueMessage {
	decision: QueueDecision = { kind: 'pending' };
	constructor(readonly body: unknown, readonly attempts = 1) {}
	ack(): void {
		this.decision = { kind: 'acked' };
	}
	retry(options: { delaySeconds: number }): void {
		this.decision = { kind: 'retried', delaySeconds: options.delaySeconds };
	}
}
