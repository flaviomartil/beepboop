import { operations } from '@/domain/configuration/schema.ts';
import {
	activeStates,
	settledStates,
	statesNeedingAttention,
	statesShowingTheGitHubRunLabel,
	unfinishedStates,
} from '@/domain/execution-state-groups.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { matchesPackage, matchesPublication, selectorKey } from '@/domain/package-identity.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { compareVersions } from '@/domain/semver.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { semVer } from '@/domain/version.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { listOrder } from '@/release/domain/execution/order.ts';
import { githubRunLabel } from '@/release/domain/execution/run-labels.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

export function publishesAutomatically(execution: Execution): boolean {
	return execution.state === 'awaiting-approval'
		&& (execution.configuration.streams[execution.stream]?.release.publishWhen === 'version-commit-pushed'
			|| execution.approvedBy !== undefined);
}

export const checksPolicy = 'Releases once the commit is verified and its checks pass';

export function executionStateLabel(execution: Execution): string {
	if (publishesAutomatically(execution)) return 'waiting for checks';
	if (
		execution.github && execution.github.kind !== 'succeeded'
		&& statesShowingTheGitHubRunLabel.includes(execution.state)
	) {
		return githubRunLabel(execution.github);
	}
	return executionStateLabels[execution.state];
}

const executionStateLabels = {
	pending: 'waiting to start',
	'awaiting-approval': 'waiting for you to publish',
	blocked: 'blocked',
	ready: 'ready',
	dispatching: 'starting',
	running: 'running',
	verifying: 'checking the registries',
	succeeded: 'succeeded',
	failed: 'failed',
	cancelled: 'cancelled',
	uncertain: 'outcome unknown',
} as const satisfies Record<Execution['state'], string>;

function target(execution: Execution): string {
	const plan = execution.preparation?.plan;
	const groups = plan?._tag === 'ReleaseSet'
		? plan.groups.map(group => [group.id, group.version, group.packages])
		: null;
	const known = execution.version !== undefined || execution.releaseSet !== undefined || execution.package !== undefined
		|| groups;
	return JSON.stringify([
		execution.version ?? null,
		execution.releaseSet?.group ?? null,
		execution.package ?? null,
		groups,
		known ? null : execution.id,
	]);
}

const awaitedOutcomes: readonly string[] = ['waiting', 'pending', 'rate-limited'];

function publishing(
	executions: readonly Execution[],
	latest: Execution,
	publications: readonly { id: string; outcome: string }[],
): boolean {
	const stream = latest.configuration.streams[latest.stream];
	if (
		!stream || latest.state !== 'succeeded'
		|| !executions.some(execution => execution.operation === releaseOperation && execution.state === 'succeeded')
		|| publications.some(publication => publication.outcome === 'failed' || publication.outcome === 'uncertain')
	) return false;
	const owners = [...operations(stream)].filter(([operation]) =>
		!executions.some(execution => execution.operation === operation && settledStates.includes(execution.state))
	);
	return publications.some(publication =>
		awaitedOutcomes.includes(publication.outcome)
		&& owners.some(([, binding]) =>
			binding.publications?.some(reference => selectorKey(reference) === selectorKey(publication.id))
		)
	);
}

