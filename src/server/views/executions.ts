import type { Status, Tone } from '@/contract/views.ts';
import { executionTone } from '@/contract/views.ts';
import { managerSpec } from '@/domain/catalog.ts';
import { mergeApprover } from '@/domain/execution-approvers.ts';
import {
	activeStates,
	inFlightStates,
	settledStates,
	statesWaitingForDispatch,
} from '@/domain/execution-state-groups.ts';
import { matchesPublication, publishedVersion } from '@/domain/package-identity.ts';
import { packageLabel } from '@/domain/package-label.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { startOriginLabels } from '@/domain/release-start.ts';
import { versionPrMergeSentences } from '@/domain/setup-terms.ts';
import { defaultTagPolicy, semVer, tagFor } from '@/domain/version.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import { formatTime } from '@/kernel/time.ts';
import { githubHref, registryHref } from '@/publication/domain/links.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { runFailedNote } from '@/release/domain/execution/execution.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { executionActions, missingPublications, releaseTag } from '@/release/domain/execution-facts.ts';
import { pipelineStages } from '@/release/domain/stages.ts';
import type { ReleaseSummary } from '@/release/domain/summaries.ts';
import { byAge, checksPolicy, executionStateLabel, publishesAutomatically } from '@/release/domain/summaries.ts';
import { packageDisplayName } from '@/server/package-name.ts';
import { releaseStatus, shownReason } from '@/server/views/tone.ts';

export function isReleaseExecution(execution: Execution): boolean {
	return execution.operation === prepareOperation || execution.operation === releaseOperation
		|| Boolean(
			execution.releaseSet || execution.release || execution.publications.length || execution.workflow?.refs
				|| execution.workflow?.publications?.length,
		)
		|| (execution.refNamespace === 'tags' && execution.version !== undefined
			&& execution.workflow?.publications === undefined);
}

function byWorkflowRun(a: Execution, b: Execution): number {
	if (a.runCreatedAt !== undefined && b.runCreatedAt !== undefined && a.runCreatedAt !== b.runCreatedAt) {
		return a.runCreatedAt - b.runCreatedAt;
	}
	const aId = a.trigger.kind === 'observed' ? a.trigger.runId : a.runId;
	const bId = b.trigger.kind === 'observed' ? b.trigger.runId : b.runId;
	return aId !== undefined && bId !== undefined && aId !== bId ? aId - bId : byAge(a, b);
}

export function workflowHistory(executions: readonly Execution[], needing: ReadonlySet<string>) {
	const latest = new Map<string, Execution>();
	const observed = new Map<Execution, string>();
	for (const execution of executions) {
		if (execution.workflow?.mode !== 'observe' || isReleaseExecution(execution)) continue;
		const key = JSON.stringify([
			execution.repositoryId,
			execution.stream,
			execution.operation,
			execution.workflow.file,
		]);
		observed.set(execution, key);
		const current = latest.get(key);
		if (!current || byWorkflowRun(current, execution) < 0) latest.set(key, execution);
	}
	return new Set(executions.filter(execution => {
		if (!settledStates.includes(execution.state) || isReleaseExecution(execution)) return false;
		const key = observed.get(execution);
		if (key === undefined) return !needing.has(execution.id);
		return execution.state === 'succeeded' || latest.get(key) !== execution;
	}));
}

export function waitingUntil(execution: Execution, now: number): string | undefined {
	return execution.notBefore !== undefined && execution.notBefore > now
			&& statesWaitingForDispatch.includes(execution.state)
		? formatTime(execution.notBefore)
		: undefined;
}

export function progress(execution: Execution, now: number): string {
	const until = waitingUntil(execution, now);
	return until ? `waiting until ${until}` : executionStateLabel(execution);
}

function publicationName(execution: Execution, publication: Execution['publications'][number]): string {
	if (!publication.id.startsWith('refs:')) return packageDisplayName(publication);
	const parsed = safeDecode(semVer, publication.version);
	return `tag ${
		parsed.success ? tagFor(execution.workflow?.refs ?? defaultTagPolicy, parsed.data) : publication.version
	}`;
}

function publicationHref(
	execution: Execution,
	publication: Pick<Publication, 'manager' | 'name' | 'version'>,
	published: boolean,
): string | undefined {
	const destination = managerSpec(publication.manager).destinations?.primary;
	if (!destination) return undefined;
	const version = published ? publishedVersion(publication.manager, publication.version) : undefined;
	return registryHref(destination, publication.name, version, execution.repository);
}

function releaseLink(execution: Execution): { tag: string; href: string } | undefined {
	const tag = execution.state === 'succeeded' ? releaseTag(execution) : undefined;
	return tag ? { tag, href: githubHref(execution.repository, 'releases', 'tag', tag) } : undefined;
}

function stateNote(execution: Execution): string {
	switch (execution.state) {
		case 'verifying':
			return 'The workflow finished. Beepboop is waiting for the registries to show every publication.';
		case 'succeeded':
			return 'This execution completed.';
		default:
			return 'Follow the workflow and publication results below.';
	}
}

