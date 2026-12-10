import type { State } from '@/cli/render/look.ts';
import type { BinaryProgress, ExecutionState, PackageTagView, Tone } from '@/contract/views.ts';
import { executionTone, publicationTone } from '@/contract/views.ts';
import type { RegistryStateName } from '@/domain/destinations.ts';
import type { GitHubJobKind } from '@/domain/github-run-state.ts';

const stateTable = {
	inventory: {
		published: 'published',
		missing: 'waiting',
		failed: 'skipped',
		unchecked: 'skipped',
	} satisfies Record<RegistryStateName, State>,
	packageTag: {
		exists: 'skipped',
		conflict: 'failed',
		unpublished: 'skipped',
		publishable: 'waiting',
		created: 'published',
		failed: 'failed',
	} satisfies Record<PackageTagView['outcome'], State>,
	build: {
		waiting: 'waiting',
		running: 'waiting',
		succeeded: 'published',
		failed: 'failed',
		cancelled: 'failed',
		skipped: 'skipped',
		neutral: 'skipped',
		'timed-out': 'failed',
		'action-required': 'failed',
		'startup-failure': 'failed',
		stale: 'failed',
	} satisfies Record<Exclude<GitHubJobKind, 'unknown'>, State>,
} as const satisfies Record<string, Readonly<Record<string, State>>>;

export function inventoryState(status: RegistryStateName | undefined): State {
	return stateTable.inventory[status ?? 'unchecked'];
}

const toneState = {
	ok: 'published',
	active: 'waiting',
	waiting: 'waiting',
	warn: 'attention',
	error: 'failed',
	neutral: 'skipped',
} as const satisfies Record<Tone, State>;

export function executionLookState(state: ExecutionState): State {
	return toneState[executionTone[state]];
}

export function publicationLookState(outcome: keyof typeof publicationTone): State {
	return toneState[publicationTone[outcome]];
}

export function packageTagState(outcome: PackageTagView['outcome']): State {
	return stateTable.packageTag[outcome];
}

export function buildState(leg: BinaryProgress['legs'][number]): State {
	const kind = leg.kind ?? leg.state;
	if (kind === 'unknown') return leg.status === 'completed' ? 'failed' : 'waiting';
	return stateTable.build[kind];
}
