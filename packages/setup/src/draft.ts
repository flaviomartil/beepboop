import { Effect, Result, Schema } from 'effect';
import { binaryCandidates } from '@/discovery/domain/analysis/binary-candidates.ts';
import { companionProposals } from '@/discovery/domain/analysis/companions.ts';
import { discover } from '@/discovery/domain/discover.ts';
import type { ReleaseGraph } from '@/discovery/domain/release-graph/graph.ts';
import { code, inferReleaseGraph } from '@/discovery/domain/release-graph/graph.ts';
import type { WorkflowEvidence } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import { validateAgainst } from '@/discovery/validation/validate.ts';
import { candidateOf, leftOut, unbuildable } from '@/domain/binary-platforms.ts';
import { canVerifyPublication, isLockfile } from '@/domain/catalog.ts';
import { canonicalConfiguration } from '@/domain/configuration/canonical.ts';
import { withoutDefaults } from '@/domain/configuration/minimal.ts';
import { configurationPath, configurationSchemaUrl } from '@/domain/configuration/path.ts';
import { mergeConfiguration, parseRepositoryConfiguration } from '@/domain/configuration/presets.ts';
import type { Configuration } from '@/domain/configuration/schema.ts';
import { configurationDiagnostics, dispatchMode, observeMode } from '@/domain/configuration/schema.ts';
import type { Inventory, Snapshot } from '@/domain/inventory.ts';
import { matchesPackage, packageId, selectorKey } from '@/domain/package-identity.ts';
import { packageMarkdown } from '@/domain/package-label.ts';
import { publishable } from '@/domain/package-publication.ts';
import { formatJson, json } from '@/domain/parsing/json.ts';
import { defaultPreset } from '@/domain/preset.ts';
import type { PresetRevisions } from '@/domain/preset-revision.ts';
import { presetRevisionTexts } from '@/domain/preset-revision.ts';
import { fromJson, fromPromise, toDomainError } from '@/domain/problems/classify.ts';
import { blocking } from '@/domain/problems/diagnostics.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeRequest, precondition } from '@/domain/problems/domain-error.ts';
import { prepareOperation, releaseOperation, reservedOperations } from '@/domain/release-operation.ts';
import { startWorkflowFile } from '@/domain/release-start.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import {
	actionAliasesOperation,
	actionAliasesWorkflowFile,
	choosesVersionLanding,
	setupChoicesSchema,
	startable,
} from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import {
	defaultExistingTriggers,
	defaultPublishWhen,
	defaultVersionLanding,
	publishWhenSentences,
	versionLandsSentences,
} from '@/domain/setup-terms.ts';
import { newVersionStartRefusal } from '@/domain/start-refusal.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { versionsInFiles } from '@/domain/version-tags.ts';
import { operationInput } from '@/domain/workflow-inputs.ts';
import { isWorkflowPath, workflowPath } from '@/domain/workflow-path.ts';
import type { WorkflowSetupInput } from '@/domain/workflow-setup.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import { sha256Hex } from '@/kernel/crypto/sha256.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import { startCommand } from '@/setup/adoption.ts';
import { releasePlanHeading } from '@/setup/blocks.ts';
import { heldNote } from '@/setup/body.ts';
import {
	fillSetupChoiceDefaultsFromRepository,
	withDependencies,
	workflowPublishesGitHubRelease,
} from '@/setup/choices.ts';
import type { PublishingAccess } from '@/setup/publishing.ts';
import { checkPublishing } from '@/setup/publishing.ts';
import type {
	ReleaseStreamAsWrittenInRepository,
	RepositoryConfigurationDocumentAsWritten,
	WorkflowBindingAsWrittenInRepository,
} from '@/setup/repository-configuration-document.ts';
import { readRepositoryConfigurationDocumentAsWritten } from '@/setup/repository-configuration-document.ts';
import { streamCredentialRequests } from '@/setup/stream-credential-requests.ts';
import { evidence, requirablePackage, suggested } from '@/setup/suggest.ts';
import { streamSummary } from '@/setup/summary.ts';
import type { SetupWorkflow } from '@/setup/types.ts';
import { actionReleaseOffer } from '@/setup/workflows/action-release.ts';
import { integrateReleaseWorkflow, integrateWorkflow, workflowActions } from '@/setup/workflows/integrate.ts';
import { startWorkflow } from '@/setup/workflows/start.ts';

export const branchConflictBlocker =
	'Someone else committed to the setup branch, so Beepboop stopped updating it. Take over to replace their commits with this proposal.';
