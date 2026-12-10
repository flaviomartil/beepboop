export type WorkflowSource =
	| { readonly kind: 'version-pr-without-preparation-job' }
	| { readonly kind: 'preparation-job-in-release-workflow' }
	| { readonly kind: 'generated-workflow-file' }
	| { readonly kind: 'existing-workflow-file'; readonly file: string };

export const versionPrWithoutPreparationJob: WorkflowSource = { kind: 'version-pr-without-preparation-job' };
export const preparationJobInReleaseWorkflow: WorkflowSource = { kind: 'preparation-job-in-release-workflow' };
export const generatedWorkflowFile: WorkflowSource = { kind: 'generated-workflow-file' };
export function existingWorkflowFile(file: string): WorkflowSource {
	return { kind: 'existing-workflow-file', file };
}

export function workflowSourceChoiceValue(source: WorkflowSource): string {
	switch (source.kind) {
		case 'version-pr-without-preparation-job':
			return 'managed';
		case 'preparation-job-in-release-workflow':
			return 'same';
		case 'generated-workflow-file':
			return 'new';
		case 'existing-workflow-file':
			return source.file;
	}
}

export function workflowSourceOfChoiceValue(value: string): WorkflowSource {
	switch (value) {
		case 'managed':
			return versionPrWithoutPreparationJob;
		case 'same':
			return preparationJobInReleaseWorkflow;
		case 'new':
			return generatedWorkflowFile;
		default:
			return existingWorkflowFile(value);
	}
}
