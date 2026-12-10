import { isDeepStrictEqual } from 'node:util';
import { Result, Schema } from 'effect';
import type { Alias, Document, Node } from 'yaml';
import { isAlias, isMap, isNode, isScalar, isSeq, visit } from 'yaml';
import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import { workflowEvents } from '@/discovery/domain/release-graph/calls.ts';
import {
	actionRole,
	beepboopAction,
	beepboopActionReference,
} from '@/discovery/domain/workflow-analysis/beepboop-action.ts';
import { jobNeeds } from '@/discovery/domain/workflow-analysis/job-gate.ts';
import {
	beginJobId,
	begunSource,
	binaryBuildJobPrefix,
	ownedBinaryJob,
} from '@/discovery/domain/workflow-analysis/owned-binary-job.ts';
import { jobObstacles } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import type { Package, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import {
	githubActionsYaml,
	githubActionsYamlDocument,
	isGithubActionsInsertDirectiveKeyText,
	repeatsGithubActionsInsertDirectiveKeys,
	yamlData,
} from '@/domain/parsing/yaml.ts';
import { toDomainError } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { ledgerManagers, publishWaitMinutes } from '@/domain/publication-ledger-protocol.ts';
import type { Operation } from '@/domain/release-operation.ts';
import { prepareOperation, releaseOperation, reservedOperations } from '@/domain/release-operation.ts';
import { hostedRunners } from '@/domain/runners.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { executionIdInput, operationInput, titleInput } from '@/domain/workflow-inputs.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { looseStruct, mutableArray, safeDecode } from '@/kernel/schema/structs.ts';
import { escapeRegExp } from '@/kernel/text/patterns.ts';
import { isCratePublishScript, plainCrateNames } from '@/publication/crate-script.ts';
import { ledgerCommand } from '@/setup/editing/commands.ts';
import type { SetupWorkflow } from '@/setup/types.ts';
import { annotatePins, matchEnding, pinned, renderWorkflow } from '@/setup/workflows/actions.ts';
import {
	assetConflicts,
	assetSteps,
	binaryJobs,
	buildJobId,
	expression,
	gitIdentity,
	refSteps,
	releaseSteps,
} from '@/setup/workflows/binaries.ts';
import {
	deprecatedGeneratedReleaseJob,
	generatedJobNames,
	releaseJobMarkersWrittenByPreviousGenerator,
} from '@/setup/workflows/generated-job-names.ts';
import { rootPackageManifestFields } from '@/setup/workflows/root-package-manifest.ts';

const prepareMinutes = 120;
export function publishMinutes(packages: number): number {
	return Math.min(360, publishWaitMinutes + 60 * packages);
}
const executionInput = expression(`inputs.${executionIdInput}`);
const credentialAliasesInput = Schema.fromJsonString(
	Schema.Union([mutableArray(Schema.Unknown), Schema.Record(Schema.String, Schema.Unknown)]),
);
const distributionFilesInput = Schema.fromJsonString(mutableArray(Schema.String));
const runName = expression('inputs.beepboop_title || github.workflow');

function jobsOf(source: string | undefined): Record<string, unknown> {
	return object(Result.getOrElse(githubActionsYaml(source ?? ''), (): Record<string, unknown> => ({})).jobs);
}
function stepsOf(job: unknown): Record<string, unknown>[] {
	const steps = object(job).steps;
	return Array.isArray(steps) ? steps.map(object) : [];
}
export function workflowActions(source: string | undefined): Set<string> {
	return new Set(
		Object.values(jobsOf(source)).flatMap(job => stepsOf(job).flatMap(step => beepboopAction(step.uses) ?? [])),
	);
}
export interface WorkflowCredential {
	alias: string;
	environment?: string;
}
export interface WorkflowCredentials {
	credentials: WorkflowCredential[];
	unresolved: string[];
}
function operationGate(operation: Operation): string {
	return expression(`inputs.${operationInput} == '${operation}'`);
}
function condition(value: unknown): string {
	const source = String(value ?? '').trim();
	return (/^\$\{\{([\s\S]*)\}\}$/.exec(source)?.[1] ?? source).replace(/\s+/g, '');
}
function guards(job: unknown, operation: Operation): boolean {
	return condition(object(job).if) === condition(operationGate(operation));
}
const releaseGuardWrittenByPreviousGenerator =
	`inputs.${operationInput} == '${releaseJobMarkersWrittenByPreviousGenerator.dispatchedOperationInputValue}'`;
function beginStepIndex(job: unknown): number {
	return stepsOf(job).findIndex(step => actionRole(step.uses) === 'begin');
}
function guardedByReleaseGuardOfPreviousGenerator(job: unknown): boolean {
	const begin = stepsOf(job)[beginStepIndex(job)];
	return object(begin?.with).operation === releaseJobMarkersWrittenByPreviousGenerator.beginStepOperation
		&& condition(object(job).if) === condition(expression(releaseGuardWrittenByPreviousGenerator));
}
function guardsRelease(job: unknown): boolean {
	return guards(job, releaseOperation) || guardedByReleaseGuardOfPreviousGenerator(job);
}
function disabled(entry: unknown): boolean {
	return condition(object(entry).if) === 'false';
}
function skippedJobs(jobs: Record<string, unknown>): Set<string> {
	const skipped = new Set<string>(), visited = new Set<string>();
	const visit = (name: string): boolean => {
		if (visited.has(name)) return skipped.has(name);
		visited.add(name);
		const job = object(jobs[name]);
		const resilient = /\b(?:always|cancelled|failure)\(\)/.test(condition(job.if).replace(/'(?:[^']|'')*'/g, "''"));
		if (disabled(job) || (!resilient && jobNeeds(job.needs).some(need => visit(String(need))))) skipped.add(name);
		return skipped.has(name);
	};
	for (const name of Object.keys(jobs)) visit(name);
	return skipped;
}
function runsOperation(job: unknown, operation: Operation): boolean {
	const begin = stepsOf(job).find(step => actionRole(step.uses) === 'begin');
	return begin ? object(begin.with).operation === operation : guards(job, operation);
}
export function workflowCredentials(
	source: string | undefined,
	operation: Operation,
	selected?: string,
): WorkflowCredentials {
	const found = new Map<string, WorkflowCredential>(), unresolved = new Set<string>();
	const jobs = Object.entries(jobsOf(source));
	const integrated = selected || (jobs.length === 1 ? jobs[0]?.[0] : undefined);
	for (const [name, job] of jobs.filter(([name, job]) => name === integrated || runsOperation(job, operation))) {
		const declared = object(job).environment;
		const environment = typeof declared === 'string' ? declared : object(declared).name;
		for (const step of stepsOf(job)) {
			const action = beepboopAction(step.uses);
			const input = action === 'credentials'
				? object(step.with).aliases
				: action === 'publish'
				? object(step.with).credentials
				: undefined;
			if (input === undefined) continue;
			const parsed = safeDecode(credentialAliasesInput, String(input));
			if (!parsed.success || String(input).includes('${{')) {
				unresolved.add(name);
				continue;
			}
			const aliases: readonly unknown[] = Array.isArray(parsed.data) ? parsed.data : Object.values(parsed.data);
			for (const alias of aliases) {
				if (typeof alias !== 'string' || !alias) continue;
				const credential = typeof environment === 'string' ? { alias, environment } : { alias };
				found.set(JSON.stringify(credential), credential);
			}
		}
	}
	return { credentials: [...found.values()], unresolved: [...unresolved] };
}
function isCheckout(step: Record<string, unknown>): boolean {
	return typeof step.uses === 'string' && step.uses.startsWith('actions/checkout@');
}
function checkoutLocation(step: Record<string, unknown>): string {
	const inputs = object(step.with);
	return JSON.stringify([String(inputs.repository ?? ''), String(inputs.path ?? '')]);
}
const rootCheckout = checkoutLocation({});
function plannedCheckout(
	steps: Record<string, unknown>[],
	begin: number,
	planned: (ref: unknown) => boolean,
	location?: string,
): number {
	return steps.findIndex((step, index) =>
		index > begin && isCheckout(step) && step.if === undefined && !step['continue-on-error']
		&& (location === undefined || checkoutLocation(step) === location) && planned(object(step.with).ref)
	);
}
function stepsBetween(steps: Record<string, unknown>[], from: number, to: number): boolean {
	return steps.slice(from + 1, to).some(step => !isCheckout(step) && actionRole(step.uses) !== 'begin');
}
const publicationActions = ['report', 'publish', 'publish-refs', 'publish-release'];
function sourceBefore(steps: Record<string, unknown>[], planned: number): boolean {
	const begin = steps.findIndex(step => actionRole(step.uses) === 'begin');
	const checkout = steps.findIndex(isCheckout);
	return steps.slice(0, planned).some((step, index) =>
		publicationActions.includes(beepboopAction(step.uses) ?? '')
		|| typeof step.run === 'string' && ((begin >= 0 && index > begin) || (checkout >= 0 && index > checkout))
	);
}
function wiredJobs(jobs: Record<string, unknown>, stream: StreamName, operation: Operation): string[] {
	const generated = Object.entries(jobs).some(([name, job]) =>
		name.startsWith(binaryBuildJobPrefix) && stepsOf(job).some(step => object(step.with).ref === begunSource)
	);
	return Object.keys(jobs).filter(name =>
		!(generated && name === beginJobId && ownedBinaryJob(name, object(jobs[name])))
		&& stepsOf(jobs[name]).some(step =>
			actionRole(step.uses) === 'begin' && object(step.with).stream === stream
			&& object(step.with).operation === operation
		)
	);
}
function acrossJobs(
	root: Record<string, unknown>,
	wired: string[],
	choice: SetupWorkflow,
	packages: Package[],
	release: boolean,
	distributionFiles: string[] | undefined,
): string[] {
	const problems: string[] = [], jobs = object(root.jobs);
	const inner = (value: unknown) => /^\$\{\{\s*(.*?)\s*\}\}$/.exec(String(value ?? ''))?.[1]?.replace(/\s+/g, '');
	const beginId = (job: unknown) => stepsOf(job).find(step => actionRole(step.uses) === 'begin')?.id;
	const sourceOf = (job: unknown) => `fromJSON(steps.${String(beginId(job))}.outputs.context).sourceSha`;
	const carriesSource = (job: string, output: string) =>
		wired.includes(job) && inner(object(object(jobs[job]).outputs)[output]) === sourceOf(jobs[job]);
	if (workflowEvents(root).some(event => event !== 'workflow_dispatch')) {
		problems.push('a workflow that runs Beepboop in several jobs must run only on workflow_dispatch');
	}
	const inputs = object(object(object(root.on).workflow_dispatch).inputs);
	const execution = object(inputs[executionIdInput]), title = object(inputs[titleInput]);
	if (execution.type !== 'string' || execution.required !== true) {
		problems.push(`workflow_dispatch needs the required string input ${executionIdInput}`);
	}
	if (title.type !== 'string' || title.required === true) {
		problems.push('workflow_dispatch needs the optional string input beepboop_title');
	}
	for (const [name, value] of Object.entries(inputs)) {
		const own = name === executionIdInput || name === titleInput;
		if (!own && object(value).required === true && object(value).default === undefined) {
			problems.push(`required dispatch input ${name} needs a configured default`);
		}
	}
	if (root['run-name'] !== runName) problems.push(`set run-name to ${runName}`);
	const reported = new Set<string>(), used = new Set<string>(), skipped = skippedJobs(jobs);
	for (const [name, job] of Object.entries(jobs)) {
		const steps = stepsOf(job);
		if (!wired.includes(name)) {
			if (steps.some(step => ['report', 'publish'].includes(actionRole(step.uses) ?? ''))) {
				problems.push(`job ${name} reports publications without a begin step`);
			}
			continue;
		}
		const begins = steps.filter(step => actionRole(step.uses) === 'begin');
		const id = begins[0]?.id;
		if (begins.length > 1) problems.push(`job ${name} has more than one begin step`);
		if (typeof id !== 'string' || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) {
			problems.push(`job ${name}: begin needs a static step ID`);
		}
		if (object(begins[0]?.with)['execution-id'] !== executionInput) {
			problems.push(`job ${name}: begin must take inputs.${executionIdInput}`);
		}
		if (begins[0]?.if !== undefined || begins[0]?.['continue-on-error']) {
			problems.push(`job ${name}: run begin without if or continue-on-error`);
		}
		const permissions = object(job).permissions ?? root.permissions;
		if (permissions !== 'write-all' && object(permissions)['id-token'] !== 'write') {
			problems.push(`job ${name} needs id-token: write`);
		}
		const started = steps.findIndex(step => actionRole(step.uses) === 'begin');
		const planned = (value: unknown) => {
			const ref = inner(value), needed = /^needs\.([\w-]+)\.outputs\.([\w-]+)$/.exec(ref ?? '');
			return ref === sourceOf(job)
				|| !!(needed?.[1] && needed[2] && jobNeeds(object(job).needs).includes(needed[1])
					&& carriesSource(needed[1], needed[2]));
		};
		const first = plannedCheckout(steps, started, planned), unconditional = first >= 0;
		const early = unconditional && sourceBefore(steps, first);
		if (early) problems.push(`job ${name}: move the steps before the planned checkout after it`);
		if (
			!unconditional
			&& steps.some((step, index) => index > started && isCheckout(step) && planned(object(step.with).ref))
		) {
			problems.push(`job ${name}: check out the begin context sourceSha in a step without if or continue-on-error`);
		}
		for (const [index, step] of steps.entries()) {
			const action = beepboopAction(step.uses), runs = !skipped.has(name) && !disabled(step);
			if (action && runs) used.add(action);
			const ref = object(step.with).ref;
			if (isCheckout(step) && inner(ref) === sourceOf(job) && index < started) {
				problems.push(`job ${name}: check out the begin context sourceSha after the begin step`);
			} else if (isCheckout(step) && !planned(ref)) {
				const replaced = plannedCheckout(steps, started, planned, checkoutLocation(step));
				if (index > started || !unconditional) {
					problems.push(`job ${name}: check out the begin context sourceSha, or a job output that carries it`);
				} else if (replaced < 0) {
					problems.push(
						`job ${name}: check out the begin context sourceSha at the path and repository of the bootstrap checkout`,
					);
				} else if (!early && stepsBetween(steps, index, replaced)) {
					problems.push(
						`job ${name}: move the steps between the bootstrap checkout and the planned checkout after the planned checkout`,
					);
				}
			}
			if (
				distributionFiles?.length && action === 'publish-refs'
				&& !isDeepStrictEqual(
					safeDecode(distributionFilesInput, String(object(step.with).files)).data,
					distributionFiles,
				)
			) {
				problems.push(`job ${name}: pass the distribution files ${JSON.stringify(distributionFiles)} to publish-refs`);
			}
			if (actionRole(step.uses) !== 'report') continue;
			if (object(step.with)['execution-id'] !== expression(`steps.${String(id)}.outputs.execution-id`)) {
				problems.push(`job ${name}: report must take the begin execution ID`);
			}
			const entries = publicationEntries(object(step.with).publications);
			if (!entries) problems.push(`job ${name}: report publications must be a JSON array`);
			for (const entry of runs ? entries ?? [] : []) if (typeof entry.id === 'string') reported.add(entry.id);
		}
	}
	for (const pkg of packages) {
		const ledger = used.has('publish') && ledgerManagers.some(manager => manager === pkg.manager);
		if (!reported.has(packageId(pkg)) && !ledger) {
			problems.push(`report a result for ${packageId(pkg)} from a job with a begin step`);
		}
	}
	if (choice.tagPrefix && !used.has('publish-refs')) problems.push('tag the release with publish-refs');
	if (release && !used.has('publish-release')) problems.push('publish the GitHub release with publish-release');
	return problems;
}

/** Patch only selected jobs and the dispatch contract; leave other YAML nodes and comments intact. */
export function integrateWorkflow(
	snapshot: Snapshot,
	stream: StreamName,
	operation: Operation,
	choice: SetupWorkflow,
	packages: Package[],
	actionsRevision?: string,
	required: string[] = packages.map(packageId),
	release = false,
	distributionFiles?: string[],
): Result.Result<Integration, DomainError> {
	const path = workflowPath(choice.file), original = snapshot.files[path];
	const document = githubActionsYamlDocument(
		original ?? `name: ${workflowName(stream, operation)}\non: {}\njobs: {}\n`,
	);
	if (document.errors.length) return Result.fail(precondition(`${choice.file}: invalid YAML`));
	return Result.try({
		try: () =>
			integrate(
				document,
				snapshot,
				original,
				stream,
				operation,
				choice,
				packages,
				actionsRevision,
				required,
				release,
				distributionFiles,
			),
		catch: toDomainError,
	});
}
function workflowName(stream: StreamName, operation: Operation): string {
	const named = stream === defaultStreamName ? '' : ` ${stream}`;
	if (operation === prepareOperation) return `Prepare${named} release`;
	if (operation === releaseOperation) return `Release${named}`;
	return `Publish${named} ${operation}`;
}
interface Integration {
	content: string;
	blockers: string[];
	notes: string[];
}

function repeatedInsertStepBlocker(job: string): string {
	return `job ${job} repeats the \${{ insert }} key in a step that setup must change; change that step by hand`;
}

/** One workflow file, dispatched separately for preparation and publication. */
export function integrateReleaseWorkflow(
	snapshot: Snapshot,
	stream: StreamName,
	prepare: SetupWorkflow,
	releaseWorkflow: SetupWorkflow,
	packages: Package[],
	actionsRevision?: string,
	required: string[] = packages.map(packageId),
	published: Package[] = packages,
	release = false,
	distributionFiles?: string[],
): Result.Result<Integration, DomainError> {
	return Result.gen(function*() {
		const path = workflowPath(releaseWorkflow.file);
		const fail = (message: string): Integration => ({
			content: snapshot.files[path] ?? '',
			blockers: [`${releaseWorkflow.file}: ${message}`],
			notes: [],
		});
		const document = githubActionsYamlDocument(snapshot.files[path] ?? 'name: Release\non: {}\njobs: {}\n');
		if (document.errors.length) return fail('invalid YAML');
		const existing = snapshot.files[path] !== undefined;
		const raw = yield* Result.try({ try: () => object(yamlData(document)), catch: toDomainError });
		const jobs = object(raw.jobs);
		const deprecatedJobPresent = !Object.hasOwn(jobs, generatedJobNames.release)
			&& guardsRelease(jobs[deprecatedGeneratedReleaseJob]);
		const renamesDeprecatedJob = deprecatedJobPresent && releaseWorkflow.job === generatedJobNames.release;
		if (renamesDeprecatedJob) {
			const jobsNode = document.get('jobs', true);
			const pair = isMap(jobsNode)
				? jobsNode.items.find(item => isScalar(item.key) && item.key.value === deprecatedGeneratedReleaseJob)
				: undefined;
			if (pair && isScalar(pair.key)) pair.key.value = generatedJobNames.release;
			jobs[generatedJobNames.release] = jobs[deprecatedGeneratedReleaseJob];
			delete jobs[deprecatedGeneratedReleaseJob];
		}
		const prepareJob = prepare.job ?? generatedJobNames.prepare;
		const publishJob = releaseWorkflow.job
			?? (deprecatedJobPresent ? deprecatedGeneratedReleaseJob : generatedJobNames.release);
		if (prepare.file !== releaseWorkflow.file || prepareJob === publishJob) {
			return fail('preparation and publication need different jobs');
		}
		const built = Object.keys(jobs).filter(name => ownedBinaryJob(name, object(jobs[name])));
		if (
			existing && (Object.keys(jobs).length - built.length !== 2
				|| !guards(jobs[prepareJob], prepareOperation) || !guardsRelease(jobs[publishJob])
				|| Object.keys(object(raw.on)).some(event => event !== 'workflow_dispatch'))
		) {
			return fail(`shared workflows need separate preparation and publication jobs guarded by ${operationInput}`);
		}
		const migratesReleaseGuardOfPreviousGenerator = existing
			&& guardedByReleaseGuardOfPreviousGenerator(jobs[publishJob]);
		if (migratesReleaseGuardOfPreviousGenerator) {
			const stepPath = ['jobs', publishJob, 'steps', beginStepIndex(jobs[publishJob])];
			const step = document.getIn(stepPath, true);
			if (isNode(step) && repeatsGithubActionsInsertDirectiveKeys(step)) {
				return fail(repeatedInsertStepBlocker(publishJob));
			}
			document.setIn([...stepPath, 'with', 'operation'], releaseOperation);
		}
		for (const job of [prepareJob, publishJob]) {
			if (!existing) document.setIn(['jobs', job], document.createNode({ 'runs-on': hostedRunners.linux, steps: [] }));
			else document.deleteIn(['jobs', job, 'if']);
		}
		const jobsNode = document.get('jobs', true);
		if (!existing && isMap(jobsNode)) jobsNode.flow = false;
		let source = matchEnding(renderWorkflow(document), snapshot.files[path]);
		const blockers: string[] = [], notes: string[] = [];
		if (renamesDeprecatedJob) {
			notes.push(
				`${releaseWorkflow.file}: the setup PR renames the job ${deprecatedGeneratedReleaseJob} to ${generatedJobNames.release}.`,
			);
		} else if (publishJob === deprecatedGeneratedReleaseJob && deprecatedJobPresent) {
			notes.push(
				`${releaseWorkflow.file}: the job name ${deprecatedGeneratedReleaseJob} is deprecated. Choose the job ${generatedJobNames.release} to rename it.`,
			);
		}
		if (migratesReleaseGuardOfPreviousGenerator) {
			notes.push(
				`${releaseWorkflow.file}: the setup PR migrates the guard of job ${publishJob} from ${releaseGuardWrittenByPreviousGenerator} to inputs.${operationInput} == '${releaseOperation}' and its begin operation from ${releaseJobMarkersWrittenByPreviousGenerator.beginStepOperation} to ${releaseOperation}.`,
			);
		}
		for (const [operation, choice] of [[prepareOperation, prepare], [releaseOperation, releaseWorkflow]] as const) {
			const result = yield* integrateWorkflow(
				{ ...snapshot, files: { ...snapshot.files, [path]: source } },
				stream,
				operation,
				{
					...choice,
					job: operation === prepareOperation ? prepareJob : publishJob,
					existingTriggers: 'keep-and-report',
				},
				operation === prepareOperation ? packages : published,
				actionsRevision,
				required,
				operation === releaseOperation && release,
				operation === releaseOperation ? distributionFiles : undefined,
			);
			source = result.content;
			blockers.push(...result.blockers);
			notes.push(...result.notes);
		}
		const combined = githubActionsYamlDocument(source);
		combined.setIn(['on', 'workflow_dispatch', 'inputs', operationInput], {
			description: 'Release step',
			type: 'choice',
			options: [...reservedOperations],
			default: releaseOperation,
			required: true,
		});
		combined.setIn(['jobs', prepareJob, 'if'], operationGate(prepareOperation));
		combined.setIn(['jobs', publishJob, 'if'], operationGate(releaseOperation));
		for (
			const name of releaseWorkflow.binaries ? [beginJobId, ...releaseWorkflow.binaries.builds.map(buildJobId)] : []
		) {
			combined.setIn(['jobs', name, 'if'], operationGate(releaseOperation));
		}
		return { content: matchEnding(renderWorkflow(combined), snapshot.files[path]), blockers, notes };
	});
}
const migratableKeys = ['id', 'name', 'run', 'if', 'env', 'continue-on-error', 'timeout-minutes'];
const carriedKeys = ['if', 'continue-on-error', 'timeout-minutes'];
function texts(value: unknown): string[] {
	if (typeof value === 'string') return [value];
	if (Array.isArray(value)) return value.flatMap(texts);
	return typeof value === 'object' && value !== null ? Object.values(value).flatMap(texts) : [];
}
function readsStep(value: unknown, id: string): boolean {
	const name = escapeRegExp(id);
	const reference = new RegExp(
		`\\bsteps\\s*(?:\\.\\s*${name}(?![\\w-])|\\[\\s*(?:'${name}'|"${name}")\\s*\\])`,
		'i',
	);
	return texts(value).some(text => reference.test(text));
}
function migratedSettings(
	step: Record<string, unknown>,
	credentialNames: string[],
): Record<string, unknown> | undefined {
	if (Object.keys(step).some(key => !migratableKeys.includes(key))) return undefined;
	const entries = Object.entries(object(step.env));
	const fromCredentials = (value: unknown) => readsStep(value, 'beepboop_credentials');
	if (!entries.every(([name, value]) => !fromCredentials(value) || credentialNames.includes(name))) return undefined;
	const env = entries.filter(([, value]) => !fromCredentials(value));
	return {
		...Object.fromEntries(carriedKeys.flatMap(key => step[key] === undefined ? [] : [[key, step[key]]])),
		...(env.length ? { env: Object.fromEntries(env) } : {}),
	};
}
const publicationEntriesInput = Schema.fromJsonString(
	mutableArray(looseStruct({ id: Schema.optional(Schema.Unknown) })),
);
function publicationEntries(value: unknown): { id?: unknown }[] | undefined {
	if (value === undefined || value === '') return [];
	if (typeof value !== 'string') return undefined;
	return safeDecode(publicationEntriesInput, value).data;
}
function aliasTargets(document: Document): Map<Alias, Node> {
	const bound = new Map<string, Node>(), targets = new Map<Alias, Node>();
	visit(document, {
		Node(_, entry) {
			const target = isAlias(entry) ? bound.get(entry.source) : undefined;
			if (isAlias(entry) && target) targets.set(entry, target);
			else if (entry.anchor) bound.set(entry.anchor, entry);
		},
	});
	return targets;
}
type StepsRewrite = 'rewritten' | 'refusedToDropRepeatedInsertDirectiveKeys';
function setSteps(
	document: Document,
	jobName: string,
	steps: Record<string, unknown>[],
	previous: unknown,
	targets: Map<Alias, Node>,
): StepsRewrite {
	const path = ['jobs', jobName, 'steps'];
	const sequence = document.getIn(path, true);
	if (!isSeq(sequence) || !Array.isArray(previous)) {
		document.setIn(path, steps);
		return 'rewritten';
	}
	const nodes = sequence.items, taken = new Set<number>();
	const matches = steps.map(step => {
		const index = previous.findIndex((entry, at) => !taken.has(at) && isDeepStrictEqual(entry, step));
		if (index >= 0 && index < nodes.length) taken.add(index);
		return index >= 0 && index < nodes.length ? index : undefined;
	});
	let settled = false;
	while (!settled) {
		const bound = new Map<string, Node>(), rebound = new Set<number>();
		let position: number | undefined;
		const walk = (root: Document | Node): void => {
			visit(root, {
				Node(_, entry) {
					if (entry === sequence) {
						for (const [at, index] of matches.entries()) {
							const kept = index === undefined ? undefined : nodes[index];
							if (!isNode(kept)) continue;
							position = at;
							walk(kept);
						}
						position = undefined;
						return visit.SKIP;
					}
					if (!isAlias(entry)) {
						if (entry.anchor) bound.set(entry.anchor, entry);
					} else if (position !== undefined && bound.get(entry.source) !== targets.get(entry)) {
						rebound.add(position);
					}
					return undefined;
				},
			});
		};
		walk(document);
		for (const at of rebound) matches[at] = undefined;
		settled = rebound.size === 0;
	}
	const keptIndexes = new Set(matches.flatMap(index => index === undefined ? [] : [index]));
	const dropsRepeatedInsertDirectiveKeys = nodes.some((node, index) =>
		!keptIndexes.has(index) && isNode(node) && repeatsGithubActionsInsertDirectiveKeys(node)
	);
	if (dropsRepeatedInsertDirectiveKeys) return 'refusedToDropRepeatedInsertDirectiveKeys';
	sequence.items = steps.map((step, position) => {
		const index = matches[position];
		return index === undefined ? document.createNode(step) : nodes[index];
	});
	return 'rewritten';
}
function integrate(
	document: Document.Parsed,
	snapshot: Snapshot,
	original: string | undefined,
	stream: StreamName,
	operation: Operation,
	choice: SetupWorkflow,
	packages: Package[],
	actionsRevision: string | undefined,
	required: string[],
	release: boolean,
	distributionFiles?: string[],
): Integration {
	const root = object(yamlData(document)), jobs = object(root.jobs);
	const targets = aliasTargets(document);
	let emptied = false;
	const blockers: string[] = [], notes: string[] = [];
	const fail = (message: string) => blockers.push(`${choice.file}: ${message}`);
	const wired = original && !choice.binaries && operation !== prepareOperation
		? wiredJobs(jobs, stream, operation)
		: [];
	const obstacles = jobObstacles(jobs);
	if (wired.length > 1 || wired.some(name => obstacles[name]?.some(reason => reason.startsWith('needs ')))) {
		for (const problem of acrossJobs(root, wired, choice, packages, release, distributionFiles)) fail(problem);
		if (!blockers.length) {
			notes.push(`${choice.file}: runs Beepboop in jobs ${wired.join(', ')}; setup leaves the workflow unchanged.`);
		}
		return { content: original ?? '', blockers, notes };
	}
	const jobName = choice.job || (Object.keys(jobs).length === 1 ? Object.keys(jobs)[0] : undefined)
		|| (original ? '' : operation);
	if (!jobName || (original && !jobs[jobName])) {
		fail('choose an existing job');
		return { content: original ?? '', blockers, notes };
	}
	const job = object(jobs[jobName]);
	const binaries = choice.binaries;
	if (binaries && operation !== releaseOperation) {
		fail('binary builds belong to the release workflow');
		return { content: original ?? '', blockers, notes };
	}
	const jobsNode = document.get('jobs', true), jobsMap = isMap(jobsNode) ? jobsNode : undefined;
	if (binaries && !jobsMap) {
		fail('jobs must be a plain mapping, not an alias');
		return { content: original ?? '', blockers, notes };
	}
	const buildJobs = binaries?.builds.map(buildJobId) ?? [];
	const binaryJobIds = binaries ? [beginJobId, ...buildJobs] : [];
	if (binaryJobIds.includes(jobName)) {
		fail(`job ${jobName} conflicts with a binary build job`);
		return { content: original ?? '', blockers, notes };
	}
	for (const name of binaryJobIds) {
		if (jobs[name] !== undefined && !ownedBinaryJob(name, object(jobs[name]))) {
			fail(`job ${name} already exists and is not a Beepboop binary build`);
		}
	}
	for (const conflict of binaries ? assetConflicts(binaries) : []) fail(conflict);
	const stale = binaries || operation !== releaseOperation
		? []
		: Object.keys(jobs).filter(name => name !== jobName && ownedBinaryJob(name, object(jobs[name])));
	for (const name of stale) document.deleteIn(['jobs', name]);
	const needs = jobNeeds(job.needs).filter(need => typeof need !== 'string' || !stale.includes(need));
	if (stale.length && !needs.length) document.deleteIn(['jobs', jobName, 'needs']);
	else if (stale.length) document.setIn(['jobs', jobName, 'needs'], needs);
	const buildNeeds = needs.length > 0 && needs.every(need => typeof need === 'string' && buildJobs.includes(need));
	if (job.uses || job.strategy || (needs.length && !buildNeeds) || job.if || job.container) {
		fail(
			'reusable, matrix, dependent, conditional or container jobs require explicit workflow integration before setup',
		);
		return { content: original ?? '', blockers, notes };
	}
	const events = workflowEvents(root);
	if (events.some(event => event !== 'workflow_dispatch') && choice.existingTriggers !== 'replace-with-dispatch') {
		fail(
			'set existingTriggers to replace-with-dispatch to hand publication control to Beepboop; preserving automatic publication requires a separate workflow',
		);
	}
	if (
		choice.existingTriggers === 'replace-with-dispatch' && Object.keys(jobs).length > 1
		&& events.some(event => event !== 'workflow_dispatch')
	) {
		fail('changing triggers would affect other jobs; split the selected job into a dedicated dispatch workflow first');
	}
	const trigger = choice.existingTriggers === 'replace-with-dispatch' ? {} : object(root.on);
	const dispatch = object(trigger.workflow_dispatch), inputs = object(dispatch.inputs);
	for (const [name, value] of Object.entries(inputs)) {
		if (name !== executionIdInput && object(value).required === true && object(value).default === undefined) {
			fail(`required dispatch input ${name} needs a configured default`);
		}
	}
	if (events.some(event => event !== 'workflow_dispatch') && choice.existingTriggers === 'replace-with-dispatch') {
		notes.push(`${choice.file}: replaces ${events.join(', ')} triggers with Beepboop dispatches.`);
	}
	const existingId = object(inputs[executionIdInput]), existingTitle = object(inputs[titleInput]);
	document.set('run-name', runName);
	document.set('on', {
		...trigger,
		workflow_dispatch: {
			...dispatch,
			inputs: {
				...inputs,
				[executionIdInput]: existingId.type === 'string' && existingId.required === true
					? existingId
					: { description: 'Beepboop execution', required: true, type: 'string' },
				[titleInput]: existingTitle.type === 'string' && existingTitle.required !== true
					? existingTitle
					: { description: 'Beepboop run title', required: false, type: 'string' },
			},
		},
	});
	const permissions = job.permissions ?? root.permissions;
	if (typeof permissions === 'string') {
		fail('expand permissions to an explicit mapping before integration');
	}
	const granted = object(permissions);
	if (granted['id-token'] !== 'write' || granted.contents === undefined) {
		document.setIn(['jobs', jobName, 'permissions'], {
			...granted,
			contents: granted.contents ?? 'read',
			'id-token': 'write',
		});
	}
	if (!original) document.setIn(['jobs', jobName, 'runs-on'], hostedRunners.linux);
	let steps = Array.isArray(job.steps) ? job.steps.map(object) : [];
	const uploaded = steps.findIndex(step => step.id === 'beepboop_binaries');
	if (!binaries && operation === releaseOperation && uploaded >= 0) {
		const download = steps.findIndex(step =>
			typeof step.uses === 'string' && /^actions\/download-artifact@/.test(step.uses)
		);
		const start = download >= 0 && download < uploaded ? download : uploaded;
		steps.splice(start, uploaded - start + 1);
	}
	if (steps.filter(step => actionRole(step.uses) === 'begin').length > 1) {
		fail('multiple begin steps need manual integration');
	}
	if (operation === releaseOperation && steps.some(step => actionRole(step.uses) === 'prepare')) {
		fail('a preparation job cannot also be the publication job');
	}
	if (operation === prepareOperation && steps.some(step => actionRole(step.uses) === 'report')) {
		fail('a publication job cannot also be the preparation job');
	}
	const existingBegin = steps.find(step => actionRole(step.uses) === 'begin');
	const id = typeof existingBegin?.id === 'string' ? existingBegin.id : 'beepboop';
	if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) fail('begin action needs a static step ID');
	if (!existingBegin && steps.some(step => step.id === id)) fail(`step ID ${id} is already used`);
	const context = expression(`steps.${id}.outputs.context`);
	const action = (name: string) => {
		// A local integration is evidence, not a repository-name special case.
		if (['action.yml', 'action.yaml'].some(file => snapshot.files[`actions/${name}/${file}`])) {
			return `$/actions/${name}`;
		}
		return beepboopActionReference(name, actionsRevision);
	};
	if (existingBegin) {
		if (object(existingBegin.with).stream !== stream || object(existingBegin.with).operation !== operation) {
			fail('existing begin action belongs to a different stream or operation');
		}
		if (object(existingBegin.with)['execution-id'] !== executionInput) {
			fail(`existing begin action must take inputs.${executionIdInput}`);
		}
	} else {
		const checkouts = steps.filter(isCheckout);
		if (checkouts.length > 1 || checkouts.some(step => object(step.with).path || object(step.with).repository)) {
			fail('multiple or non-root checkouts need manual integration');
		}
		const checkout = checkouts[0] ?? {};
		steps = steps.filter(step => !checkouts.includes(step));
		steps.unshift(
			{ uses: pinned('checkout'), with: { ...object(checkout.with), 'persist-credentials': false } },
			{ uses: action('begin'), id, with: { 'execution-id': executionInput, stream, operation } },
			{
				uses: pinned('checkout'),
				with: {
					...object(checkout.with),
					ref: expression(`fromJSON(steps.${id}.outputs.context).sourceSha`),
					'persist-credentials': false,
				},
			},
		);
	}
	const beginIndex = steps.findIndex(step => actionRole(step.uses) === 'begin');
	const sourceRef = expression(`fromJSON(steps.${id}.outputs.context).sourceSha`);
	if (existingBegin && plannedCheckout(steps, beginIndex, ref => ref === sourceRef, rootCheckout) < 0) {
		const checkouts = steps.filter(isCheckout);
		if (steps.slice(0, beginIndex).some(step => !checkouts.includes(step))) {
			fail(
				'steps before begin need explicit integration; prepare dependencies and build output after the planned checkout',
			);
			return { content: original ?? '', blockers, notes };
		}
		if (
			checkouts.length <= 1 && checkouts.every(step => {
				const inputs = object(step.with);
				return !inputs.path && !inputs.repository && !inputs.ref;
			})
		) {
			const checkout = checkouts[0] ?? {};
			const bootstrap = {
				...checkout,
				uses: pinned('checkout'),
				with: { ...object(checkout.with), 'persist-credentials': false },
			};
			const checkoutIndex = steps.indexOf(checkout);
			if (checkoutIndex >= 0 && checkoutIndex < beginIndex) steps[checkoutIndex] = bootstrap;
			else {
				steps = steps.filter(step => step !== checkout);
				steps.splice(steps.indexOf(existingBegin), 0, bootstrap);
			}
			steps.splice(steps.indexOf(existingBegin) + 1, 0, {
				uses: pinned('checkout'),
				with: { ...object(checkout.with), ref: sourceRef, 'persist-credentials': false },
			});
			notes.push(`${choice.file}: checks out the planned release commit after the existing begin step.`);
		}
	}
	const integratedBeginIndex = steps.findIndex(step => actionRole(step.uses) === 'begin');
	const approvedIndex = plannedCheckout(steps, integratedBeginIndex, ref => ref === sourceRef, rootCheckout);
	const firstCheckout = steps.findIndex(isCheckout);
	if (approvedIndex < 0) fail('checkout the execution sourceSha after begin');
	else if (sourceBefore(steps, approvedIndex)) {
		fail('move the steps before the checkout of the execution sourceSha after that checkout');
	} else if (firstCheckout < integratedBeginIndex && stepsBetween(steps, firstCheckout, approvedIndex)) {
		fail('move the steps between the first checkout and the checkout of the execution sourceSha after that checkout');
	}
	const credentials = choice.credentials ?? {}, aliases = [...new Set(Object.values(credentials))];
	const mise =
		['mise.toml', '.mise.toml', '.config/mise.toml', '.tool-versions'].some(path => snapshot.files[path] !== undefined)
		&& !steps.some(step => typeof step.uses === 'string' && step.uses.startsWith('jdx/mise-action@'));
	const commandSteps = (step: Record<string, unknown>): Record<string, unknown>[] => {
		const manifest = rootPackageManifestFields(snapshot);
		const bun = distributionFiles && manifest.packageManager?.startsWith('bun@') === true
			&& !steps.some(entry => typeof entry.uses === 'string' && entry.uses.startsWith('oven-sh/setup-bun@'));
		const toolchain = mise ? [{ uses: pinned('mise') }] : bun ? [{ uses: pinned('setupBun') }] : [];
		const script = typeof step.run === 'string' && step.run.includes('\n') && !step.run.endsWith('\n')
			? { ...step, run: `${step.run}\n` }
			: step;
		if (!aliases.length) return [...toolchain, script];
		if (steps.some(entry => entry.id === 'beepboop_credentials')) fail('step ID beepboop_credentials is already used');
		return [
			...toolchain,
			{
				id: 'beepboop_credentials',
				uses: action('credentials'),
				with: { 'execution-id': expression(`steps.${id}.outputs.execution-id`), aliases: JSON.stringify(aliases) },
			},
			{
				...script,
				env: Object.fromEntries(
					Object.entries(credentials).map(([name, alias]) => [
						name,
						expression(`fromJSON(steps.beepboop_credentials.outputs.values)['${alias}']`),
					]),
				),
			},
		];
	};
	const distributionScript = distributionFiles?.length
		? choice.commands.split('\n').filter(line => line.trim() !== ledgerCommand).join('\n').trim()
		: undefined;
	const usesLedger = choice.commands.trim() === ledgerCommand || !!distributionFiles?.length
			&& choice.commands.split('\n').some(line => line.trim() === ledgerCommand);
	const plainStep = operation !== prepareOperation && usesLedger
		? steps.findIndex(step =>
			step.id === 'beepboop_publish' && typeof step.run === 'string' && plainCrateNames(step.run)
		)
		: -1;
	const carried = plainStep >= 0 ? migratedSettings(object(steps[plainStep]), Object.keys(credentials)) : undefined;
	if (plainStep >= 0 && carried) {
		const crates = packages.filter(pkg => pkg.manager === 'cargo').map(pkg => pkg.name).sort();
		const named = plainCrateNames(String(steps[plainStep]?.run))?.sort();
		if (named && crates.length === named.length && crates.every((name, index) => name === named[index])) {
			const recorded = new Set(
				packages.filter(pkg =>
					!choice.publicationSteps[packageId(pkg)] && ledgerManagers.some(manager => manager === pkg.manager)
				)
					.map(packageId),
			);
			const execution = expression(`steps.${id}.outputs.execution-id`);
			const beyondSteps = { ...job, steps: undefined };
			const migrated = steps.flatMap((step, index) => {
				if (index === plainStep) {
					return [{
						id: 'beepboop_publish',
						name: 'Publish selected packages',
						...carried,
						uses: action('publish'),
						with: {
							'execution-id': execution,
							...(aliases.length ? { credentials: JSON.stringify(credentials) } : {}),
						},
					}];
				}
				if (actionRole(step.uses) !== 'report') return [step];
				const reported = object(step.with);
				if (reported['execution-id'] !== execution || reported.service !== undefined) return [step];
				const results = publicationEntries(reported.publications);
				if (!results) return [step];
				const kept = results.filter(entry => !(typeof entry.id === 'string' && recorded.has(entry.id)));
				const consumed = typeof step.id === 'string'
					&& readsStep([beyondSteps, steps.filter(other => other !== step)], step.id);
				if (kept.length || reported.artifacts || consumed) {
					return [{ ...step, with: { ...reported, publications: `${JSON.stringify(kept, null, 2)}\n` } }];
				}
				emptied = true;
				return [];
			});
			steps = migrated.filter(step =>
				step.id !== 'beepboop_credentials'
				|| readsStep([beyondSteps, migrated.filter(other => other !== step)], 'beepboop_credentials')
			);
		}
	}
	if (operation === prepareOperation) {
		const prepareSteps = steps.filter(step => actionRole(step.uses) === 'prepare');
		if (!prepareSteps.length) {
			if (!choice.commands.trim()) fail('supply preparation commands to update lockfiles, build and validate');
			steps.splice(approvedIndex + 1, 0, { uses: action('prepare'), with: { mode: 'apply', context } });
			if (choice.commands.trim()) steps.push(...commandSteps({ name: 'Prepare and validate', run: choice.commands }));
			steps.push({ uses: action('prepare'), with: { mode: 'submit', context } });
		} else if (
			!prepareSteps.some(step => object(step.with).mode === 'apply' && object(step.with).context === context)
			|| !prepareSteps.some(step => object(step.with).mode === 'submit' && object(step.with).context === context)
		) fail('preparation needs apply and submit steps using the begin context');
	} else if (binaries && steps.some(step => ['report', 'publish'].includes(actionRole(step.uses) ?? ''))) {
		const download = steps.findIndex(step =>
			typeof step.uses === 'string' && /^actions\/download-artifact@/.test(step.uses)
		);
		const release = steps.findIndex(step => beepboopAction(step.uses) === 'publish-release');
		const tagging = steps.findIndex(step =>
			['token', 'publish-refs', 'publish-release'].includes(beepboopAction(step.uses) ?? '')
		);
		const report = steps.findIndex(step => actionRole(step.uses) === 'report');
		if (steps.some(step => step.id === 'beepboop_binaries')) {
			if (download >= 0 && download < release) {
				steps.splice(download, release - download + 1, ...releaseSteps(id, action));
			}
		} else if (tagging >= 0) {
			steps.splice(tagging, 0, ...assetSteps(id));
		} else {
			const published = steps.findIndex(step => actionRole(step.uses) === 'publish');
			steps.splice(report >= 0 ? report : published + 1, 0, ...releaseSteps(id, action));
		}
	} else if (!steps.some(step => ['report', 'publish'].includes(actionRole(step.uses) ?? ''))) {
		if (!original && !choice.commands.trim() && !binaries && !choice.tagPrefix) fail('supply publication commands');
		const ledger = usesLedger;
		if (ledger && distributionScript) {
			steps.push(
				...commandSteps({ id: 'beepboop_action_build', name: 'Build action distribution', run: distributionScript }),
			);
		}
		if (choice.commands.trim()) {
			if (steps.some(step => step.id === 'beepboop_publish')) fail('step ID beepboop_publish is already used');
			steps.push(
				...(ledger
					? [...(mise ? [{ uses: pinned('mise') }] : []), {
						id: 'beepboop_publish',
						name: 'Publish selected packages',
						uses: action('publish'),
						with: {
							'execution-id': expression(`steps.${id}.outputs.execution-id`),
							...(aliases.length ? { credentials: JSON.stringify(credentials) } : {}),
						},
					}]
					: commandSteps({ id: 'beepboop_publish', name: 'Publish selected packages', run: choice.commands })),
			);
		}
		if (binaries) steps.push(...releaseSteps(id, action));
		else if (choice.tagPrefix) steps.push(...refSteps(id, action));
		const tagged = (pkg: Package) => pkg.manager === 'go' && (binaries !== undefined || choice.tagPrefix !== undefined);
		const recorded = (pkg: Package) =>
			ledger && !choice.publicationSteps[packageId(pkg)] && ledgerManagers.some(manager => manager === pkg.manager);
		const publications = packages.filter(pkg => !recorded(pkg)).map(pkg => {
			const step = choice.publicationSteps[packageId(pkg)]
				?? (tagged(pkg) ? 'beepboop_refs' : choice.commands.trim() ? 'beepboop_publish' : '');
			if (
				!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(step)
				|| !steps.some(entry => entry.id === step && (entry.run || step === 'beepboop_refs'))
			) {
				fail(`select the publishing command step for ${packageId(pkg)}`);
			}
			return {
				id: packageId(pkg),
				manager: pkg.manager,
				name: pkg.name,
				version: expression(`fromJSON(steps.${id}.outputs.context).version`),
				required: required.includes(packageId(pkg)),
				outcome: step === 'beepboop_publish' && isCratePublishScript(choice.commands, pkg.name)
					? expression(
						`case(steps.${step}.outputs['${pkg.name}'] == 'succeeded', 'succeeded', steps.${step}.outcome == 'failure', 'failed', job.status == 'cancelled', 'cancelled', 'failed')`,
					)
					: expression(
						`case(steps.${step}.outcome == 'success', 'succeeded', steps.${step}.outcome == 'failure', 'failed', job.status == 'cancelled', 'cancelled', 'failed')`,
					),
			};
		});
		if (!ledger || publications.length) {
			steps.push({
				uses: action('report'),
				if: expression(`always() && steps.${id}.outcome == 'success'`),
				with: {
					'execution-id': expression(`steps.${id}.outputs.execution-id`),
					publications: `${JSON.stringify(publications, null, 2)}\n`,
				},
			});
		}
	}
	if (
		operation === releaseOperation && choice.tagPrefix && !binaries
		&& !steps.some(step => beepboopAction(step.uses) === 'publish-refs')
	) {
		const reportIndex = steps.findIndex(step => actionRole(step.uses) === 'report');
		steps.splice(reportIndex < 0 ? steps.length : reportIndex, 0, ...refSteps(id, action));
	}
	steps = steps.map(step => {
		if (beepboopAction(step.uses) !== 'publish-refs') return step;
		const env = object(step.env);
		const source = /^\$\{\{\s*steps\.([A-Za-z_][\w-]*)\.outputs\.token\s*\}\}$/.exec(String(object(step.with).token))
			?.[1];
		const issued = steps.some(entry => entry.id === source && beepboopAction(entry.uses) === 'token');
		const stale = (key: string) =>
			isGithubActionsInsertDirectiveKeyText(key)
			&& /^\$\{\{\s*fromJSON\(steps\.[A-Za-z_][\w-]*\.outputs\.(?:gitId(?:\s*\|\|\s*'\{\}')?|git-identity)\)\s*\}\}$/
				.test(String(env[key]));
		const identified = Object.keys(env).some(key =>
			(isGithubActionsInsertDirectiveKeyText(key) && !stale(key)) || key === 'GIT_COMMITTER_NAME'
		);
		if (!source || !issued || identified) return step;
		const kept = Object.fromEntries(Object.entries(env).filter(([key]) => !stale(key)));
		return { ...step, env: { ...kept, ...gitIdentity(source) } };
	});
	const refStep = (step: Record<string, unknown>) => beepboopAction(step.uses) === 'publish-refs';
	const beforeRefs = steps.findIndex(refStep);
	if (
		distributionScript && beforeRefs >= 0
		&& !steps.slice(approvedIndex + 1, beforeRefs).some(step =>
			typeof step.run === 'string' && step.run.trim() === distributionScript
		)
	) {
		const previousBuild = steps.findIndex(step => step.id === 'beepboop_action_build');
		const build = previousBuild >= 0 ? steps[previousBuild] : undefined;
		if (build && typeof build.run !== 'string') {
			fail('step ID beepboop_action_build is already used by a different action');
		} else {
			if (previousBuild >= 0) steps.splice(previousBuild, 1);
			steps.splice(
				steps.findIndex(refStep),
				0,
				...commandSteps({
					...build,
					id: 'beepboop_action_build',
					name: 'Build action distribution',
					run: distributionScript,
				}),
			);
		}
	}
	const refs = steps.findIndex(refStep);
	if (refs >= 0 && distributionFiles) {
		const step = steps[refs];
		if (step) {
			const { files: _files, ...inputs } = object(step.with);
			steps[refs] = {
				...step,
				with: { ...inputs, ...(distributionFiles.length ? { files: JSON.stringify(distributionFiles) } : {}) },
			};
		}
	}
	if (
		operation === releaseOperation && release && refs >= 0
		&& !steps.some(step => beepboopAction(step.uses) === 'publish-release')
	) {
		steps.splice(refs + 1, 0, {
			uses: action('publish-release'),
			with: { 'execution-id': expression(`steps.${id}.outputs.execution-id`) },
		});
	}
	if (
		aliases.length && !steps.some(step => step.id === 'beepboop_credentials' || actionRole(step.uses) === 'publish')
	) {
		fail('credentials need setup commands to receive them, or a beepboop_credentials step in the job');
	}
	const reports = steps.filter(step => actionRole(step.uses) === 'report');
	const begun = expression(`steps.${id}.outputs.execution-id`);
	const report = reports.find(step => object(step.with)['execution-id'] === begun)
		?? (emptied ? undefined : reports[0]);
	if (
		operation === releaseOperation && report
		&& (!object(report.with).publications || object(report.with)['execution-id'] !== begun)
	) {
		fail('report must provide publication results and the begin execution ID');
	}
	if (operation === prepareOperation) {
		const applyIndex = steps.findIndex(step =>
			actionRole(step.uses) === 'prepare' && object(step.with).mode === 'apply'
		);
		const submitIndex = steps.findIndex(step =>
			actionRole(step.uses) === 'prepare' && object(step.with).mode === 'submit'
		);
		if (applyIndex <= approvedIndex || submitIndex <= applyIndex) {
			fail('preparation must apply after checkout and submit after validation');
		}
	}
	// Only rewrite the steps sequence when integration changes it; existing steps keep comments.
	if (
		(!existingBegin || !isDeepStrictEqual(steps, job.steps))
		&& setSteps(document, jobName, steps, job.steps, targets) === 'refusedToDropRepeatedInsertDirectiveKeys'
	) {
		fail(repeatedInsertStepBlocker(jobName));
		return { content: original ?? '', blockers, notes };
	}
	if (jobsMap && (!original || binaries)) jobsMap.flow = false;
	if (binaries && jobsMap) {
		const begin = { uses: action('begin'), id, with: { 'execution-id': executionInput, stream, operation } };
		const builds = binaryJobs(binaries, begin, id);
		for (const [name, build] of Object.entries(builds)) {
			const kept = object(jobs[name])['timeout-minutes'];
			if (kept !== undefined) build['timeout-minutes'] = kept;
			jobsMap.delete(name);
		}
		jobsMap.items.unshift(
			...Object.entries(builds).map(([name, build]) => {
				const pair = document.createPair(name, build, { aliasDuplicateObjects: false });
				if (isNode(pair.value)) {
					visit(pair.value, {
						Scalar(_, scalar) {
							if (typeof scalar.value === 'string' && scalar.value.includes('\n')) scalar.type = 'BLOCK_LITERAL';
						},
					});
				}
				return pair;
			}),
		);
		document.setIn(['jobs', jobName, 'needs'], buildJobs);
		document.setIn(['jobs', jobName, 'permissions'], {
			...granted,
			contents: 'write',
			'id-token': 'write',
			attestations: 'write',
		});
	}
	if (!blockers.length && job['timeout-minutes'] === undefined) {
		document.setIn(
			['jobs', jobName, 'timeout-minutes'],
			operation === prepareOperation ? prepareMinutes : publishMinutes(packages.length),
		);
	}
	const unchanged = original !== undefined
		&& isDeepStrictEqual(yamlData(githubActionsYamlDocument(original)), yamlData(document));
	return {
		content: unchanged ? original : matchEnding(annotatePins(renderWorkflow(document)), original),
		blockers,
		notes,
	};
}
