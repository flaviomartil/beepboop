import { Effect, Schema } from 'effect';
import {
	followsProposal,
	previouslyGeneratedSetupEdits,
	proposedSetupDocumentFields,
	sameEdits,
	savedSetup,
	workflowAccess,
} from '@/automation/setup-proposal-maintenance.ts';
import {
	generatedFiles,
	openSetupPull,
	refreshSetupProposalPullRequest,
	setupHead,
	setupProposalPullRequest,
} from '@/automation/setup-proposal-pull-requests.ts';
import { routes } from '@/contract/routes.ts';
import type { StreamGates } from '@/contract/views.ts';
import { encodeRepository } from '@/discovery/adapters/d1/codec-v1.ts';
import { discover } from '@/discovery/domain/discover.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import { deprecatedKeyDiagnostics, resolveConfiguration } from '@/domain/configuration/presets.ts';
import { configurationDiagnostics } from '@/domain/configuration/schema.ts';
import { configuredStream } from '@/domain/configuration/stream-lookup.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { fromJson } from '@/domain/problems/classify.ts';
import { messages } from '@/domain/problems/diagnostics.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { conflict, domainError, invalid, precondition } from '@/domain/problems/domain-error.ts';
import type { ReleaseGate } from '@/domain/release-gates.ts';
import { gateLabel } from '@/domain/release-gates.ts';
import type { SetupChoices, SetupChoicesInput } from '@/domain/setup-choices-and-requests.ts';
import {
	deprecatedSetupChoiceWarnings,
	setupApplyRequestInput,
	setupPreviewRequestInput,
} from '@/domain/setup-choices-and-requests.ts';
import { setupPlan } from '@/domain/setup-plan.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { repositoryName, repositoryReference } from '@/github/repository-reference.ts';
import { encodeSync } from '@/kernel/schema/structs.ts';
import { streamReleases } from '@/release/domain/capability.ts';
import type { AdminContext, Context } from '@/server/handlers/kit.ts';
import { admin, adminWithRequestDecoder, deprecatedField, storedRepository } from '@/server/handlers/kit.ts';
import { setupBody } from '@/setup/body.ts';
import { setupBranch, setupTitle } from '@/setup/changes.ts';
import { encodeSetupDocumentForStorage } from '@/setup/document.ts';
import { branchConflictBlocker, previewSetup } from '@/setup/draft.ts';
import { withRegistryStatus } from '@/setup/suggest.ts';
import { requireRe2VersionFilePatterns } from '@/setup/version-file-patterns.ts';

function reference(input: string) {
	return repositoryReference(input).pipe(Effect.mapError(error => invalid(error.message, ['repository'])));
}

function changeGate(
	input: { repositoryId: number; stream: StreamName; gate: ReleaseGate },
	{ service, adminActor }: AdminContext,
	change: 'skip' | 'restore',
): Effect.Effect<StreamGates, DomainError> {
	return Effect.gen(function*() {
		const repository = yield* storedRepository(service, input.repositoryId, 'Repository is not enrolled');
		yield* configuredStream(repository.configuration, input.stream);
		const skips = service.store.gateSkips;
		yield* change === 'skip'
			? skips.skip(repository.id, input.stream, input.gate, adminActor)
			: skips.restore(repository.id, input.stream, input.gate);
		yield* service.store.audit(
			adminActor,
			change === 'skip' ? 'stream.gate.skip' : 'stream.gate.restore',
			`${repository.name}:${input.stream}:${gateLabel(input.gate)}`,
		);
		yield* service.coordinators.wake(repository.id);
		return yield* service.coordinators.gates(repository.id, input.stream);
	});
}

function ownerName(context: Context, input: string): Effect.Effect<string, DomainError> {
	return repositoryName(input, context.service.gateway.ownerLogin());
}

function shown(repository: RepositoryRecord) {
	return { ...encodeRepository(repository), releases: streamReleases(repository) };
}

