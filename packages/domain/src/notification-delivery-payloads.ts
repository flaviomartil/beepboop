import { Schema } from 'effect';
import { packageVersionChangedEvent } from '@/domain/automation-events.ts';
import type { WatchedPackageReference } from '@/domain/watched-registries.ts';
import { watchedRegistries } from '@/domain/watched-registries.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';

export const fixedDeliveryProblems = [
	'invalid-payload',
	'destination-unavailable',
	'destination-removed',
	'destination-changed',
	'credential-unavailable',
	'credential-not-https-url',
	'credential-not-slack-webhook',
	'request-failed',
	'attempts-exhausted',
	'staged-before-queued-delivery',
] as const;
export type DeliveryProblem =
	| { kind: (typeof fixedDeliveryProblems)[number] }
	| { kind: 'http-status'; status: number };
export const deliveryProblem: Schema.Codec<DeliveryProblem, unknown> = Schema.Union([
	mutableStruct({ kind: Schema.Literals(fixedDeliveryProblems) }),
	mutableStruct({ kind: Schema.Literal('http-status'), status: Schema.Int }),
]);
const deliveryProblemLabels = {
	'invalid-payload': 'Invalid notification payload',
	'destination-unavailable': 'Destination unavailable',
	'destination-removed': 'Destination removed',
	'destination-changed': 'Destination changed before sending',
	'credential-unavailable': 'Webhook credential unavailable',
	'credential-not-https-url': 'Credential is not an HTTPS URL',
	'credential-not-slack-webhook': 'Credential is not a Slack webhook URL',
	'request-failed': 'Request failed',
	'attempts-exhausted': 'Delivery attempts exhausted',
	'staged-before-queued-delivery': 'Staged before queued delivery and never sent',
} as const satisfies Record<(typeof fixedDeliveryProblems)[number], string>;
export function deliveryProblemLabel(problem: DeliveryProblem): string {
	return problem.kind === 'http-status' ? `HTTP ${problem.status}` : deliveryProblemLabels[problem.kind];
}

export interface VersionChangedPayload {
	id: string;
	type: typeof packageVersionChangedEvent;
	package: WatchedPackageReference;
	version: { previous: string | null; current: string };
	url: string;
}
export const versionChangedPayload: Schema.Codec<VersionChangedPayload, unknown> = mutableStruct({
	id: Schema.String,
	type: Schema.Literal(packageVersionChangedEvent),
	package: mutableStruct({ registry: Schema.Literals(watchedRegistries), name: Schema.String }),
	version: mutableStruct({ previous: Schema.NullOr(Schema.String), current: Schema.String }),
	url: Schema.String,
});
