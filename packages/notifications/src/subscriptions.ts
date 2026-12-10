import { releaseAutomationEvent } from '@/domain/automation-events.ts';
import { previousReleaseStageName } from '@/domain/configuration/legacy-names.ts';
import type { Stream, Subscription } from '@/domain/configuration/schema.ts';
import { matchesPublication } from '@/domain/package-identity.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { AutomationEvent } from '@/release/domain/execution/types.ts';

const legacyRefPublication = `refs:${previousReleaseStageName}`;
const releaseRefPublication = `refs:${releaseOperation}`;

function matchesSubscriptionPublication(reference: string, event: AutomationEvent, sourceStream?: Stream): boolean {
	if (!event.release) return false;
	const { publications } = event.release;
	const matches = publications.filter(publication => matchesPublication(reference, publication));
	if (matches.length) return matches.some(publication => publication.outcome === 'succeeded');
	return reference === legacyRefPublication && event.event === releaseAutomationEvent
		&& !(sourceStream && Object.hasOwn(sourceStream.workflows, previousReleaseStageName))
		&& publications.some(publication =>
			publication.id === releaseRefPublication && publication.manager === 'workflow'
			&& publication.name === event.source && publication.outcome === 'succeeded'
		);
}

export function matchesSubscription(
	subscription: Subscription,
	event: AutomationEvent,
	sourceStream?: Stream,
): boolean {
	return subscription.source === event.source && subscription.event === event.event
		&& (!subscription.workflow || subscription.workflow === event.workflow)
		&& (!subscription.sourceStream || subscription.sourceStream === event.release?.stream)
		&& (!subscription.sourceGroup || subscription.sourceGroup === event.release?.group)
		&& (!subscription.publication || matchesSubscriptionPublication(subscription.publication, event, sourceStream));
}