export type WorkflowAccess = { readonly kind: 'granted' } | { readonly kind: 'missing'; readonly appPage: string };
export interface SetupBaseline {
	publishing?: PublishingAccess;
	head: string | null;
	workflowAccess?: WorkflowAccess;
	branchConflict?: boolean;
	prior?: { url: string; content?: string; sourceSha?: string };
	presetShas?: PresetRevisions;
	saved?: SetupChoices;
}
export function previewSetup(
	snapshot: Snapshot,
	inventory: Inventory,
	input: SetupChoices | undefined,
	baseline: SetupBaseline,
	resolved: Configuration,
): Effect.Effect<SetupPlan, DomainError> {
	return Effect.gen(function*() {
		const plan = yield* draftSetup(snapshot, inventory, input, baseline, resolved);
		const planId = yield* fromPromise(() =>
			sha256Hex(JSON.stringify({ ...plan, presetShas: presetRevisionTexts(baseline.presetShas ?? {}) }))
		);
		return { ...plan, planId };
	});
}
function inferredSetupFromRepository(
	snapshot: Snapshot,
	inventory: Inventory,
	baseline: SetupBaseline,
	resolved?: Configuration,
) {
	return Effect.gen(function*() {
		const written = yield* readRepositoryConfigurationDocumentAsWritten(snapshot);
		const workflows = yield* evidence(snapshot, inventory);
		const graph = inferReleaseGraph(snapshot, inventory);
		// Empty selections are allowed in suggestions, but cannot be applied.
		const candidates = binaryCandidates(snapshot, inventory);
		const suggestion = suggested(snapshot, workflows, inventory, graph, resolved, baseline.saved, candidates);
		const normalized = safeDecode(setupChoicesSchema, suggestion);
		const requested = normalized.success ? normalized.data : suggestion;
		const inferredChoices = fillSetupChoiceDefaultsFromRepository(
			snapshot,
			inventory,
			{ ...requested, streams: withDependencies(inventory, requested) },
			written,
		);
		return { written, workflows, graph, candidates, requested, inferredChoices };
	});
}
export function inferredConfiguration(
	snapshot: Snapshot,
	inventory: Inventory,
): Effect.Effect<string | undefined, DomainError> {
	return Effect.gen(function*() {
		const beginning = new Set(
			Object.entries(snapshot.files).flatMap(([path, source]) => {
				const file = /^\.github\/workflows\/([^/]+\.ya?ml)$/.exec(path)?.[1];
				return file && workflowActions(source).has('begin') ? [file] : [];
			}),
		);
		if (snapshot.files[configurationPath] !== undefined || !beginning.size) return undefined;
		const baseline: SetupBaseline = { head: null };
		const { written, workflows, requested } = yield* inferredSetupFromRepository(snapshot, inventory, baseline);
		const unbuilt: SetupChoices = {
			...requested,
			streams: requested.streams.map(stream => {
				if (!stream.release?.binaries) return stream;
				const { binaries: _binaries, ...release } = stream.release;
				return { ...stream, release };
			}),
		};
		const adopted = fillSetupChoiceDefaultsFromRepository(
			snapshot,
			inventory,
			{ ...unbuilt, streams: withDependencies(inventory, unbuilt) },
			written,
		);
		const { plan } = yield* drafted(snapshot, inventory, adopted, written, workflows, baseline);
		if (plan.blockers.length || plan.edits.some(edit => edit.path !== configurationPath)) return undefined;
		return plan.edits.find(edit => edit.path === configurationPath)?.after;
	});
}
function draftSetup(
	snapshot: Snapshot,
	inventory: Inventory,
	input: SetupChoices | undefined,
	baseline: SetupBaseline,
	resolved?: Configuration,
): Effect.Effect<Omit<SetupPlan, 'planId'>, DomainError> {
	return Effect.gen(function*() {
		const { written, workflows, graph, candidates, requested, inferredChoices } = yield* inferredSetupFromRepository(
			snapshot,
			inventory,
			baseline,
			resolved,
		);
		const chosen = input === undefined ? undefined : yield* decodeRequest(setupChoicesSchema, input);
		const choices = chosen
			? fillSetupChoiceDefaultsFromRepository(snapshot, inventory, chosen, written)
			: inferredChoices;
		const inferred = input === undefined || structurallyEqual(choices, inferredChoices);
		const { plan: drafts, proposedConfiguration } = yield* drafted(
			snapshot,
			inventory,
			choices,
			written,
			workflows,
			baseline,
			resolved,
		);
		const unlisted = (streams: SetupChoices['streams'], from: SetupChoices) =>
			streams.flatMap(stream => {
				const before = from.streams.find(entry => entry.name === stream.name)?.packages ?? stream.packages;
				return stream.packages.filter(id => !before.includes(id)).map(id => ({ stream: stream.name, id }));
			});
		const added = chosen
			? unlisted(withDependencies(inventory, choices), choices).map(({ stream, id }) =>
				`${stream}: a selected package depends on ${
					packageMarkdown(id)
				}, and its registry does not have this version. Publish it first.`
			)
			: unlisted(choices.streams, requested).map(({ stream, id }) =>
				`${stream}: adds ${
					packageMarkdown(id)
				}, which a selected package depends on and its registry does not have at this version.`
			);
		const narrowed: string[] = [], failing: string[] = [], unversioned: string[] = [], unstamped: string[] = [];
		for (const stream of choices.streams) {
			const release = stream.release?.binaries;
			for (const build of release?.builds ?? []) {
				const candidate = candidateOf(candidates, build);
				if (!candidate || !release) continue;
				const version = candidate.unsettableVersion;
				if (version?.kind === 'const') {
					unstamped.push(
						`${stream.name}: \`${version.file}\` declares \`main.version\` as a constant. \`-X main.version\` leaves the version of ${build.name} unstamped. Declare it as a \`string\` variable to stamp it.`,
					);
				} else if (version) {
					unversioned.push(
						`${stream.name}: \`-X main.version\` cannot set the version of ${build.name}: \`${version.file}\` declares \`main.version\` as \`${version.type}\`. Declare it as a \`string\` variable or untick ${build.name}.`,
					);
				}
				const ticked = unbuildable(candidate, release.targets);
				const note = leftOut(candidate);
				if (ticked.length) {
					failing.push(
						`${stream.name}: ${build.name} is expected to fail on ${ticked.join(', ')}: ${
							candidate.reason ?? 'its dependencies do not support these targets'
						}.`,
					);
				} else if (note) narrowed.push(note);
			}
		}
		const unanswered = choices.streams.flatMap(stream => [
			...(stream.release && !stream.publishWhen
				? [
					`${stream.name}: tick \`publishWhen\`. Until you do, it is \`${defaultPublishWhen}\`: ${
						publishWhenSentences[defaultPublishWhen]
					}`,
				]
				: []),
			...(choosesVersionLanding(stream) && !stream.versionLands
				? [
					`${stream.name}: tick \`versionLands\`. Until you do, it is \`${defaultVersionLanding}\`: ${
						versionLandsSentences[defaultVersionLanding]
					}`,
				]
				: []),
		]);
		const ineligible = choices.streams.flatMap(stream =>
			!startable(stream) && stream.startFrom?.length
				? [
					`${stream.name}: only a release stream with \`versionScope: one-for-stream\` and a release workflow can use \`startFrom\`.`,
				]
				: []
		);
		const publishingChecks = baseline.publishing
			? yield* checkPublishing(snapshot, inventory, choices, baseline.publishing)
			: [];
		const plan = {
			...drafts,
			...(actionReleaseOffer(snapshot) ? { actionReleaseOffer: actionReleaseOffer(snapshot) } : {}),
			...(publishingChecks.length ? { publishingChecks } : {}),
			blockers: [...ineligible, ...unversioned, ...drafts.blockers],
			notes: [
				...unanswered,
				...added,
				...failing,
				...unstamped,
				...narrowed,
				...companionProposals(choices, snapshot, inventory),
				...drafts.notes,
				...publishingChecks.filter(check => check.status !== 'passed').map(check =>
					`${check.subject}: ${check.message}`
				),
			],
			...(candidates.length ? { binaryCandidates: candidates } : {}),
		};
		return inferred
			? {
				...plan,
				releasePlanMarkdownLines: releasePlanMarkdown(
					graph,
					snapshot,
					inventory,
					plan,
					proposedConfiguration,
					resolved,
				),
			}
			: plan;
	});
}
function releasePlanMarkdown(
	graph: ReleaseGraph,
	snapshot: Snapshot,
	inventory: Inventory,
	plan: Omit<SetupPlan, 'planId'>,
	adopted: Configuration | undefined,
	resolved?: Configuration,
): string[] {
	const lines = [releasePlanHeading, ''];
	for (const stream of plan.choices.streams) {
		lines.push(`### Stream \`${stream.name}\``, '', ...streamSummary(stream, plan).map(line => `- ${line}`));
		const graphStream = graph.streams.find(entry => entry.id === stream.name);
		if (stream.release) {
			const inherited = resolved?.streams[stream.name];
			const publishWhen = stream.publishWhen ?? inherited?.release.publishWhen ?? defaultPublishWhen;
			const versionLands = stream.versionLands ?? inherited?.prepare.versionLands ?? defaultVersionLanding;
			const landing = versionLands === 'via-direct-commit'
				? 'Beepboop pushes a signed commit with the new version to the default branch.'
				: 'Beepboop opens the version PR.';
			const after = versionLands === 'via-direct-commit' ? 'Then' : 'After you merge it,';
			const until = stream.publishWhen ? '' : ' until you tick another';
			const policyName = `\`publishWhen: ${publishWhen}\``;
			const configured = adopted?.streams[stream.name];
			const publishesOnStart = configured !== undefined
				&& newVersionStartRefusal(configured, inventory) === undefined;
			lines.push(
				...(publishesOnStart
					? [
						`- Start a release with \`beepboop release\` in a checkout or from the dashboard. ${landing} ${
							versionLands === 'via-direct-commit' ? 'The release then publishes' : 'Merging it publishes the release'
						} once the commit is verified and its checks pass, and nothing asks again.`,
						`- A version raised on the default branch without a start follows ${policyName}${until}: ${
							publishWhenSentences[publishWhen]
						}`,
					]
					: [
						`- Start a release with \`beepboop release\` in a checkout or from the dashboard. ${landing} ${after} ${policyName} applies${until}: ${
							publishWhenSentences[publishWhen]
						}`,
					]),
			);
		} else if (graphStream) lines.push(`- ${startCommand(graphStream, snapshot)}`);
		lines.push('');
	}
	const plannedPackageNames = new Set(
		plan.choices.streams.flatMap(stream => stream.packages).flatMap(id => {
			const index = plan.packageIds.indexOf(id);
			const pkg = index < 0 ? undefined : plan.inventory.packages[index];
			return pkg ? [pkg.name] : [];
		}),
	);
	const omissions = graph.omissions.filter(omission => !plannedPackageNames.has(omission.subject));
	if (omissions.length) {
		lines.push(
			'### Left out',
			'',
			...omissions.map(omission => `- ${code(omission.subject)}: ${omission.reason}.`),
			'',
		);
	}
	if (graph.notes.length) lines.push('### Notes', '', ...graph.notes.map(note => `- ${note}`), '');
	if (graph.unresolved.length) lines.push('### Decisions needed', '', ...graph.unresolved.map(item => `- ${item}`), '');
	return lines;
}
function drafted(
	snapshot: Snapshot,
	inventory: Inventory,
	choices: SetupChoices,
	written: RepositoryConfigurationDocumentAsWritten,
	workflows: WorkflowEvidence[],
	baseline: SetupBaseline,
	resolved?: Configuration,
): Effect.Effect<{ plan: Omit<SetupPlan, 'planId'>; proposedConfiguration: Configuration | undefined }, DomainError> {
	return Effect.gen(function*() {
		const configuration = structuredClone(written);
		const streams = { ...configuration.streams };
		const edits: SetupPlan['edits'] = [], blockers: string[] = [], notes: string[] = [];
		const ticked = new Set(choices.streams.flatMap(stream => stream.packages));
		for (const entry of inventory.diagnostics) {
			if (entry.code !== 'package-metadata') notes.push(`Discovery: ${entry.message}`);
			else if (entry.subject?.kind === 'package' && ticked.has(entry.subject.key)) {
				const id = entry.subject.key;
				const managed = choices.streams.some(stream => stream.release && stream.packages.includes(id));
				const observed = choices.streams.some(stream =>
					stream.observe?.some(workflow => workflow.publications.includes(id))
				);
				notes.push(
					`${entry.message}. ${
						managed
							? heldNote
							: observed
							? 'Advisory: the existing release workflow controls publication; Beepboop only observes it.'
							: 'Advisory: address this metadata before publishing.'
					}`,
				);
			}
		}
		if (baseline.branchConflict) blockers.push(branchConflictBlocker);
		const names = new Set<string>(), selectedFiles = new Set<string>();
		const managers = new Set<string>(
			configuration.managers ?? (Object.keys(written).length ? resolved?.managers ?? [] : []),
		);
		for (const selection of choices.streams) {
			const offer = actionReleaseOffer(snapshot);
			if (selection.actionRelease && !offer) {
				blockers.push(`${selection.name}: GitHub Action metadata is required to adopt action release refs.`);
			}
			if (selection.actionRelease?.kind === 'source' && offer?.missing.length) {
				blockers.push(
					`${selection.name}: action entry points are absent from source (${
						offer.missing.join(', ')
					}). Select generated distribution publication and review all required files.`,
				);
			}
			if (selection.actionRelease?.kind === 'distribution' && !selection.release?.commands.trim()) {
				blockers.push(
					`${selection.name}: enter the build commands that produce the selected action distribution files.`,
				);
			}
			if (names.has(selection.name)) return yield* precondition('Duplicate selected stream');
			names.add(selection.name);
			const selected = inventory.packages.filter(pkg =>
				selection.packages.includes(packageId(pkg)) && publishable(pkg)
			);
			const observedPublications = selection.observe?.flatMap(entry => entry.publications) ?? [];
			const published = selected.filter(pkg => !observedPublications.some(reference => matchesPackage(reference, pkg)));
			if (selection.release?.binaries) managers.add('github-release');
			if (
				!selection.packages.length && !selection.observe?.length && !selection.release?.binaries
				&& !selection.actionRelease
			) {
				blockers.push(`${selection.name}: select the packages in this release stream.`);
			}
			if (selection.packages.some(id => !selected.some(pkg => packageId(pkg) === id))) {
				blockers.push(`${selection.name}: selected package is no longer publishable or discovered.`);
			}
			if (new Set(selected.map(packageId)).size !== selected.length) {
				blockers.push(`${selection.name}: duplicate package identities need distinct package configuration.`);
			}
			for (const pkg of selected) managers.add(pkg.manager);
			const current: ReleaseStreamAsWrittenInRepository = streams[selection.name] ?? {};
			const key = (value: string) => selectorKey(value, inventory.packages);
			const configuredRequired = current.mustPublish?.map(key);
			const optional = configuredRequired && current.packages
				? current.packages.map(key).filter(id => !configuredRequired.includes(id))
				: [];
			const required = selection.observe?.length
				? selection.mustPublish.filter(id => selected.some(pkg => packageId(pkg) === id))
				: selected.filter(requirablePackage).map(packageId).filter(id => !optional.includes(key(id)));
			const updated: ReleaseStreamAsWrittenInRepository = {
				...current,
				packages: selection.packages,
				versionScope: selection.versionScope,
				mustPublish: required,
				...(selection.versionSource ? { versionSource: selection.versionSource } : {}),
				...(selection.versionFiles ? { versionFiles: selection.versionFiles } : {}),
				...(selection.publicationNeeds ? { publicationNeeds: selection.publicationNeeds } : {}),
				...(selection.companionModules?.length ? { companionModules: selection.companionModules } : {}),
			};
			if (!selection.companionModules?.length) delete updated.companionModules;
			if (!selection.versionSource) delete updated.versionSource;
			if (!selection.publicationNeeds) delete updated.publicationNeeds;
			const credentialRequests = streamCredentialRequests(selection, snapshot.files);
			for (const { file, job } of credentialRequests.unresolvedJobs) {
				blockers.push(
					`${file}: list the credential aliases of job ${job} as literal JSON. Beepboop grants the aliases that setup reads from the workflow.`,
				);
			}
			const granted = credentialRequests.requests;
			const credentials = [
				...new Set([
					...(current.credentials ?? []),
					...granted.map(entry => entry.alias),
				]),
			];
			if (credentials.length) updated.credentials = credentials;
			for (const entry of new Map(granted.map(entry => [JSON.stringify(entry), entry])).values()) {
				const environment = entry.environment;
				if (environment?.includes('${{')) {
					blockers.push(
						`${entry.file}: give the job that requests ${entry.alias} a fixed environment name. Beepboop grants a credential to one named environment.`,
					);
					continue;
				}
				notes.push(
					`${entry.file}: when the repository owner merges this PR, Beepboop grants it the stored ${entry.alias} secret for the ${entry.operation} operation${
						environment === undefined ? '' : ` in the ${environment} environment`
					}.`,
				);
			}
			const workflows = current.workflows ?? {};
			const clearBackfill = (name: string) =>
				workflows[name]?.backfill === true || resolved?.streams[selection.name]?.workflows[name]?.backfill
					? { backfill: false }
					: {};
			const bindings = Object.fromEntries(
				Object.entries(workflows).filter(([, value]) => value.mode !== observeMode),
			);
			for (const entry of selection.observe ?? []) {
				const observed: WorkflowBindingAsWrittenInRepository = {
					...workflows[entry.name],
					...clearBackfill(entry.name),
					file: entry.file,
					mode: observeMode,
					...(entry.ref ? { ref: entry.ref } : {}),
					publications: entry.publications,
					...(entry.needs?.length ? { needs: entry.needs } : {}),
				};
				if (!entry.ref) delete observed.ref;
				if (!entry.needs?.length) delete observed.needs;
				bindings[entry.name] = observed;
			}
			for (const entry of selection.operations ?? []) {
				const previous = workflows[entry.name];
				const { name: _name, backfill, needs: _needs, needsJobs: _jobs, publications: _publications, ...generator } =
					entry;
				const operation: WorkflowBindingAsWrittenInRepository = {
					...previous,
					file: entry.file,
					...(backfill ? { mode: dispatchMode, backfill } : clearBackfill(entry.name)),
					ref: previous?.ref ?? snapshot.repository.defaultBranch,
					publications: entry.publications,
					needs: entry.needs,
					...(entry.needsJobs ? { needsJobs: entry.needsJobs } : {}),
					setup: workflowInput(generator),
				};
				if (!entry.needsJobs) delete operation.needsJobs;
				bindings[entry.name] = operation;
			}
			if (Object.keys(bindings).length) updated.workflows = bindings;
			else delete updated.workflows;
			if (selection.observe?.length) managers.add('workflow');
			streams[selection.name] = updated;
			const delegated = new Set(
				selection.operations?.filter(entry => !entry.backfill).flatMap(entry => entry.publications) ?? [],
			);
			const releasedPackages = published.filter(pkg => !delegated.has(packageId(pkg)));
			const shared = selection.prepare && selection.release && selection.prepare.file === selection.release.file;
			for (const operation of reservedOperations) {
				const workflow = selection[operation];
				const selectedReleaseWorkflow = operation === releaseOperation ? selection.release : undefined;
				const reported = required.filter(id => releasedPackages.some(pkg => packageId(pkg) === id));
				if (!workflow) {
					if (selection.observe?.length) continue;
					if (
						operation === prepareOperation && !resolved?.streams[selection.name]?.prepare.workflow
						&& !current.prepare?.workflow?.file
					) {
						const versionFileCount = (selection.versionFiles ?? current.versionFiles
							?? resolved?.streams[selection.name]?.versionFiles ?? []).length;
						const fileless = !versionsInFiles({ ...inventory, packages: selected }) && !versionFileCount;
						const releaseWorkflow = selection.release;
						const tagged = fileless && selection.versionSource?.kind === 'tags' && releaseWorkflow !== undefined
							&& (releaseWorkflow.binaries !== undefined || releaseWorkflow.tagPrefix !== undefined
								|| selection.actionRelease !== undefined
								|| current.release?.workflow?.refs?.phase === 'version');
						if (!tagged && selected.length && snapshot.paths.some(isLockfile)) {
							blockers.push(`${selection.name}: select a preparation workflow to regenerate lockfiles.`);
						}
						const strategy = current.prepare?.strategy ?? resolved?.streams[selection.name]?.prepare.strategy;
						if (strategy === 'workflow') {
							blockers.push(`${selection.name}: select a preparation workflow for the configured workflow strategy.`);
						}
						if (!tagged && selected.length && fileless) {
							blockers.push(
								`${selection.name}: select a preparation workflow; managed preparation needs a version stored in a file.`,
							);
						}
						continue;
					}
					blockers.push(
						`${selection.name}: select a ${operation === prepareOperation ? 'preparation' : 'publication'} workflow.`,
					);
					continue;
				}
				if (selectedFiles.has(workflow.file) && !(shared && operation === releaseOperation)) {
					blockers.push(`${workflow.file}: one workflow cannot be assigned to multiple release roles or streams.`);
				}
				selectedFiles.add(workflow.file);
				managers.add('workflow');
				const previousBinding = current[operation]?.workflow;
				const publishesGitHubRelease = operation === releaseOperation
					&& workflowPublishesGitHubRelease(snapshot, selection, workflow, previousBinding?.publications);
				if (publishesGitHubRelease) managers.add('github-release');
				const inherited = resolved?.streams[selection.name]?.[operation].workflow;
				const binding: WorkflowBindingAsWrittenInRepository = {
					...previousBinding,
					setup: workflowInput(workflow),
					file: workflow.file,
					ref: previousBinding?.ref ?? inherited?.ref ?? snapshot.repository.defaultBranch,
					...(operation === releaseOperation
						? {
							publications: selectedReleaseWorkflow?.binaries || publishesGitHubRelease
								? [...reported, `github-release:${snapshot.repository.name}`]
								: reported,
						}
						: {}),
					...((selectedReleaseWorkflow?.binaries || selectedReleaseWorkflow?.tagPrefix) && !previousBinding?.refs
						? {
							refs: {
								phase: 'version',
								prefix: selectedReleaseWorkflow.tagPrefix ?? selection.versionSource?.prefix ?? 'v',
							},
						}
						: {}),
				};
				const inputs = { ...inherited?.inputs, ...previousBinding?.inputs };
				if (operation === releaseOperation && selection.actionRelease) {
					binding.refs = {
						phase: 'version',
						prefix: selectedReleaseWorkflow?.tagPrefix ?? 'v',
						signed: true,
						immutable: true,
						...(selection.actionRelease.kind === 'distribution'
							? { distribution: { files: selection.actionRelease.files, ancestry: 'ours' } }
							: {}),
					};
				}
				const packageTags = selected.filter(pkg => canVerifyPublication(pkg.manager)).map(packageId);
				if (
					operation === releaseOperation && binding.refs?.prefix === 'v' && current.packageTags === undefined
					&& packageTags.length
				) updated.packageTags = packageTags;
				if (shared) inputs[operationInput] = operation;
				else delete inputs[operationInput];
				if (Object.keys(inputs).length) binding.inputs = inputs;
				else delete binding.inputs;
				if (binding.mode === observeMode || inherited?.mode === observeMode) binding.mode = dispatchMode;
				if (typeof binding.ref === 'string' && binding.ref.includes('*')) {
					blockers.push(`${selection.name}: ${operation} needs an exact dispatch ref in the existing configuration.`);
				}
				if (operation === prepareOperation) {
					updated.prepare = { ...current.prepare, strategy: 'managed', workflow: binding };
				} else {
					updated.release = {
						...current.release,
						...(selection.publishWhen ? { publishWhen: selection.publishWhen } : {}),
						workflow: binding,
					};
				}
				if (shared) continue;
				const generated = yield* Effect.fromResult(integrateWorkflow(
					snapshot,
					selection.name,
					operation,
					workflow,
					operation === releaseOperation ? releasedPackages : selected,
					choices.actionsRevision,
					required,
					publishesGitHubRelease,
					operation === releaseOperation && selection.actionRelease
						? selection.actionRelease.kind === 'distribution' ? selection.actionRelease.files : []
						: undefined,
				));
				blockers.push(...generated.blockers);
				notes.push(...generated.notes);
				const path = workflowPath(workflow.file), before = snapshot.files[path] ?? '';
				if (generated.content !== before) edits.push({ path, before, after: generated.content });
			}
			if (selection.versionLands) {
				updated.prepare = { ...updated.prepare, versionLands: selection.versionLands };
			}
			if (selection.actionRelease && selection.release) {
				const file = actionAliasesWorkflowFile(selection.name);
				const previousAlias = workflows.aliases, aliasRefs = previousAlias?.refs;
				const ownedAlias = previousAlias?.file === file && aliasRefs?.phase === 'aliases'
					&& previousAlias.needs?.length === 1 && previousAlias.needs[0] === releaseOperation
					&& aliasRefs.aliases?.length === 2 && aliasRefs.aliases.includes('major')
					&& aliasRefs.aliases.includes('minor');
				if (
					selectedFiles.has(file) || Object.keys(previousAlias ?? {}).length > 0 && !ownedAlias
					|| snapshot.paths.includes(workflowPath(file)) && !ownedAlias
				) {
					blockers.push(
						`${file}: the aliases operation or workflow is already in use; resolve the collision before adopting action releases.`,
					);
				} else {
					selectedFiles.add(file);
					const alias: SetupWorkflow = {
						file,
						existingTriggers: 'replace-with-dispatch',
						commands: '',
						publicationSteps: {},
						tagPrefix: selection.release.tagPrefix ?? 'v',
					};
					bindings.aliases = {
						file,
						ref: snapshot.repository.defaultBranch,
						needs: [releaseOperation],
						publications: [],
						refs: { phase: 'aliases', prefix: alias.tagPrefix, aliases: ['major', 'minor'] },
					};
					updated.workflows = bindings;
					const generated = yield* Effect.fromResult(
						integrateWorkflow(snapshot, selection.name, actionAliasesOperation, alias, [], choices.actionsRevision),
					);
					blockers.push(...generated.blockers);
					notes.push(...generated.notes);
					const path = workflowPath(file), before = snapshot.files[path] ?? '';
					if (before !== generated.content) edits.push({ path, before, after: generated.content });
				}
			}
			if (selection.versionPrMerge) {
				updated.prepare = { ...updated.prepare, versionPrMerge: selection.versionPrMerge };
			}
			if (selection.startFrom) {
				updated.startFrom = selection.startFrom.flatMap(via =>
					via === 'action' ? [{ via, workflow: startWorkflowFile }] : []
				);
			}
			for (const entry of selection.operations ?? []) {
				const { name: operation, backfill, needs: _needs, needsJobs: _jobs, publications, ...workflow } = entry;
				if (selectedFiles.has(workflow.file)) {
					blockers.push(`${workflow.file}: one workflow cannot be assigned to multiple release roles or streams.`);
				}
				selectedFiles.add(workflow.file);
				const generated = yield* Effect.fromResult(integrateWorkflow(
					snapshot,
					selection.name,
					operation,
					workflow,
					(backfill ? selected : published).filter(pkg => publications.includes(packageId(pkg))),
					choices.actionsRevision,
					required.filter(id => publications.includes(id)),
				));
				blockers.push(...generated.blockers);
				notes.push(...generated.notes);
				const path = workflowPath(workflow.file), before = snapshot.files[path] ?? '';
				if (generated.content !== before) edits.push({ path, before, after: generated.content });
			}
			if (shared && selection.prepare && selection.release) {
				const generated = yield* Effect.fromResult(integrateReleaseWorkflow(
					snapshot,
					selection.name,
					selection.prepare,
					selection.release,
					selected,
					choices.actionsRevision,
					required,
					published,
					workflowPublishesGitHubRelease(
						snapshot,
						selection,
						selection.release,
						current.release?.workflow?.publications,
					),
					selection.actionRelease
						? selection.actionRelease.kind === 'distribution' ? selection.actionRelease.files : []
						: undefined,
				));
				blockers.push(...generated.blockers);
				notes.push(...generated.notes);
				const path = workflowPath(selection.release.file), before = snapshot.files[path] ?? '';
				if (generated.content !== before) edits.push({ path, before, after: generated.content });
			}
		}
		const [firstDispatched, ...laterDispatched] = choices.streams.flatMap(stream =>
			stream.startFrom?.includes('action') ? [stream.name] : []
		);
		if (firstDispatched !== undefined) {
			if (selectedFiles.has(startWorkflowFile)) {
				blockers.push(`${startWorkflowFile}: one workflow cannot start releases and run a release role.`);
			}
			const path = workflowPath(startWorkflowFile), before = snapshot.files[path] ?? '';
			const after = startWorkflow([firstDispatched, ...laterDispatched], choices.actionsRevision);
			if (after !== before) edits.push({ path, before, after });
		}
		if (!choices.streams.length) blockers.push('Select at least one release stream.');
		if (choices.actionsRevision) configuration.actionsRevision = choices.actionsRevision;
		else delete configuration.actionsRevision;
		configuration.$schema ??= configurationSchemaUrl;
		const fresh = !snapshot.files[configurationPath];
		if (fresh && Object.hasOwn(streams, defaultStreamName)) configuration.extends = [defaultPreset];
		configuration.streams = streams;
		configuration.managers = [...managers].sort();
		const validated = Result.gen(function*() {
			const mergedConfiguration = resolved ? yield* mergeConfiguration({ ...resolved }, configuration) : configuration;
			const legacy = yield* parseRepositoryConfiguration(mergedConfiguration);
			const proposedSnapshot: Snapshot = {
				...snapshot,
				files: { ...snapshot.files, ...Object.fromEntries(edits.map(edit => [edit.path, edit.after])) },
				paths: [...new Set([...snapshot.paths, ...edits.map(edit => edit.path)])],
			};
			const found = yield* Result.try({
				try: () => validateAgainst(legacy, discover(proposedSnapshot, legacy.managers), proposedSnapshot),
				catch: toDomainError,
			});
			return {
				configuration: legacy,
				found: blocking(found).map(entry => entry.message),
			};
		});
		if (Result.isSuccess(validated)) {
			blockers.push(...validated.success.found);
		} else if (validated.failure instanceof Schema.SchemaError) {
			blockers.push(...configurationDiagnostics(validated.failure).map(entry => entry.message));
		} else {
			blockers.push(validated.failure.message);
		}
		const before = snapshot.files[configurationPath] ?? '';
		const stored = yield* fromJson(before || '{}');
		const configurationToWrite = withoutDefaults(canonicalConfiguration(configuration, inventory.packages), stored);
		// Do not reformat an unchanged configuration simply to make a PR.
		const after = structurallyEqual(stored, configurationToWrite)
			? before
			: formatJson(yield* Effect.fromResult(json(configurationToWrite)));
		if (after !== before) edits.unshift({ path: configurationPath, before, after });
		const prior = baseline.prior
			? { url: baseline.prior.url, superseded: !!before && baseline.prior.content !== before }
			: undefined;
		const preparationStreams = resolved
			? Object.entries(resolved.streams).map(([name, stream]) => ({
				name,
				versionFileCount: stream.versionFiles?.length ?? 0,
				strategy: stream.prepare.strategy,
			}))
			: Object.entries(written.streams ?? {}).map(([name, stream]) => ({
				name,
				versionFileCount: stream.versionFiles?.length ?? 0,
				strategy: stream.prepare?.strategy,
			}));
		const access = baseline.workflowAccess;
		if (access?.kind === 'missing' && edits.some(edit => isWorkflowPath(edit.path))) {
			blockers.push(
				`The GitHub App installation needs Workflows: write permission before this proposal can edit workflows. Update permissions for ${access.appPage} and approve the installation update, then preview again.`,
			);
		}
		const plan = {
			repository: snapshot.repository.name,
			sourceSha: snapshot.sha,
			setupHead: baseline.head,
			choices,
			inventory,
			preparation: {
				lockfiles: snapshot.paths.filter(isLockfile),
				versionFileStreams: preparationStreams.filter(stream => stream.versionFileCount > 0).map(stream => stream.name),
				workflowStreams: preparationStreams.filter(stream => stream.strategy === 'workflow').map(stream => stream.name),
			},
			packageIds: inventory.packages.map(packageId),
			workflows,
			edits,
			blockers: [...new Set(blockers)],
			notes,
			branchConflict: baseline.branchConflict === true,
			...(prior ? { prior } : {}),
		};
		return { plan, proposedConfiguration: Result.isSuccess(validated) ? validated.success.configuration : undefined };
	});
}
/** The repository configuration keeps each generated workflow's setup input next to its binding. */
export function workflowInput(workflow: SetupWorkflow): WorkflowSetupInput {
	const { file: _file, existingTriggers, commands, publicationSteps, job, credentials, tagPrefix, binaries } = workflow;
	return {
		...(job === undefined ? {} : { job }),
		...(existingTriggers === defaultExistingTriggers ? {} : { existingTriggers }),
		...(commands ? { commands } : {}),
		...(Object.keys(publicationSteps).length ? { publicationSteps } : {}),
		...(credentials === undefined ? {} : { credentials }),
		...(tagPrefix === undefined ? {} : { tagPrefix }),
		...(binaries === undefined ? {} : { binaries }),
	};
}