export function byAge(a: Execution, b: Execution): number {
	return a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export interface CompletedRelease {
	repositoryId: number;
	stream: StreamName;
	group?: string;
	version: string;
	completedAt: number;
}

export function needingUser(
	executions: readonly Execution[],
	completed: readonly CompletedRelease[] = [],
): ReadonlySet<string> {
	const keys = new Map(
		executions.map(
			execution => [
				execution,
				JSON.stringify([execution.repositoryId, execution.stream, execution.operation, target(execution)]),
			],
		),
	);
	const newest = new Map<string, Execution>();
	for (const [execution, key] of keys) {
		const current = newest.get(key);
		if (!current || byAge(current, execution) < 0) newest.set(key, execution);
	}
	const covers = (later: string | undefined, earlier: string | undefined, same: boolean) => {
		const next = safeDecode(semVer, later), previous = safeDecode(semVer, earlier);
		if (!next.success) return false;
		if (!previous.success) return true;
		const order = compareVersions(next.data, previous.data);
		return order > 0 || (same && order === 0);
	};
	const superseded = (execution: Execution) =>
		completed.some(other =>
			other.repositoryId === execution.repositoryId && other.stream === execution.stream
			&& other.completedAt > execution.updatedAt
			&& other.group === execution.releaseSet?.group
			&& covers(other.version, execution.version, execution.operation === prepareOperation)
		);
	const needing = new Set<string>();
	for (const [execution, key] of keys) {
		const replaced = newest.get(key) !== execution;
		if (
			execution.state === 'awaiting-approval'
				? !publishesAutomatically(execution)
				: execution.state === 'blocked' || execution.state === 'uncertain'
				? true
				: (execution.state === 'failed' || execution.state === 'cancelled') && !replaced && !superseded(execution)
		) needing.add(execution.id);
	}
	return needing;
}

export function releaseSummaries(
	executions: Execution[],
	repositories: RepositoryRecord[] = [],
	needing: ReadonlySet<string> = needingUser(executions),
) {
	const groups = new Map<string, [Execution, ...Execution[]]>();
	for (const execution of executions) {
		const identity = JSON.stringify([
			execution.repositoryId,
			execution.stream,
			execution.version ?? execution.id,
			execution.releaseSet?.group,
		]);
		const group = groups.get(identity);
		if (group) group.push(execution);
		else groups.set(identity, [execution]);
	}
	return [...groups.values()].map(group => {
		const executions = group.sort(byAge);
		const latest = executions[executions.length - 1] ?? executions[0];
		const required = latest.releaseSet?.mustPublish ?? latest.configuration.streams[latest.stream]?.mustPublish ?? [];
		const publications = required.map(id => {
			const reports = executions.flatMap(execution =>
				execution.publications.filter(publication => matchesPublication(id, publication))
			);
			const succeeded = reports.find(report => report.outcome === 'succeeded');
			const registered = repositories.find(repository => repository.id === latest.repositoryId)?.inventory.packages
				.some(pkg =>
					matchesPackage(id, pkg) && pkg.publicationStatus === 'published' && latest.version !== undefined
					&& pkg.published === latest.version
				);
			const outcome: Publication['outcome'] | 'waiting' = succeeded?.outcome
				?? (registered ? 'succeeded' : reports.at(-1)?.outcome ?? 'waiting');
			return { id, outcome };
		});
		const verified = publications.filter(p => p.outcome === 'succeeded').length;
		const awaiting = publishing(executions, latest, publications);
		return {
			repository: latest.repository,
			stream: latest.stream,
			commit: latest.sourceSha,
			version: latest.version,
			executions,
			latest,
			publications,
			verified,
			updatedAt: Math.max(...executions.map(execution => execution.updatedAt)),
			publishing: awaiting,
			unfinished: awaiting || executions.some(execution => unfinishedStates.includes(execution.state)),
			attention: executions.some(execution => needing.has(execution.id)),
			needing: executions.filter(execution => needing.has(execution.id)).map(execution => execution.id),
		};
	}).sort((a, b) =>
		listOrder(
			{ unfinished: a.unfinished, createdAt: a.latest.createdAt, id: a.latest.id },
			{ unfinished: b.unfinished, createdAt: b.latest.createdAt, id: b.latest.id },
		)
	);
}

export type ReleaseSummary = ReturnType<typeof releaseSummaries>[number];

export type ReleaseProgress =
	| { kind: 'publishing-automatically' }
	| { kind: 'awaiting-approval' }
	| { kind: 'attention' }
	| { kind: 'in-progress' }
	| { kind: 'waiting-to-start' }
	| { kind: 'verified' }
	| { kind: 'publishing' }
	| { kind: 'prepared' }
	| { kind: 'execution'; state: Execution['state'] };

export function releaseProgress(release: ReleaseSummary): ReleaseProgress {
	const { latest } = release;
	if (publishesAutomatically(latest)) return { kind: 'publishing-automatically' };
	if (latest.state === 'awaiting-approval') return { kind: 'awaiting-approval' };
	if (release.attention) return { kind: 'attention' };
	if (activeStates.includes(latest.state)) return { kind: 'in-progress' };
	if (latest.state === 'pending') return { kind: 'waiting-to-start' };
	if (release.publications.length && release.verified === release.publications.length) return { kind: 'verified' };
	if (release.publishing) return { kind: 'publishing' };
	if (latest.state === 'succeeded' && latest.operation === prepareOperation) return { kind: 'prepared' };
	return { kind: 'execution', state: latest.state };
}

export const releaseSetStates = ['succeeded', 'attention', 'awaiting-approval', 'in-progress'] as const;
export type ReleaseSetState = (typeof releaseSetStates)[number];

/** Group the operations of one frozen monorepo release, including independent versions. */
export function releaseSetSummaries(executions: Execution[]) {
	const sets = new Map<string, { first: Execution; operationCount?: number; executions: Execution[] }>();
	for (const execution of executions) {
		const id = execution.releaseSet?.workflowId;
		if (!id) continue;
		const set = sets.get(id);
		if (set) set.executions.push(execution);
		else {
			sets.set(id, { first: execution, operationCount: execution.releaseSet?.operationCount, executions: [execution] });
		}
	}
	return [...sets].map(([id, { first, operationCount, executions }]) => {
		const total = operationCount ?? executions.length;
		const complete = executions.filter(execution => execution.state === 'succeeded').length;
		const error = executions.find(execution => execution.releaseSet?.workflowError)?.releaseSet?.workflowError;
		const attention = Boolean(error)
			|| executions.some(execution => statesNeedingAttention.includes(execution.state));
		const state: ReleaseSetState = complete === total
			? 'succeeded'
			: attention
			? 'attention'
			: executions.some(execution => execution.state === 'awaiting-approval' && !publishesAutomatically(execution))
			? 'awaiting-approval'
			: 'in-progress';
		return {
			id,
			repository: first.repository,
			sourceSha: first.sourceSha,
			total,
			complete,
			executions,
			error,
			recoveryId: first.id,
			state,
		};
	});
}
