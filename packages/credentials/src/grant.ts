import type { Effect } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import type { RuntimeGrant } from '@/domain/credential-grants.ts';
import { Grant, unresolvedLegacyReleaseGrantOperation } from '@/domain/credential-grants.ts';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeRequest } from '@/domain/problems/domain-error.ts';
import { matchesRef } from '@/domain/ref-pattern.ts';
import { workflowRef } from '@/domain/workflow-path.ts';
import { decodeSync, encodeSync } from '@/kernel/schema/structs.ts';

export function parseGrant(value: unknown): Effect.Effect<Grant, DomainError> {
	return fromSync(() => decodeSync(Grant, value));
}
export function requestGrant(value: unknown): Effect.Effect<Grant, DomainError> {
	return decodeRequest(Grant, value);
}
export function encodeGrant(grant: Grant): typeof Grant.Encoded {
	return encodeSync(Grant, grant);
}
export function isRuntimeGrant(grant: Grant): grant is RuntimeGrant {
	return grant.delivery === 'runtime';
}
export function runtimeGrantFor(grant: Grant, operation: string, repository: string, ref: string): boolean {
	return isRuntimeGrant(grant) && grant.operation !== unresolvedLegacyReleaseGrantOperation
		&& grant.operation === operation && grant.repository === repository
		&& matchesRef(grant.ref, ref);
}
export function sameRuntimeGrant(grant: Grant, other: Grant): boolean {
	return isRuntimeGrant(grant) && isRuntimeGrant(other) && grant.alias === other.alias
		&& grant.operation === other.operation && grant.workflow === other.workflow && grant.ref === other.ref
		&& grant.environment === other.environment;
}

export type GrantedRun = Pick<RunIdentity, 'repository' | 'ref' | 'workflowRef' | 'deploymentEnvironment'>;
export function allowsRun(grant: Grant, operation: string, run: GrantedRun): boolean {
	return runtimeGrantFor(grant, operation, run.repository, run.ref)
		&& (grant.environment ?? null) === run.deploymentEnvironment
		&& run.workflowRef === workflowRef(run.repository, grant.workflow, run.ref);
}
export interface OperationBinding {
	readonly operation: string;
	readonly file: string;
	readonly ref: string;
}
export function coversBinding(
	grants: readonly Grant[],
	bindings: readonly OperationBinding[],
	repository: string,
): boolean {
	return bindings.some(binding =>
		grants.some(grant =>
			grant.workflow === binding.file && runtimeGrantFor(grant, binding.operation, repository, binding.ref)
		)
	);
}
export function secretAliases(grants: readonly Grant[], workflow: string, secretNames: readonly string[]): string[] {
	return grants.filter(grant =>
		!isRuntimeGrant(grant) && grant.workflow === workflow && secretNames.includes(grant.secretName)
	).map(grant => grant.alias);
}
