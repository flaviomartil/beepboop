import type { Operation } from '@/domain/release-operation.ts';
import { reservedOperations } from '@/domain/release-operation.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { workflowCredentials } from '@/setup/workflows/integrate.ts';

export interface StreamCredentialRequest {
	readonly operation: Operation;
	readonly file: string | undefined;
	readonly alias: string;
	readonly environment?: string;
}
export interface UnresolvedWorkflowCredentialJob {
	readonly file: string | undefined;
	readonly job: string;
}
export interface StreamCredentialRequests {
	readonly requests: readonly StreamCredentialRequest[];
	readonly unresolvedJobs: readonly UnresolvedWorkflowCredentialJob[];
}

export function streamCredentialRequests(
	stream: SetupChoices['streams'][number],
	workflowFiles: Readonly<Record<string, string>>,
): StreamCredentialRequests {
	const unresolvedJobs: UnresolvedWorkflowCredentialJob[] = [];
	const declared = (
		operation: Operation,
		workflow: { readonly file: string; readonly credentials?: Readonly<Record<string, string>> } | undefined,
	): StreamCredentialRequest[] =>
		Object.values(workflow?.credentials ?? {}).map(alias => ({ operation, file: workflow?.file, alias }));
	const readFromWorkflow = (
		operation: Operation,
		workflow: { readonly file: string; readonly job?: string } | undefined,
	): StreamCredentialRequest[] => {
		const file = workflow?.file;
		const found = workflowCredentials(
			file === undefined ? undefined : workflowFiles[workflowPath(file)],
			operation,
			workflow?.job,
		);
		for (const job of found.unresolved) unresolvedJobs.push({ file, job });
		return found.credentials.map(credential => ({ operation, file, ...credential }));
	};
	const requests = [
		...reservedOperations.flatMap(operation => declared(operation, stream[operation])),
		...reservedOperations.flatMap(operation => readFromWorkflow(operation, stream[operation])),
		...(stream.operations ?? []).flatMap(entry => declared(entry.name, entry)),
		...(stream.operations ?? []).flatMap(entry => readFromWorkflow(entry.name, entry)),
	];
	return { requests, unresolvedJobs };
}
