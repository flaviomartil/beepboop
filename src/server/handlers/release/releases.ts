import { Effect } from 'effect';
import { pullRequest } from '@/automation/preparation-pull-requests.ts';
import type { AutomationService } from '@/automation/service.ts';
import { routes } from '@/contract/routes.ts';
import { hookUpdateBranch, hookUpdateManager, planHookUpdates } from '@/discovery/domain/managers/precommit.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import type { Actor } from '@/domain/audit.ts';
import { releaseAutomationEvent } from '@/domain/automation-events.ts';
import { startApprover } from '@/domain/execution-approvers.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { publishablePackages } from '@/domain/package-identity.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { conflict, notFound, precondition } from '@/domain/problems/domain-error.ts';
import type { RefState } from '@/domain/refs.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import type { VersionPrMerge } from '@/domain/setup-terms.ts';
import { releaseTagPrefix, startRefusalMessage } from '@/domain/start-refusal.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { parseVersionRequest } from '@/domain/version-request.ts';
import { capabilitySentence, releasable, releaseCapability, startRefusal } from '@/release/domain/capability.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import type { Execution, ReleasePlan, ReleaseStarted, Stream } from '@/release/domain/execution/types.ts';
import { planIdentity } from '@/release/domain/identity-keys.ts';
import { createReleasePreparation } from '@/release/domain/managed.ts';
import { selectedReleasePackages } from '@/release/domain/planning/managers.ts';
import { planReleaseSet } from '@/release/domain/planning/plan.ts';
import {
	carriedReleasePlan,
	mayCarryReleaseFromEarlierRevision,
	releaseBeginning,
	releaseOpensVersionPullRequest,
	releasePlannerAtRevision,
	restartIncludesWholeReleaseStream,
	selectedPackagesForReleaseStream,
	stoppedReleaseOwningTag,
	taggedReleaseTarget,
	taggedRestartPlan,
} from '@/release/domain/planning/release-request.ts';
import { conflictMessage } from '@/release/domain/refs.ts';
import { resolvePackageVersion } from '@/release/domain/version.ts';
import type { AdminContext } from '@/server/handlers/kit.ts';
import { admin, readyRepository } from '@/server/handlers/kit.ts';
import { executionViewOf, executionViewsOf } from '@/server/handlers/release/execution-view.ts';

export interface Selected {
	repository: ReadyRepository;
	stream: Stream;
}

export interface PlannedRelease {
	selection: Selected;
	selected: string[] | undefined;
	plan: ReleasePlan;
	planId: string;
	restart?: Execution;
}

function ready(service: AutomationService, repositoryId: number): Effect.Effect<ReadyRepository, DomainError> {
	return readyRepository(service, repositoryId, 'Repository not configured');
}

function reviewed<P extends object>({ plan, planId }: { plan: P; planId: string }): P & { planId: string } {
	return { ...plan, planId };
}

function configured(
	service: AutomationService,
	repositoryId: number,
	name: StreamName,
): Effect.Effect<Selected, DomainError> {
	return Effect.gen(function*() {
		const repository = yield* ready(service, repositoryId);
		const stream = repository.configuration.streams[name];
		if (!stream) return yield* notFound('stream', 'Unknown stream', name);
		const capability = releaseCapability(stream, repository.inventory);
		if (!releasable(capability)) return yield* precondition(capabilitySentence(name, capability));
		return { repository, stream };
	});
}

function current(
	service: AutomationService,
	{ repository, stream }: Selected,
	message: string,
): Effect.Effect<Snapshot, DomainError> {
	return Effect.gen(function*() {
		const snapshot = yield* repositorySnapshot(
			service.gateway,
			repository.name,
			repository.id,
			undefined,
			(stream.versionFiles ?? []).map(rule => rule.path),
		);
		if (snapshot.sha !== repository.sha) return yield* conflict('stale-revision', message);
		return snapshot;
	});
}

