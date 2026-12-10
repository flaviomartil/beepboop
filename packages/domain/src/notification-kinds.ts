export const notificationKinds = ['slack', 'http'] as const;
export type NotificationKind = (typeof notificationKinds)[number];
export const notificationKindLabels = {
	slack: 'Slack',
	http: 'HTTP webhook',
} as const satisfies Record<NotificationKind, string>;
