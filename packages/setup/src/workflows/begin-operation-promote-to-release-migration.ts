import type { Document, Scalar } from 'yaml';
import { isMap, isScalar, isSeq } from 'yaml';
import { previousReleaseStageName } from '@/domain/configuration/legacy-names.ts';
import type { Configuration } from '@/domain/configuration/schema.ts';
import type { Edit } from '@/domain/inventory.ts';
import { githubActionsYamlDocument, repeatsGithubActionsInsertDirectiveKeys } from '@/domain/parsing/yaml.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { workflowDirectory } from '@/domain/workflow-path.ts';
import type { WorkflowAccess } from '@/setup/draft.ts';

const beginActionReferenceAtAnyRef = /^kjanat\/beepboop\/actions\/begin@[^\s@]+$/;
const workflowFilePath = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const compositeActionFilePath = /^\.github\/actions\/(?:[^/]+\/)*action\.ya?ml$/;
const releaseOperationSpellingOfPromoteOperationSpelling: ReadonlyMap<string, string> = new Map([
	[previousReleaseStageName, releaseOperation],
	[`"${previousReleaseStageName}"`, `"${releaseOperation}"`],
	[`'${previousReleaseStageName}'`, `'${releaseOperation}'`],
]);

export type FileKindWithBeginSteps = 'workflow' | 'composite-action';

export type BeginOperationMigrationOfSource =
	| { readonly kind: 'no-begin-step-with-promote-operation' }
	| { readonly kind: 'begin-operation-renamed-from-promote-to-release'; readonly migratedSource: string };

export interface SetupEditsWithBeginOperationMigratedFromPromoteToRelease {
	readonly edits: Edit[];
	readonly notes: string[];
	readonly migratedEdits: Edit[];
}

export function fileKindWithBeginSteps(path: string): FileKindWithBeginSteps | undefined {
	if (workflowFilePath.test(path)) return 'workflow';
	return compositeActionFilePath.test(path) ? 'composite-action' : undefined;
}

export function streamsConfiguringAnOperationNamedPromote(
	configuration: Configuration | undefined,
): ReadonlySet<string> {
	return new Set(
		Object.entries(configuration?.streams ?? {}).flatMap(([stream, settings]) =>
			Object.hasOwn(settings.workflows, previousReleaseStageName) ? [stream] : []
		),
	);
}

function stepSequences(document: Document, kind: FileKindWithBeginSteps): unknown[] {
	if (kind === 'composite-action') {
		const runs = document.get('runs', true);
		const steps = isMap(runs) ? runs.get('steps', true) : undefined;
		return isSeq(steps) ? [steps] : [];
	}
	const jobs = document.get('jobs', true);
	if (!isMap(jobs)) return [];
	return jobs.items.flatMap(job => isMap(job.value) ? [job.value.get('steps', true)] : []);
}

function beginStepsWithDeprecatedOperation(
	kind: FileKindWithBeginSteps,
	source: string,
	streamsWithOperationNamedPromote: ReadonlySet<string>,
): { operation: Scalar; manualChangeRequired: boolean }[] {
	const document = githubActionsYamlDocument(source);
	if (document.errors.length) return [];
	return stepSequences(document, kind).flatMap(steps => {
		if (!isSeq(steps)) return [];
		return steps.items.flatMap(step => {
			if (!isMap(step)) return [];
			const uses = step.get('uses');
			if (typeof uses !== 'string' || !beginActionReferenceAtAnyRef.test(uses)) return [];
			const inputs = step.get('with', true);
			if (!isMap(inputs)) return [];
			const operation = inputs.get('operation', true);
			if (!isScalar(operation) || operation.value !== previousReleaseStageName) return [];
			const stream = inputs.get('stream') ?? defaultStreamName;
			const beginsConfiguredOperationNamedPromote = typeof stream === 'string' && !stream.includes('${{')
				? streamsWithOperationNamedPromote.has(stream)
				: streamsWithOperationNamedPromote.size > 0;
			return beginsConfiguredOperationNamedPromote
				? []
				: [{ operation, manualChangeRequired: repeatsGithubActionsInsertDirectiveKeys(step) }];
		});
	});
}

export function migrateBeginOperationFromPromoteToReleaseInSource(
	kind: FileKindWithBeginSteps,
	source: string,
	streamsWithOperationNamedPromote: ReadonlySet<string>,
): BeginOperationMigrationOfSource {
	const steps = beginStepsWithDeprecatedOperation(kind, source, streamsWithOperationNamedPromote);
	return migrateBeginSteps(source, steps);
}

function migrateBeginSteps(
	source: string,
	steps: ReturnType<typeof beginStepsWithDeprecatedOperation>,
): BeginOperationMigrationOfSource {
	const replacements = steps.flatMap(
		({ operation, manualChangeRequired }) => {
			if (manualChangeRequired) return [];
			const [start, end] = operation.range ?? [0, 0];
			const replacement = releaseOperationSpellingOfPromoteOperationSpelling.get(source.slice(start, end));
			return replacement === undefined ? [] : [{ start, end, replacement }];
		},
	);
	if (!replacements.length) return { kind: 'no-begin-step-with-promote-operation' };
	const migratedSource = [...replacements].sort((left, right) => right.start - left.start).reduce(
		(text, { start, end, replacement }) => `${text.slice(0, start)}${replacement}${text.slice(end)}`,
		source,
	);
	return { kind: 'begin-operation-renamed-from-promote-to-release', migratedSource };
}