interface ReleaseInput {
	repositoryId: number;
	stream: StreamName;
	version?: unknown;
	packages?: string[] | undefined;
	force?: boolean | undefined;
}

/** A tagged retry resumes the execution that created the tag, even if the default branch has advanced. */
function taggedRestart(
	service: AutomationService,
	selection: Selected,
	name: StreamName,
	version: string,
	tag: RefState,
	selected: string[] | undefined,
): Effect.Effect<PlannedRelease, DomainError> {
	return Effect.gen(function*() {
		const { repository, stream } = selection;
		if (!restartIncludesWholeReleaseStream(stream, repository.inventory, selected)) {
			return yield* precondition('A restart must include the original release stream');
		}
		const releaseExecutions = yield* service.coordinators.releaseExecutions(repository.id, name, version);
		const restart = stoppedReleaseOwningTag(releaseExecutions, version, tag);
		if (
			!restart || !(yield* service.coordinators.reclaimable(
				repository.id,
				name,
				version,
				tag.name,
				[tag],
				restart.id,
			)).length
		) {
			return yield* precondition(`Tag ${tag.name} is not owned by a stopped, unpublished release`);
		}
		const plan = taggedRestartPlan(restart, version, repository.inventory, selected);
		return { selection, selected, plan, planId: yield* planIdentity(plan, repository), restart };
	});
}

function carriedPlan(
	service: AutomationService,
	{ repository, stream }: Selected,
	name: StreamName,
	head: ReleasePlan,
	selected: string[] | undefined,
	planAt: (at: Snapshot) => Effect.Effect<ReleasePlan, DomainError>,
): Effect.Effect<ReleasePlan, DomainError> {
	return Effect.gen(function*() {
		const packages = publishablePackages(repository.inventory.packages, selected);
		const { snapshot } = yield* service.pushReleaseStarts.releaseSource(
			repository,
			name,
			stream,
			head.version,
			packages,
		);
		if (snapshot.sha === head.sourceSha) return head;
		return carriedReleasePlan(head, yield* planAt(snapshot));
	});
}

export function releasePlan(
	input: ReleaseInput,
	{ service }: Pick<AdminContext, 'service'>,
): Effect.Effect<PlannedRelease, DomainError> {
	return Effect.gen(function*() {
		const selection = yield* configured(service, input.repositoryId, input.stream);
		const { repository, stream } = selection;
		const snapshot = yield* current(service, selection, 'Refresh discovery before preparing this revision');
		const selected = yield* selectedPackagesForReleaseStream(stream, repository.inventory, input.packages);
		let target: unknown = input.version;
		const prefix = releaseTagPrefix(stream, repository.inventory);
		if (prefix !== undefined) {
			const tags = yield* service.gateway.tagRefs(repository.name, repository.id);
			const request = yield* parseVersionRequest(input.version);
			const tagged = yield* taggedReleaseTarget(tags, prefix, request, input.force === true);
			if (tagged.kind === 'restart-tagged-release') {
				return yield* taggedRestart(service, selection, input.stream, tagged.version, tagged.tag, selected);
			}
			target = tagged.version;
			if (typeof target === 'string' && publishablePackages(repository.inventory.packages, selected).length) {
				yield* resolvePackageVersion(yield* selectedReleasePackages(repository.inventory, selected), {
					version: target,
				});
			}
		} else if (stream.prepare.strategy === 'workflow') {
			const request = yield* parseVersionRequest(input.version);
			target = 'version' in request && !publishablePackages(repository.inventory.packages, selected).length
				? request.version
				: yield* resolvePackageVersion(yield* selectedReleasePackages(repository.inventory, selected), request);
		}
		const planAt = releasePlannerAtRevision(stream, repository.inventory, target, selected, prefix);
		const head = yield* planAt(snapshot);
		const plan = mayCarryReleaseFromEarlierRevision(stream, head)
			? yield* carriedPlan(service, selection, input.stream, head, selected, planAt)
			: head;
		const planId = yield* planIdentity(plan, repository);
		return { selection, selected, plan, planId };
	});
}

