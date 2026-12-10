import { Schema } from 'effect';
import { workflowFilePattern } from '@/domain/catalog.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mapped, matchesPattern, mutableArray, refined, strictStruct } from '@/kernel/schema/structs.ts';

const startOrigins = ['action', 'dashboard', 'cli'] as const;
export type StartOrigin = typeof startOrigins[number];
export const startOriginSchema = Schema.Literals(startOrigins);
export const configurableStarts = ['action'] as const;
export type ConfigurableStart = typeof configurableStarts[number];
export const releaseStart = strictStruct({
	via: Schema.Literal('action'),
	workflow: Schema.String.check(matchesPattern(workflowFilePattern)),
});
export type ReleaseStart = Decoded<typeof releaseStart>;
const releaseStartInput = Schema.Union([
	releaseStart,
	strictStruct({ via: Schema.Literal('dashboard') }),
	strictStruct({ via: Schema.Literal('cli') }),
]);
export function configurableStartsOnly(starts: readonly Decoded<typeof releaseStartInput>[]): ReleaseStart[] {
	return starts.flatMap(start => start.via === 'action' ? [start] : []);
}
export const storedReleaseStarts = mapped(
	mutableArray(releaseStartInput),
	mutableArray(releaseStart),
	configurableStartsOnly,
	starts => starts,
);
export const releaseStarts = refined(
	mutableArray(releaseStartInput),
	starts => new Set(starts.map(start => start.via)).size === starts.length,
	'List each start origin once',
).annotate({
	identifier: 'releaseStarts',
	description:
		'Where a release of this stream starts. Starting a release also publishes it: the version bump, publication, binaries, tags and the GitHub release run, and nothing asks again.',
});
export const startWorkflowFile = 'start-release.yml';

export function startsFrom(
	starts: readonly ReleaseStart[] | undefined,
	via: ConfigurableStart,
): ReleaseStart | undefined {
	return starts?.find(start => start.via === via);
}
export const startOriginLabels: Record<StartOrigin, string> = {
	action: 'GitHub Actions',
	dashboard: 'the dashboard',
	cli: 'the CLI',
};

export const approvalShaPattern = /^[0-9a-f]{7,40}$/;
