import { Result } from 'effect';
import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import { workflowEvents } from '@/discovery/domain/release-graph/calls.ts';
import { actionRole } from '@/discovery/domain/workflow-analysis/beepboop-action.ts';
import { jobNeeds } from '@/discovery/domain/workflow-analysis/job-gate.ts';
import { ownedBinaryJob } from '@/discovery/domain/workflow-analysis/owned-binary-job.ts';
import { githubActionsYaml } from '@/domain/parsing/yaml.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { parseStreamName } from '@/domain/stream-name.ts';
import { identifierPattern } from '@/kernel/schema/ids.ts';

export interface WorkflowEvidence {
	tagPatterns?: string[];
	file: string;
	jobs: string[];
	steps: { job: string; id: string; label: string }[];
	events: string[];
	roles: { job: string; stream: StreamName; operation: string }[];
	preparationJobs: string[];
	reportingJobs: string[];
	jobObstacles?: Record<string, string[]>;
	prepares: boolean;
	reports: boolean;
	publishes: boolean;
}

export function workflowEvidence(file: string, source: string): Result.Result<WorkflowEvidence, DomainError> {
	return githubActionsYaml(source).pipe(Result.map(document => evidenceOf(file, document)));
}
/** Why setup cannot patch a job in place; integrate refuses the same jobs. */
export function jobObstacles(jobs: Record<string, unknown>): Record<string, string[]> {
	const result: Record<string, string[]> = Object.create(null);
	for (const [name, value] of Object.entries(jobs)) {
		const job = object(value);
		const needs = jobNeeds(job.needs).filter(need =>
			typeof need !== 'string' || !ownedBinaryJob(need, object(jobs[need]))
		);
		const reasons = [
			...(job.uses ? ['reusable workflow call'] : []),
			...(job.strategy ? ['matrix'] : []),
			...(needs.length ? [`needs ${needs.map(String).join(', ')}`] : []),
			...(job.if ? ['conditional'] : []),
			...(job.container ? ['container'] : []),
		];
		if (reasons.length) result[name] = reasons;
	}
	return result;
}
function evidenceOf(file: string, document: Record<string, unknown>): WorkflowEvidence {
	const result: WorkflowEvidence = {
		file,
		jobs: Object.keys(object(document.jobs)),
		events: workflowEvents(document),
		steps: [],
		roles: [],
		preparationJobs: [],
		reportingJobs: [],
		jobObstacles: jobObstacles(object(document.jobs)),
		prepares: false,
		reports: false,
		publishes: false,
	};
	for (const [job, value] of Object.entries(object(document.jobs))) {
		const steps = object(value).steps;
		if (!Array.isArray(steps)) continue;
		for (const entry of steps) {
			const step = object(entry), role = actionRole(step.uses), inputs = object(step.with);
			if (typeof step.id === 'string' && step.run) {
				result.steps.push({ job, id: step.id, label: String(step.name ?? step.id) });
			}
			const stream = typeof inputs.stream === 'string' ? parseStreamName(inputs.stream) : undefined;
			if (
				role === 'begin' && stream !== undefined
				&& typeof inputs.operation === 'string' && identifierPattern.test(inputs.operation)
			) {
				result.roles.push({ job, stream, operation: inputs.operation });
			}
			if (role === 'prepare') {
				result.prepares = true;
				if (!result.preparationJobs.includes(job)) result.preparationJobs.push(job);
			}
			if (role === 'report' || role === 'publish') {
				result.reports = true;
				if (!result.reportingJobs.includes(job)) result.reportingJobs.push(job);
			}
			if (
				typeof step.run === 'string'
				&& /\b(?:npm|pnpm|yarn|bun|jsr|cargo)\s+(?:[^\n]*\s)?publish\b|\bgoreleaser\s+release\b/.test(step.run)
			) result.publishes = true;
		}
	}
	const reports = (role: WorkflowEvidence['roles'][number]) =>
		role.operation === releaseOperation && result.reportingJobs.includes(role.job);
	result.roles = result.roles.filter(role =>
		role.operation !== releaseOperation || reports(role)
		|| !result.roles.some(other => other.stream === role.stream && reports(other))
	);
	return result;
}