function setPlan(input: { repositoryId: number; stream: StreamName; plan: unknown }, { service }: AdminContext) {
	return Effect.gen(function*() {
		const { repository, stream } = yield* configured(service, input.repositoryId, input.stream);
		if (stream.versionScope !== 'per-package') return yield* precondition('Select an independent release stream');
		const snapshot = yield* current(service, { repository, stream }, 'Refresh discovery before planning this revision');
		const plan = yield* planReleaseSet(
			snapshot,
			repository.inventory,
			input.plan,
			stream.packages,
			stream.versionFiles,
		);
		const planId = yield* planIdentity(plan, repository);
		return { repository, plan, planId };
	});
}

export function beginRelease(
	service: AutomationService,
	{ selection, selected, plan, planId, restart }: PlannedRelease,
	name: StreamName,
	actor: Actor,
	started?: ReleaseStarted,
	versionPrMerge?: VersionPrMerge,
): Effect.Effect<Execution, DomainError> {
	return Effect.gen(function*() {
		const { repository, stream } = selection;
		const refusal = started && startRefusal(stream, plan, repository.inventory, selected);
		if (refusal) return yield* precondition(startRefusalMessage(name, refusal));
		if (versionPrMerge && !releaseOpensVersionPullRequest(stream, plan)) {
			return yield* precondition(`${plan.version} of ${name} opens no version PR to merge`);
		}
		const beginning = releaseBeginning(stream, plan, restart, started);
		if (beginning.kind === 'restart-stopped-release') {
			const queued = yield* service.enqueue(repository, {
				...beginning.restart,
				approvedBy: startApprover,
				initiatedBy: actor,
				started: beginning.started,
			});
			yield* service.store.audit(actor, 'execution.start', queued.id);
			return queued;
		}
		if (beginning.kind === 'release-without-preparation') {
			const claim = yield* service.pushReleaseStarts.tagClaims(repository, name, stream, plan.version, plan.sourceSha);
			if (claim.conflict) return yield* precondition(`${conflictMessage(claim.conflict)}. Release a new version.`);
			const releaseExecution = yield* createExecution(repository, {
				stream: name,
				operation: releaseOperation,
				trigger: { kind: 'release', version: plan.version, sourceSha: plan.sourceSha },
				sourceSha: plan.sourceSha,
				version: plan.version,
			});
			releaseExecution.initiatedBy = actor;
			if (claim.reclaims.length) releaseExecution.reclaims = claim.reclaims;
			if (started) {
				releaseExecution.approvedBy = startApprover;
				releaseExecution.started = started;
			}
			const queued = yield* service.enqueue(repository, releaseExecution);
			yield* service.store.audit(actor, started ? 'execution.start' : 'execution.release', queued.id);
			return queued;
		}
		const execution = yield* (
			beginning.kind === 'delegated-preparation'
				? createExecution(repository, {
					stream: name,
					operation: prepareOperation,
					trigger: { kind: 'plan', planId },
					sourceSha: repository.sha,
					version: plan.version,
				})
				: createReleasePreparation(repository, name, plan, started)
		);
		execution.initiatedBy = actor;
		if (started) execution.started = started;
		if (versionPrMerge) execution.versionPrMerge = versionPrMerge;
		const queued = yield* service.enqueue(repository, execution);
		yield* service.store.audit(actor, started ? 'execution.start' : 'execution.prepare', queued.id);
		return queued;
	});
}