export const repositoryEndpoints = {
	repositoriesPackageTags: admin(
		routes.repositoriesPackageTags,
		(input, { service, actor }) =>
			service.coordinators.packageTags(input.repositoryId, input.stream, input.apply, input.after, {
				kind: 'admin',
				subject: actor,
			}),
	),
	repositoriesGates: admin(
		routes.repositoriesGates,
		(input, { service }) => service.coordinators.gates(input.repositoryId, input.stream),
	),
	repositoriesGateSkip: admin(
		routes.repositoriesGateSkip,
		(input, context) =>
			input.skip === false
				? deprecatedField(routes.repositoriesGateSkip, 'skip', routes.repositoriesGateRestore.path).pipe(
					Effect.andThen(changeGate(input, context, 'restore')),
				)
				: changeGate(input, context, 'skip'),
	),
	repositoriesGateRestore: admin(
		routes.repositoriesGateRestore,
		(input, context) => changeGate(input, context, 'restore'),
	),
	repositoriesList: admin(
		routes.repositoriesList,
		(_, { service }) => service.store.repositories.all().pipe(Effect.map(rows => rows.map(shown))),
	),
	repositoriesResolve: admin(
		routes.repositoriesResolve,
		(input, { service }) => service.catalog.resolve(input.repository).pipe(Effect.map(shown)),
	),
	repositoriesDiscover: admin(routes.repositoriesDiscover, (input, context) =>
		Effect.gen(function*() {
			yield* reference(input.repository);
			const name = yield* ownerName(context, input.repository);
			return shown(yield* context.service.catalog.discover(name, input.repositoryId));
		})),
	setupPreview: adminWithRequestDecoder(
		routes.setupPreview,
		setupPreviewRequestInput,
		(input, context) =>
			Effect.gen(function*() {
				const warnings = yield* deprecatedChoiceWarnings(routes.setupPreview.path, input.choices);
				yield* requireRe2VersionFilePatterns(input.choices?.choices);
				const { plan } = yield* setupReview({ repository: input.repository, choices: input.choices?.choices }, context);
				return encodeSync(setupPlan, { ...plan, notes: [...warnings, ...plan.notes] });
			}),
	),
	setupApply: adminWithRequestDecoder(
		routes.setupApply,
		setupApplyRequestInput,
		(input, context) =>
			Effect.gen(function*() {
				const { service, adminActor } = context;
				const warnings = yield* deprecatedChoiceWarnings(routes.setupApply.path, input.choices);
				yield* requireRe2VersionFilePatterns(input.choices?.choices);
				const { plan, head, snapshot, saved, previous, branchConflict, id, branch } = yield* setupReview(
					{ repository: input.repository, choices: input.choices?.choices },
					context,
				);
				const title = setupTitle(branch, plan.edits);
				const body = setupBody(plan, { branch, defaultBranch: snapshot.repository.defaultBranch });
				if (input.sourceSha !== plan.sourceSha) {
					return yield* conflict('stale-plan', `The default branch moved to ${snapshot.sha}. Preview again.`);
				}
				if (input.setupHead !== head) {
					return yield* conflict('stale-plan', 'The setup branch changed after the preview. Preview again.');
				}
				if (input.planId !== plan.planId) {
					return yield* conflict(
						'stale-plan',
						'These choices produce a different plan than the reviewed preview. An outdated beepboop CLI drops choice fields it does not know. Upgrade beepboop, or preview again if presets or publishing checks changed.',
					);
				}
				const takeOver = input.takeOver === true && branchConflict;
				const blockers = plan.blockers.filter(blocker => !takeOver || blocker !== branchConflictBlocker);
				if (blockers.length) return yield* precondition(blockers.join('\n'));
				if (!plan.edits.length) return yield* precondition('Release setup already matches the reviewed configuration');
				const result = head && !takeOver && saved?.sourceSha === snapshot.sha && sameEdits(previous, plan.edits)
					? yield* refreshSetupProposalPullRequest(service.gateway, snapshot, branch, title, body, head)
					: yield* setupProposalPullRequest(service.gateway, {
						snapshot,
						branch,
						title,
						body,
						edits: plan.edits,
						expectedHead: head ?? undefined,
						previouslyGeneratedSetupEdits: previous,
						takeOver,
						coAuthored: true,
					});
				yield* service.setupDocuments.save(
					id,
					encodeSetupDocumentForStorage({ ...result, ...proposedSetupDocumentFields(plan, snapshot, previous) }),
				);
				yield* service.store.audit(adminActor, 'repository.setup', String(id));
				return { url: result.url, ...(warnings.length ? { warnings } : {}) };
			}),
	),
} as const;

function deprecatedChoiceWarnings(path: string, choices: SetupChoicesInput | undefined) {
	const keys = choices?.deprecatedKeys ?? [];
	const warnings = deprecatedSetupChoiceWarnings('choices', keys);
	return keys.length
		? Effect.logWarning('choices.deprecated').pipe(
			Effect.annotateLogs({ path, keys: keys.map(entry => entry.key) }),
			Effect.as(warnings),
		)
		: Effect.succeed(warnings);
}

function setupReview(input: { repository: string; choices?: SetupChoices | undefined }, context: Context) {
	const { service } = context;
	return Effect.gen(function*() {
		yield* reference(input.repository);
		const name = yield* ownerName(context, input.repository);
		const id = yield* service.gateway.identify(name);
		const snapshot = yield* repositorySnapshot(service.gateway, name, id);
		const raw = yield* fromJson(snapshot.files[configurationPath] ?? '{}');
		const resolved = yield* resolveConfiguration(raw, file => service.gateway.publicJsonFile(file)).pipe(
			Effect.mapError(error =>
				error instanceof Schema.SchemaError
					? domainError({ code: 'precondition', diagnostics: configurationDiagnostics(error) })
					: error
			),
		);
		const stored = yield* service.store.repositories.get(id);
		const inventory = withRegistryStatus(discover(snapshot), stored?.inventory);
		const saved = yield* service.setupDocument(id);
		const open = saved?.url !== undefined ? yield* openSetupPull(service.gateway, name, id) : undefined;
		const branch = setupBranch(snapshot, open?.branch);
		const head = yield* setupHead(service.gateway, name, id, branch);
		const branchFiles = head ? yield* generatedFiles(service.gateway, name, id, head) : undefined;
		const branchConflict = !!head && saved?.head !== head && !branchFiles;
		const previous = branchFiles ?? previouslyGeneratedSetupEdits(saved);
		const priorConfiguration = previous.find(edit => edit.path === configurationPath)?.before ?? '';
		const proposed = open !== undefined && (snapshot.files[configurationPath] ?? '') === priorConfiguration
			&& !followsProposal(saved, open.body);
		const choices = input.choices ?? (proposed ? saved?.choices : undefined);
		const plan = yield* previewSetup(snapshot, inventory, choices, {
			publishing: service.publishingAccess(snapshot.repository),
			...savedSetup(saved),
			head,
			workflowAccess: yield* workflowAccess(service.gateway, name, id),
			branchConflict,
			presetShas: resolved.presetShas,
			...(saved?.url !== undefined
				? { prior: { url: saved.url, content: saved.content } }
				: {}),
		}, resolved.configuration);
		const deprecations = messages(deprecatedKeyDiagnostics(resolved.deprecatedKeys));
		return {
			id,
			snapshot,
			saved,
			head,
			branchConflict,
			previous,
			plan: { ...plan, notes: [...deprecations, ...plan.notes] },
			branch,
		};
	});
}
