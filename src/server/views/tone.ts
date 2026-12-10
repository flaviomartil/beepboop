import type { Status, Tone } from '@/contract/views.ts';
import { executionTone } from '@/contract/views.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import type { Readiness } from '@/domain/repository.ts';
import { readiness } from '@/domain/repository.ts';
import type { WinGetSubmissionState } from '@/domain/winget-submission.ts';
import type { DeliveryState, NotificationDelivery } from '@/notifications/notification.ts';
import type { ReleaseSetState, ReleaseSummary } from '@/release/domain/summaries.ts';
import { checksPolicy, executionStateLabel, releaseProgress } from '@/release/domain/summaries.ts';

export const submissionTone = {
	pending: 'waiting',
	open: 'active',
	merged: 'ok',
	closed: 'warn',
	failed: 'error',
} as const satisfies Record<WinGetSubmissionState, Tone>;

export const releaseSetTone = {
	succeeded: 'ok',
	attention: 'warn',
	'awaiting-approval': 'waiting',
	'in-progress': 'active',
} as const satisfies Record<ReleaseSetState, Tone>;

export const releaseSetLabels = {
	succeeded: 'succeeded',
	attention: 'needs attention',
	'awaiting-approval': 'waiting for you to publish',
	'in-progress': 'in progress',
} as const satisfies Record<ReleaseSetState, string>;

const deliveryTone = {
	pending: 'waiting',
	delivered: 'ok',
	failed: 'error',
} as const satisfies Record<DeliveryState, Tone>;

export function deliveryStatus(delivery: NotificationDelivery): Status {
	const label = delivery.state === 'delivered'
		? 'Delivered'
		: delivery.state === 'failed'
		? 'Failed'
		: `Retrying (${delivery.attempts})`;
	return { tone: deliveryTone[delivery.state], label };
}

export function shownReason(reason: string | undefined): string | undefined {
	return reason?.replace(/\b[0-9a-f]{32,64}\b/g, id => id.slice(0, 12));
}

function releaseState(release: ReleaseSummary): Status {
	const { latest } = release;
	const progress = releaseProgress(release);
	switch (progress.kind) {
		case 'publishing-automatically':
			return { tone: 'active', label: shownReason(latest.reason) ?? executionStateLabel(latest), detail: checksPolicy };
		case 'awaiting-approval':
			return { tone: 'warn', label: 'Waiting for you to publish' };
		case 'attention':
			return { tone: 'warn', label: 'Needs attention' };
		case 'in-progress':
			return { tone: 'active', label: 'In progress' };
		case 'waiting-to-start':
			return { tone: 'waiting', label: 'Waiting to start' };
		case 'verified':
			return { tone: 'ok', label: release.version ? `✓ ${release.version}` : '✓' };
		case 'publishing':
			return { tone: 'active', label: 'Publishing' };
		case 'prepared':
			return { tone: 'waiting', label: 'Prepared', detail: 'No release execution yet' };
		case 'execution':
			return { tone: executionTone[progress.state], label: executionStateLabel(latest) };
	}
}

export function releaseStatus(release: ReleaseSummary): Status {
	const status = releaseState(release);
	const count = release.publications.length
		? `${release.verified} of ${release.publications.length} required publications verified`
		: 'No required publications are configured for this stream. Workflow success alone does not establish release completeness.';
	return { ...status, detail: status.detail ? `${status.detail}\n${count}` : count };
}

export function executionLabel(operation: string): string {
	return operation === prepareOperation
		? 'Preparation execution'
		: operation === releaseOperation
		? 'Release execution'
		: `${operation} execution`;
}

const repositoryStatuses = {
	ready: { tone: 'ok', label: 'Configured' },
	suspended: { tone: 'warn', label: 'App access unavailable' },
	unconfigured: { tone: 'neutral', label: 'Not configured' },
	invalid: { tone: 'warn', label: 'Setup needed' },
} as const satisfies Record<Readiness['kind'], Status>;

export function repositoryStatus(repository: RepositoryRecord): Status {
	return repositoryStatuses[readiness(repository).kind];
}

export function destinationStatus(enabled: boolean): Status {
	return enabled ? { tone: 'ok', label: 'Enabled' } : { tone: 'neutral', label: 'Paused' };
}