export function editOnlyMigratesBeginOperationFromPromoteToRelease(edit: Edit): boolean {
	const kind = fileKindWithBeginSteps(edit.path);
	if (kind === undefined) return false;
	const migration = migrateBeginOperationFromPromoteToReleaseInSource(kind, edit.before, new Set());
	return migration.kind === 'begin-operation-renamed-from-promote-to-release'
		&& migration.migratedSource === edit.after;
}

function displayedPath(path: string): string {
	return fileKindWithBeginSteps(path) === 'workflow' ? path.slice(workflowDirectory.length) : path;
}

export function editsMigratingBeginOperationFromPromoteToRelease(
	edits: readonly Edit[],
	files: Readonly<Record<string, string>>,
	streamsWithOperationNamedPromote: ReadonlySet<string>,
): Edit[] {
	return beginOperationChanges(edits, files, streamsWithOperationNamedPromote).flatMap(({ edit }) =>
		edit ? [edit] : []
	);
}

function beginOperationChanges(
	edits: readonly Edit[],
	files: Readonly<Record<string, string>>,
	streamsWithOperationNamedPromote: ReadonlySet<string>,
) {
	return Object.entries(files)
		.sort(([left], [right]) => left.localeCompare(right))
		.flatMap(([path, before]) => {
			const kind = fileKindWithBeginSteps(path);
			if (kind === undefined) return [];
			const proposed = edits.find(edit => edit.path === path)?.after ?? before;
			const steps = beginStepsWithDeprecatedOperation(kind, proposed, streamsWithOperationNamedPromote);
			const migration = migrateBeginSteps(proposed, steps);
			const edit = migration.kind === 'begin-operation-renamed-from-promote-to-release'
				? { path, before, after: migration.migratedSource }
				: undefined;
			return [{ path, edit, manualChangeRequired: steps.some(step => step.manualChangeRequired) }];
		});
}

function manualChangeMessage(path: string): string {
	return `${path}: actions/begin steps with repeated \${{ insert }} keys need a manual operation change from ${previousReleaseStageName} to ${releaseOperation}.`;
}

function withheldWorkflowsNote(workflowEdits: readonly Edit[], appPage: string): string {
	return `The actions/begin steps of ${
		workflowEdits.map(edit => displayedPath(edit.path)).join(', ')
	} begin the operation ${previousReleaseStageName}. The setup PR renames it to ${releaseOperation} once the GitHub App installation has Workflows: write permission. Update permissions for ${appPage} and approve the installation update.`;
}

export function setupEditsWithBeginOperationMigratedFromPromoteToRelease(
	edits: readonly Edit[],
	files: Readonly<Record<string, string>>,
	streamsWithOperationNamedPromote: ReadonlySet<string>,
	access: WorkflowAccess,
): SetupEditsWithBeginOperationMigratedFromPromoteToRelease {
	const changes = beginOperationChanges(edits, files, streamsWithOperationNamedPromote);
	const migrations = changes.flatMap(({ edit }) => edit ? [edit] : []);
	const withheld = access.kind === 'missing'
		? migrations.filter(edit => fileKindWithBeginSteps(edit.path) === 'workflow')
		: [];
	const migrated = migrations.filter(edit => !withheld.includes(edit));
	const migrationOfPath = new Map(migrated.map(edit => [edit.path, edit]));
	return {
		edits: [
			...edits.map(edit => migrationOfPath.get(edit.path) ?? edit),
			...migrated.filter(migration => !edits.some(edit => edit.path === migration.path)),
		],
		notes: [
			...migrated.map(edit =>
				`${
					displayedPath(edit.path)
				}: the setup PR renames the operation of actions/begin from ${previousReleaseStageName} to ${releaseOperation}.`
			),
			...(access.kind === 'missing' && withheld.length ? [withheldWorkflowsNote(withheld, access.appPage)] : []),
			...changes.filter(change => change.manualChangeRequired).map(change =>
				manualChangeMessage(displayedPath(change.path))
			),
		],
		migratedEdits: migrated,
	};
}

export function deprecatedBeginOperationChanges(
	files: Readonly<Record<string, string>>,
	streamsWithOperationNamedPromote: ReadonlySet<string>,
): { workflows: Edit[]; manualChanges: Diagnostic[] } {
	const changes = beginOperationChanges([], files, streamsWithOperationNamedPromote);
	return {
		workflows: changes.flatMap(({ path, edit }) => edit && fileKindWithBeginSteps(path) === 'workflow' ? [edit] : []),
		manualChanges: changes.filter(change => change.manualChangeRequired).map(({ path }) => ({
			code: 'deprecated-begin-operation',
			severity: 'warning',
			subject: { kind: 'file', path },
			message: manualChangeMessage(path),
		})),
	};
}

export function workflowsBeginningPromoteWithoutWorkflowAccessDiagnostics(
	workflows: readonly Edit[],
	appPage: string,
): Diagnostic[] {
	return workflows.map(edit => ({
		code: 'deprecated-begin-operation',
		severity: 'warning',
		subject: { kind: 'file', path: edit.path },
		message:
			`${edit.path}: actions/begin begins the deprecated operation ${previousReleaseStageName}. Beepboop renames it to ${releaseOperation} once the GitHub App installation has Workflows: write permission. Update permissions for ${appPage} and approve the installation update.`,
	}));
}
