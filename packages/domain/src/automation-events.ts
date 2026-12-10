export const releaseAutomationEvent = 'release' as const;
export const packageVersionChangedEvent = 'package.version.changed';
export const automationEventKinds = [releaseAutomationEvent, 'workflow_run', packageVersionChangedEvent] as const;
export type AutomationEventKind = (typeof automationEventKinds)[number];