export const releaseEndpoints = {
	releasesPlan: admin(
		routes.releasesPlan,
		(input, context) =>
			releasePlan(input, context).pipe(
				Effect.map(({ selection, selected, plan, planId }) => ({
					...reviewed({ plan, planId }),
					starts: startRefusal(selection.stream, plan, selection.repository.inventory, selected)
						=== undefined,
				})),
			),
	),
	releasesPrepare: admin(routes.releasesPrepare, (input, context) =>
		Effect.gen(function*() {
			const planned = yield* releasePlan(input, context);
			const { selection, selected, plan, planId } = planned;
			const { service, adminActor, origin } = context;
			if (input.sourceSha !== plan.sourceSha || input.planId !== planId) {
				return yield* conflict('stale-plan', 'Release plan changed; preview it again');
			}
			const refusal = startRefusal(selection.stream, plan, selection.repository.inventory, selected);
			const asked = input.force === true || input.start === true;
			if (refusal && asked) return yield* precondition(startRefusalMessage(input.stream, refusal));
			const started: ReleaseStarted | undefined = refusal || (input.start === false && !input.force)
				? undefined
				: { via: origin, actor: adminActor, ...(input.force ? { force: true } : {}) };
			return executionViewOf(
				yield* beginRelease(service, planned, input.stream, adminActor, started, input.versionPrMerge),
			);
		})),
	releasesPlanSet: admin(
		routes.releasesPlanSet,
		(input, context) => setPlan(input, context).pipe(Effect.map(set => ({ ...reviewed(set), starts: false }))),
	),
	releasesPrepareSet: admin(routes.releasesPrepareSet, (input, context) =>
		Effect.gen(function*() {
			const { repository, plan, planId } = yield* setPlan(input, context);
			if (input.sourceSha !== plan.sourceSha) {
				return yield* conflict('stale-revision', 'Preview source revision changed');
			}
			if (input.planId !== planId) return yield* conflict('stale-plan', 'Release plan changed; preview it again');
			const execution = yield* createReleasePreparation(repository, input.stream, plan);
			execution.initiatedBy = context.adminActor;
			yield* context.service.store.audit(context.adminActor, 'execution.prepare-set', execution.id);
			return executionViewOf(yield* context.service.enqueue(repository, execution));
		})),
	releasesStartSet: admin(routes.releasesStartSet, (input, { service, adminActor }) =>
		Effect.gen(function*() {
			const preparation = yield* service.store.execution(input.preparationId);
			if (!preparation) return yield* notFound('execution', 'Unknown preparation', input.preparationId);
			const executions = yield* service.coordinators.startReleaseSet(
				preparation.repositoryId,
				preparation.id,
				input.sourceSha,
			);
			yield* service.store.audit(adminActor, 'execution.start-set', preparation.id);
			return executionViewsOf(executions);
		})),
	hooksUpdate: admin(routes.hooksUpdate, (input, { service, adminActor }) =>
		Effect.gen(function*() {
			const repository = yield* ready(service, input.repositoryId);
			if (!repository.configuration.managers.includes(hookUpdateManager)) {
				return yield* precondition('Hook manager is not enabled');
			}
			const event = yield* service.releaseEvents().event(input.releaseEventId);
			if (event?.event !== releaseAutomationEvent || !event.release) {
				return yield* notFound('release-event', 'Verified upstream release event required', input.releaseEventId);
			}
			const release = event.release;
			const snapshot = yield* repositorySnapshot(service.gateway, repository.name, repository.id);
			const edits = yield* planHookUpdates(snapshot, release);
			if (input.preview !== false || !edits.length) {
				return { kind: 'preview' as const, sourceSha: snapshot.sha, upstreamRelease: release, edits };
			}
			const result = yield* pullRequest(service.gateway, {
				snapshot,
				branch: hookUpdateBranch(release),
				title: `chore: update hooks to ${release.version}`,
				body: `Upstream: ${event.source}\nCommit: ${release.commit}`,
				edits,
				coAuthored: true,
			});
			yield* service.store.audit(adminActor, 'hooks.update', result.url);
			return { kind: 'pull-request' as const, ...result };
		})),
} as const;
