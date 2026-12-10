import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { qualifiedRefName } from '@/domain/git-ref-names.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import { workflowRef } from '@/domain/workflow-path.ts';
import type { WorkflowEventName } from '@/github/events.ts';

export const triageCredentialAlias = 'TYPESAFE_API_KEY';
export const triageOperation = 'triage';
export const triageEvents: ReadonlySet<WorkflowEventName> = new Set([
	'issues',
	'pull_request_target',
	'workflow_dispatch',
]);

export type TriageRefusal = 'ineligible-run' | 'unconfigured-workflow';

export function triageRefusal(repository: ReadyRepository, identity: RunIdentity): TriageRefusal | undefined {
	const ref = qualifiedRefName(repository.defaultBranch);
	if (identity.repository !== repository.name || identity.ref !== ref || !triageEvents.has(identity.event)) {
		return 'ineligible-run';
	}
	const configured = Object.values(repository.configuration.streams).some(stream => {
		const binding = stream.workflows[triageOperation];
		return binding !== undefined && stream.credentials.includes(triageCredentialAlias)
			&& (binding.ref === undefined || qualifiedRefName(binding.ref) === ref)
			&& identity.workflowRef === workflowRef(repository.name, binding.file, ref);
	});
	return configured ? undefined : 'unconfigured-workflow';
}