export function executionCard(execution: Execution, now: number) {
	const approving = execution.state === 'awaiting-approval';
	const automatic = publishesAutomatically(execution);
	const preparation = execution.preparation?.result;
	const reason = shownReason(execution.reason);
	const origin = execution.started
		? [`Started from ${startOriginLabels[execution.started.via]}.`]
		: execution.approvedBy === mergeApprover
		? ['You merged the version PR.']
		: [];
	const wait = automatic
		? { fact: reason ?? executionStateLabel(execution), detail: [...origin, `${checksPolicy}.`].join(' ') }
		: undefined;
	const shownFailure = execution.state !== 'succeeded' || execution.reason === runFailedNote ? reason : undefined;
	return {
		name: [execution.repository, execution.stream, execution.operation, execution.version].filter(Boolean).join(' '),
		until: waitingUntil(execution, now),
		approving,
		automatic,
		missing: missingPublications(execution),
		reason,
		wait,
		note: wait?.fact ?? (approving ? 'Waiting for you to publish it.' : shownFailure || stateNote(execution)),
		workflowCommit: execution.workflowSha
			? undefined
			: execution.trigger.kind === 'observed'
			? 'Started on GitHub'
			: 'Not dispatched yet',
		preparationUrl: preparation?.url.startsWith('https://github.com/') ? preparation.url : undefined,
		autoMerge: preparation?.kind !== 'pull-request' || !preparation.autoMerge
			? undefined
			: preparation.autoMerge.state === 'refused'
			? preparation.autoMerge.note
			: versionPrMergeSentences[preparation.autoMerge.method].replaceAll('`', ''),
		publications: execution.publications.map(publication => ({
			...publication,
			label: publicationName(execution, publication),
			href: publicationHref(execution, publication, publication.outcome === 'succeeded'),
		})),
		release: releaseLink(execution),
		...executionActions(execution),
	};
}

const urgency: readonly Tone[] = ['error', 'warn', 'active', 'waiting', 'ok', 'neutral'];

/** One release as a row of stages, like a workflow run and its jobs. */
export function pipeline(release: ReleaseSummary, now: number) {
	if (release.version === undefined) return undefined;
	const operations = pipelineStages(release.latest, release.executions);
	const newest: Execution[] = [];
	const stages = operations.map(operation => {
		const targets = new Map<string, Execution[]>();
		for (const execution of release.executions.filter(entry => entry.operation === operation).sort(byAge)) {
			const target = execution.package?.id ?? '';
			targets.set(target, [...targets.get(target) ?? [], execution]);
		}
		const current = [...targets.values()].flatMap(executions =>
			executions.filter((entry, index) =>
				index === executions.length - 1 || release.needing.includes(entry.id) || inFlightStates.includes(entry.state)
			)
		);
		newest.push(...current);
		const execution =
			[...current].sort((x, y) => urgency.indexOf(executionTone[x.state]) - urgency.indexOf(executionTone[y.state]))[0];
		const tone: Tone = execution ? executionTone[execution.state] : 'neutral';
		const attempts = Math.max(
			0,
			...[...targets.values()].map(executions =>
				executions.reduce((count, entry) => count + (entry.runId === undefined ? 0 : entry.runAttempt ?? 1), 0)
			),
		);
		const done = [...targets.values()].filter(executions => executions.at(-1)?.state === 'succeeded').length;
		return {
			operation,
			execution,
			tone,
			note: [
				execution ? progress(execution, now) : 'not run',
				...(execution?.state === 'succeeded' && execution.reason === runFailedNote ? ['workflow run failed'] : []),
				...(targets.size > 1 ? [`${done} of ${targets.size} packages succeeded`] : []),
				...(attempts > 1 ? [`attempt ${attempts}`] : []),
			].join(', '),
			runHref: execution?.runId
				? githubHref(execution.repository, 'actions', 'runs', String(execution.runId))
				: undefined,
			executions: [...targets.values()].flatMap(executions =>
				[...executions].reverse().map((entry, index) => ({
					execution: entry,
					earlier: index > 0,
					open: release.needing.includes(entry.id) || inFlightStates.includes(entry.state),
				}))
			),
		};
	});
	const reported = release.executions.flatMap(execution =>
		execution.publications.map(publication => ({ execution, publication }))
	);
	const shown = (execution: Execution, publication: Publication, outcome: Publication['outcome'] | 'waiting') => ({
		label: publicationName(execution, publication),
		href: publicationHref(execution, publication, outcome === 'succeeded'),
		version: publication.version,
		outcome,
	});
	const required = release.publications.map(({ id, outcome }) => {
		const reports = reported.filter(entry => matchesPublication(id, entry.publication));
		const report = reports.find(entry => entry.publication.outcome === 'succeeded') ?? reports.at(-1);
		return {
			required: true,
			...(report
				? shown(report.execution, report.publication, outcome)
				: { label: packageLabel(id), href: undefined, version: release.version, outcome }),
		};
	});
	const requiredIds = release.publications.map(publication => publication.id);
	const extra = new Map<string, Map<string, (typeof reported)[number]>>();
	for (const entry of reported) {
		if (requiredIds.some(id => matchesPublication(id, entry.publication))) continue;
		const versions = extra.get(entry.publication.id) ?? new Map<string, (typeof reported)[number]>();
		if (versions.get(entry.publication.version)?.publication.outcome !== 'succeeded') {
			versions.set(entry.publication.version, entry);
		}
		extra.set(entry.publication.id, versions);
	}
	const overall = releaseStatus(release);
	const status: Status = overall.tone === 'warn'
		? overall
		: newest.some(execution => activeStates.includes(execution.state))
		? { tone: 'active', label: 'In progress' }
		: newest.some(execution => execution.state === 'pending')
		? { tone: 'waiting', label: 'Waiting to start' }
		: overall;
	return {
		status,
		open: status.tone === 'warn' || status.tone === 'active' || status.tone === 'waiting',
		stages,
		publications: [
			...required,
			...[...extra.values()].flatMap(versions => [...versions.values()]).map(entry => ({
				required: entry.publication.required,
				...shown(entry.execution, entry.publication, entry.publication.outcome),
			})),
		],
	};
}
