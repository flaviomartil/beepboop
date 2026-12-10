import { Clock, Context, Effect, Layer, Schema } from 'effect';
import type { AuthBindings, AuthenticationDependencies } from '@/auth/service.ts';
import { Authentication, authentication } from '@/auth/service.ts';
import { CoordinatorClient } from '@/automation/coordinator-client.ts';
import { preparationMerge } from '@/automation/preparation-pull-requests.ts';
import {
	currentOptions,
	previouslyGeneratedSetupEdits,
	rebuildingStatus,
	reconcileSetupProposalAfterDiscovery,
} from '@/automation/setup-proposal-maintenance.ts';
import { openSetupPull, setupMerge, setupStatus } from '@/automation/setup-proposal-pull-requests.ts';
import { Store } from '@/automation/store.ts';
import { unchangedSince } from '@/automation/unchanged-paths.ts';
import { configuredGrant } from '@/credentials/access.ts';
import { CredentialStore } from '@/credentials/adapters/d1/credentials.ts';
import { GrantStore } from '@/credentials/adapters/d1/grants.ts';
import { SecretDeliveryStore } from '@/credentials/adapters/d1/secret-deliveries.ts';
import { webCryptoCipher } from '@/credentials/adapters/webcrypto/cipher.ts';
import { sameRuntimeGrant, secretAliases } from '@/credentials/grant.ts';
import { credentialReader, credentialReaderLayer, Vault } from '@/credentials/vault.ts';
import type { VaultKeyring } from '@/credentials/vault-keyring.ts';
import { describeVaultKeyringProblem, parseVaultKeyring } from '@/credentials/vault-keyring.ts';
import { discover } from '@/discovery/domain/discover.ts';
import { RepositoryCatalog } from '@/discovery/repositories/catalog.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import { beepboopActor } from '@/domain/audit.ts';
import type { Grant } from '@/domain/credential-grants.ts';
import { GrantSelection } from '@/domain/credential-grants.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { countSchema, decode, record } from '@/domain/parsing/schema-result.ts';
import { fromJson, fromSync } from '@/domain/problems/classify.ts';
import { decodeError } from '@/domain/problems/decoding.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeRequest, precondition } from '@/domain/problems/domain-error.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import type { Access, ReadyRepository } from '@/domain/repository.ts';
import { requireReady } from '@/domain/repository.ts';
import { isSetupBranch } from '@/domain/setup-branches.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { setupChoicesSchema } from '@/domain/setup-choices-and-requests.ts';
import { versionsInFiles } from '@/domain/version-tags.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import type { GitHubAppKey } from '@/github/app.ts';
import { GitHubApp, isolateGitHubApp } from '@/github/app.ts';
import { RepositoryGateway } from '@/github/repository-gateway.ts';
import { GitHubTransport, githubTransportLayer } from '@/github/transport.ts';
import type { InboxEvent, PullRequestEdited, PullRequestMerged } from '@/github/webhooks.ts';
import {
	handledWebhookEvent,
	isInstallationWebhookEvent,
	repositoryInboxEvent,
	verifySignature,
} from '@/github/webhooks.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { platformFetch } from '@/kernel/http/fetcher.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { ReleaseEvents } from '@/notifications/adapters/d1/events.ts';
import { d1NotificationStores } from '@/notifications/adapters/d1/notification-stores.ts';
import { WatchedPackageStore } from '@/notifications/adapters/d1/watched-packages.ts';
import { fetchNotificationPoster } from '@/notifications/adapters/http/notification-poster.ts';
import type { EventDelivery } from '@/notifications/event-delivery.ts';
import { deliverEvent } from '@/notifications/event-delivery.ts';
import type { NotificationQueue } from '@/notifications/notifications.ts';
import { Notifications } from '@/notifications/notifications.ts';
import { AuditStore } from '@/persistence/d1/audit.ts';
import { ChangeLog } from '@/persistence/d1/changes.ts';
import { Database, databaseLayer, sql } from '@/persistence/d1/database.ts';
import { ScheduleStore } from '@/persistence/d1/schedules.ts';
import { SetupDocumentStore } from '@/persistence/d1/setup-documents.ts';
import { registryLayer } from '@/publication/registries/registry.ts';
import { resolvePublished } from '@/publication/registries/verify.ts';
import { setUpJsrPackages } from '@/publication/setup/jsr.ts';
import type { WinGetBindings } from '@/publication/winget/service.ts';
import { WinGetService } from '@/publication/winget/service.ts';
import { releaseRecordDecodersV1 } from '@/release/adapters/codecs/release-record-decoders-v1.ts';
import { delegatedPreparation, deriveExecution } from '@/release/domain/execution/execution.ts';
import type { AutomationEvent, Execution } from '@/release/domain/execution/types.ts';
import { planRelease } from '@/release/domain/planning/managers.ts';
import { PushReleaseStarts } from '@/release/services/push-release-starts.ts';
import type { AutomationCoordinator } from '@/server/durable/automation-coordinator.ts';
import { sweep } from '@/server/scheduled/sweep.ts';
import { releaseAfterMerge } from '@/setup/body.ts';
import type { SetupDocument } from '@/setup/document.ts';
import { setupDocumentSchema } from '@/setup/document.ts';
import { inferredConfiguration } from '@/setup/draft.ts';
import { bodyChoices } from '@/setup/options.ts';
import type { PublishingAccess } from '@/setup/publishing.ts';
import { streamCredentialRequests } from '@/setup/stream-credential-requests.ts';
import {
	deprecatedBeginOperationChanges,
	streamsConfiguringAnOperationNamedPromote,
	workflowsBeginningPromoteWithoutWorkflowAccessDiagnostics,
} from '@/setup/workflows/begin-operation-promote-to-release-migration.ts';

const webhookRepositoryIds = Schema.optional(Schema.NullOr(mutableArray(mutableStruct({ id: countSchema }))));
const webhookInstallationEvent = mutableStruct({
	action: Schema.String,
	installation: mutableStruct({ account: mutableStruct({ id: countSchema }) }),
	repository_selection: Schema.optional(Schema.Literals(['all', 'selected'])),
	repositories: webhookRepositoryIds,
	repositories_added: webhookRepositoryIds,
	repositories_removed: webhookRepositoryIds,
});
const webhookRepository = mutableStruct({
	id: countSchema,
	full_name: Schema.String,
	owner: mutableStruct({ id: countSchema }),
});

function inboxEventConcernsAutomation(event: InboxEvent): boolean {
	if (event.kind === 'pull_request') return isSetupBranch(event.edit.pull_request.head.ref);
	if (event.kind === 'pull_request_merged') return isSetupBranch(event.merge.pull_request.head.ref);
	return true;
}

export interface GitHubWebhookDelivery {
	readonly body: Uint8Array;
	readonly signature: string | null;
	readonly event: string | null;
	readonly delivery: string | null;
}
export type WebhookOutcome = 'invalid-signature' | 'missing-delivery' | 'ignored' | 'accepted';

export interface AutomationBindings extends AuthBindings, GitHubAppKey, WinGetBindings {
	AUTOMATION: DurableObjectNamespace<AutomationCoordinator>;
	OWNER_ID: string;
	GITHUB_WEBHOOK_SECRET: string;
	VAULT_KEYS: string;
	VAULT_ACTIVE_KEY: string;
	NOTIFICATION_QUEUE: NotificationQueue;
}
export interface ParsedAutomationBindings extends AutomationBindings {
	readonly vaultKeyring: VaultKeyring;
	readonly ownerId: number;
}
export const ownerIdBinding = Schema.FiniteFromString.check(Schema.isInt()).check(Schema.isGreaterThan(0));

export class AutomationService {
	constructor(
		readonly env: ParsedAutomationBindings,
		readonly dependencies: AutomationDependencies,
		readonly defer?: (work: Promise<void>) => void,
	) {}
	get authentication() {
		return this.dependencies.authentication;
	}
	get store() {
		return this.dependencies.store;
	}
	get gateway() {
		return this.dependencies.gateway;
	}
	get credentials() {
		return this.dependencies.credentials;
	}
	get grants() {
		return this.dependencies.grants;
	}
	get secretDeliveries() {
		return this.dependencies.secretDeliveries;
	}
	get schedules() {
		return this.dependencies.schedules;
	}
	get setupDocuments() {
		return this.dependencies.setupDocuments;
	}
	get changes() {
		return this.dependencies.changes;
	}
	get coordinators() {
		return this.dependencies.coordinators;
	}

	suspended(repositoryId: number): Effect.Effect<boolean, DomainError> {
		return this.store.repositories.enrollment(repositoryId).pipe(
			Effect.map(enrollment => enrollment?.access.kind !== 'active'),
		);
	}
	inventoryAt(execution: Pick<Execution, 'repository' | 'repositoryId' | 'sourceSha' | 'configuration'>) {
		return repositorySnapshot(this.gateway, execution.repository, execution.repositoryId, execution.sourceSha).pipe(
			Effect.flatMap(snapshot => fromSync(() => discover(snapshot, execution.configuration.managers))),
		);
	}

	enqueue(repository: ReadyRepository, execution: Execution): Effect.Effect<Execution, DomainError> {
		return Effect.gen({ self: this }, function*() {
			if (execution.repositoryId !== repository.id) {
				return yield* precondition('Execution belongs to another repository');
			}
			if (execution.preparation?._tag === 'Managed') return yield* this.coordinators.enqueue(repository.id, execution);
			const existing = yield* this.coordinators.execution(repository.id, execution.id);
			if (existing) return yield* this.coordinators.enqueue(repository.id, execution);
			const prepared = yield* this.delegatedPreparation(repository, execution);
			for (const operation of prepared.workflow?.needs ?? []) {
				const dependency = yield* (
					deriveExecution(prepared, repository, {
						stream: prepared.stream,
						operation,
						trigger: prepared.trigger,
						sourceSha: prepared.sourceSha,
						version: prepared.version,
						upstreamRelease: prepared.upstreamRelease,
					})
				);
				yield* this.enqueue(repository, dependency);
			}
			if (prepared.workflow?.ref?.includes('*')) {
				return yield* precondition(
					'Dispatch requires an exact workflow ref; wildcard bindings support observation only',
				);
			}
			return yield* this.coordinators.enqueue(repository.id, prepared);
		}).pipe(
			Effect.withSpan('execution.enqueue', { attributes: { repositoryId: repository.id, executionId: execution.id } }),
			Effect.annotateLogs({ repositoryId: repository.id, executionId: execution.id }),
		);
	}
	private delegatedPreparation(
		repository: ReadyRepository,
		execution: Execution,
	): Effect.Effect<Execution, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const stream = execution.configuration.streams[execution.stream];
			if (
				execution.operation !== prepareOperation
				|| execution.preparation
				|| !execution.version
				|| stream?.prepare.strategy === 'workflow'
			) return execution;
			const snapshot = yield* repositorySnapshot(
				this.gateway,
				repository.name,
				repository.id,
				execution.sourceSha,
				(stream?.versionFiles ?? []).map(rule => rule.path),
			);
			if (!versionsInFiles(repository.inventory)) return execution;
			const plan = yield* planRelease(
				snapshot,
				repository.inventory,
				execution.version,
				stream?.packages,
				undefined,
				stream?.versionFiles,
			);
			return delegatedPreparation(execution, plan);
		});
	}
	winget() {
		return new WinGetService(this.store.db, this.gateway, this.env);
	}
	notifications() {
		return new Notifications({
			...d1NotificationStores(this.store.db),
			credentials: credentialReader(this.vault()),
			credentialStored: alias =>
				this.credentials.activeVersion(alias).pipe(Effect.map(version => version !== undefined)),
			poster: fetchNotificationPoster(this.dependencies.transport),
			queue: this.env.NOTIFICATION_QUEUE,
		});
	}
	watchedPackages() {
		return new WatchedPackageStore(sql(this.store.db));
	}
	vault() {
		return this.dependencies.vault;
	}

	publishingAccess(repository: { name: string; id: number }): PublishingAccess {
		return {
			request: this.dependencies.transport,
			newActionsSettingsReader: this.gateway.actionsSettingsReaderFactory(repository.name, repository.id),
			cargoToken: (file, secrets) => Effect.gen({ self: this }, function*() {
				const grants = yield* this.grants.list({ repositoryId: repository.id });
				const aliases = [...new Set([
					...secretAliases(grants, file, secrets),
					'crates-io',
				])];
				for (const alias of aliases) {
					if (yield* this.credentials.activeVersion(alias)) {
						return (yield* this.vault().reveal(alias, { kind: 'setup-publishing' })).value;
					}
				}
				return undefined;
			}),
		};
	}

	get catalog(): RepositoryCatalog {
		return new RepositoryCatalog({
			store: this.store.repositories,
			installation: name => this.gateway.installation(name),
			identify: name => this.gateway.identify(name),
			snapshot: (name, id) => repositorySnapshot(this.gateway, name, id),
			preset: file => this.gateway.publicJsonFile(file),
			inferConfiguration: inferredConfiguration,
			setupPullOpen: (name, id) => openSetupPull(this.gateway, name, id).pipe(Effect.map(Boolean)),
			deprecatedBeginOperationDiagnostics: (snapshot, configuration) =>
				Effect.gen({ self: this }, function*() {
					const { workflows, manualChanges } = deprecatedBeginOperationChanges(
						snapshot.files,
						streamsConfiguringAnOperationNamedPromote(configuration),
					);
					if (!workflows.length) return manualChanges;
					const { name, id } = snapshot.repository;
					if (yield* this.gateway.canEditWorkflows(name, id)) return manualChanges;
					return [
						...manualChanges,
						...workflowsBeginningPromoteWithoutWorkflowAccessDiagnostics(workflows, yield* this.gateway.appPage),
					];
				}),
			resolvePublished: (inventory, name, id) =>
				resolvePublished(inventory, this.dependencies.transport, this.gateway.verification(name, id)),
			wake: id => this.coordinators.wake(id),
			refreshed: (name, repository, saved, snapshot) =>
				Effect.gen({ self: this }, function*() {
					const released = yield* this.pushReleaseStarts.startManifestReleasesAndRecordDiagnostics(
						name,
						repository,
						saved,
					);
					yield* reconcileSetupProposalAfterDiscovery(
						this.store,
						this.gateway,
						snapshot,
						this.publishingAccess(snapshot.repository),
					).pipe(
						this.store.auditFailure(beepboopActor, 'repository.setup.failed', name),
					);
					yield* this.winget().watch(released);
					return released;
				}),
		});
	}
	get pushReleaseStarts(): PushReleaseStarts {
		return new PushReleaseStarts({
			gateway: this.gateway,
			preparationMerge: (repository, repositoryId, result, target) =>
				preparationMerge(this.gateway, repository, repositoryId, result, target),
			unchangedSince: (repository, repositoryId, commit, target, paths) =>
				unchangedSince(this.gateway, repository, repositoryId, commit, target, paths),
			preparationResults: (repositoryId, stream, version) =>
				this.coordinators.preparationResults(repositoryId, stream, version),
			preparationVersions: (repositoryId, stream) => this.coordinators.preparationVersions(repositoryId, stream),
			releaseExecutions: (repositoryId, stream, version) =>
				this.coordinators.releaseExecutions(repositoryId, stream, version),
			reclaimable: (repositoryId, stream, version, primary, conflicts) =>
				this.coordinators.reclaimable(repositoryId, stream, version, primary, conflicts),
			execution: (repositoryId, id) => this.coordinators.execution(repositoryId, id),
			observeRun: (repositoryId, runId) => this.coordinators.observeRun(repositoryId, runId),
			enqueue: (repository, execution) => this.enqueue(repository, execution),
			audit: (actor, action, target) => this.store.audit(actor, action, target),
			replaceDiscovery: (saved, record) => this.store.repositories.replaceDiscovery(saved, record),
			setupMerge: repository =>
				this.setupMerge(repository).pipe(
					Effect.map(merge => merge && { sha: merge.sha, startsReleases: releaseAfterMerge(merge.body) }),
				),
		});
	}
	prepareJsr(execution: Execution): Effect.Effect<void, DomainError> {
		const ids = [
			...(execution.workflow?.publications ?? []),
			...(execution.releaseSet?.mustPublish ?? execution.configuration.streams[execution.stream]?.mustPublish ?? []),
		];
		return setUpJsrPackages(ids, execution.repository, { kind: 'setup', execution: execution.id }).pipe(
			Effect.provide(Layer.mergeAll(registryLayer(this.dependencies.transport), credentialReaderLayer(this.vault()))),
		);
	}
	private setupMerge(
		repository: ReadyRepository,
	): Effect.Effect<{ sha: string; body: string } | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const saved = yield* this.setupDocument(repository.id);
			if (saved?.url === undefined) return undefined;
			return yield* setupMerge(this.gateway, repository.name, repository.id, saved.url);
		});
	}
	setupDocument(repositoryId: number): Effect.Effect<SetupDocument | undefined, DomainError> {
		return this.setupDocuments.document(repositoryId).pipe(
			Effect.flatMap(document =>
				document === undefined
					? Effect.undefined
					: fromJson(document).pipe(Effect.flatMap(value => Effect.fromResult(decode(setupDocumentSchema, value))))
			),
		);
	}
	private proposedSetup(
		repository: RepositoryRecord,
		pull: number,
	): Effect.Effect<{ saved: SetupDocument; choices: SetupChoices } | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const saved = yield* this.setupDocument(repository.id);
			if (saved?.url !== `https://github.com/${repository.name}/pull/${pull}`) return undefined;
			return saved.choices && { saved, choices: saved.choices };
		});
	}
	webhook(delivered: GitHubWebhookDelivery): Effect.Effect<WebhookOutcome, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const clock = yield* Clock.Clock;

			const verified = yield* verifySignature(delivered.body, delivered.signature, this.env.GITHUB_WEBHOOK_SECRET);
			if (!verified) return 'invalid-signature';
			const event = handledWebhookEvent(delivered.event);
			if (!event) return 'ignored';
			const payload = yield* Effect.fromResult(record(yield* fromJson(new TextDecoder().decode(delivered.body))));
			if (isInstallationWebhookEvent(event)) {
				const installation = yield* Effect.fromResult(decode(webhookInstallationEvent, payload));
				if (installation.installation.account.id !== this.env.ownerId) return 'ignored';
				// Enrollment is explicit. Lifecycle events reconcile only repositories already enrolled.
				const ids = (rows: readonly { readonly id: number }[] | null | undefined) =>
					new Set((rows ?? []).map(row => row.id));
				const removed = ids(installation.repositories_removed);
				const added = ids(
					installation.action === 'created' ? installation.repositories : installation.repositories_added,
				);
				const all = installation.action === 'created' && installation.repository_selection === 'all';
				for (const repository of yield* this.store.repositories.enrollments) {
					const access: Access | undefined =
						installation.action === 'deleted' || installation.action === 'suspend' || removed.has(repository.id)
							? { kind: 'suspended', since: clock.currentTimeMillisUnsafe() }
							: all || added.has(repository.id)
							? { kind: 'active' }
							: installation.action === 'unsuspend' && repository.access.kind === 'suspended'
							? yield* this.catalog.access(repository.name)
							: undefined;
					if (access) yield* this.catalog.setAccess(repository.id, access);
					else yield* this.coordinators.wake(repository.id);
				}
				return 'accepted';
			}
			const source = yield* Effect.fromResult(decode(webhookRepository, payload.repository));
			if (source.owner.id !== this.env.ownerId) return 'ignored';
			const repository = yield* this.store.repositories.get(source.id);
			if (!repository || repository.name !== source.full_name) return 'ignored';
			if (!delivered.delivery) return 'missing-delivery';
			const received = yield* Effect.fromResult(repositoryInboxEvent(event, payload));
			if (received && inboxEventConcernsAutomation(received)) {
				yield* this.coordinators.receive(repository.id, delivered.delivery, received);
			}
			return 'accepted';
		}).pipe(
			Effect.withSpan('webhook.receive', { attributes: { deliveryId: delivered.delivery ?? '' } }),
			Effect.annotateLogs({ deliveryId: delivered.delivery ?? '' }),
		);
	}
	receive(delivery: string, repositoryId: number, event: InboxEvent): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const repository = yield* this.store.repositories.get(repositoryId);
			if (!repository) return;
			if (event.kind === 'pull_request') return yield* this.setupEdited(repository, event.edit);
			if (event.kind === 'pull_request_merged') return yield* this.setupMerged(repository, event.merge);
			if (event.kind === 'release') {
				if (event.action !== 'published') return;
				const tag = event.tag;
				if (tag) yield* this.coordinators.releasePublished(repository.id, tag);
				yield* this.winget().automatic(repository);
				return;
			}
			if (event.kind === 'push') {
				if (event.ref === `refs/heads/${repository.defaultBranch}`) {
					yield* this.catalog.refresh(repository.name, repository.id);
				}
				return;
			}
			const { action, run } = event;
			if (action !== 'completed') return yield* this.coordinators.trackRun(repository.id, run.id);
			yield* this.coordinators.observeRun(repository.id, run.id);
			if (
				run.conclusion === 'success' && ['push', 'release', 'workflow_dispatch', 'schedule'].includes(run.event)
				&& run.headRepositoryId === repository.id
			) {
				yield* this.event({
					id: delivery,
					source: repository.name,
					event: 'workflow_run',
					workflow: run.path.replace(/^\.github\/workflows\//, ''),
				});
			}
		});
	}
	private setupMerged(repository: RepositoryRecord, merge: PullRequestMerged): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const { pull_request: pull } = merge;
			if (pull.head.repo.id !== repository.id || pull.base.repo.id !== repository.id) return;
			const bot = yield* this.gateway.botIdentity;
			if (pull.user.id !== bot.id || pull.merged_by.login !== (yield* this.gateway.ownerLogin())) return;
			const proposed = yield* this.proposedSetup(repository, pull.number);
			if (!proposed) return;
			const { saved, choices } = proposed;
			const generated = previouslyGeneratedSetupEdits(saved);
			const workflowPaths = (file: string | undefined) => file === undefined ? [] : [workflowPath(file)];
			const workflows = choices.streams.flatMap(stream => [
				...workflowPaths(stream.prepare?.file),
				...workflowPaths(stream.release?.file),
				...(stream.operations ?? []).flatMap(entry => workflowPaths(entry.file)),
			]);
			const merged = yield* repositorySnapshot(this.gateway, repository.name, repository.id, pull.merge_commit_sha, [
				...new Set([...generated.map(edit => edit.path), ...workflows]),
			]);
			if (!generated.length || generated.some(edit => merged.files[edit.path] !== edit.after)) return;
			yield* this.catalog.refresh(repository.name, repository.id);
			const current = yield* this.store.repositories.get(repository.id);
			if (!current) return;
			const ready = yield* requireReady(current);
			const existing = yield* this.grants.list({ repositoryId: repository.id });
			const granted: Grant[] = [];
			for (const stream of choices.streams) {
				const { requests: requested } = streamCredentialRequests(stream, merged.files);
				const approved = ready.configuration.streams[stream.name]?.credentials ?? [];
				for (const { operation, alias, environment } of requested) {
					if (!approved.includes(alias) || environment?.includes('${{')) {
						yield* Effect.logWarning('setup.grant.skipped').pipe(
							Effect.annotateLogs({ repository: repository.name, stream: stream.name, operation, alias, environment }),
						);
						continue;
					}
					if ((yield* this.credentials.activeVersion(alias)) === undefined) continue;
					const selection = yield* decodeRequest(GrantSelection, {
						stream: stream.name,
						operation,
						alias,
						delivery: 'runtime',
						...(environment === undefined ? {} : { environment }),
					});
					const grant = yield* configuredGrant(ready, selection);
					if ([...existing, ...granted].some(other => sameRuntimeGrant(other, grant))) continue;
					yield* this.vault().grant(grant, { kind: 'merge', login: pull.merged_by.login });
					granted.push(grant);
				}
			}
			yield* this.coordinators.wake(repository.id);
		});
	}
	private setupEdited(repository: RepositoryRecord, edit: PullRequestEdited): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const { pull_request: pull, sender } = edit;
			if (pull.head.repo.id !== repository.id || pull.base.repo.id !== repository.id) return;
			const bot = yield* this.gateway.botIdentity;
			if (sender.id === bot.id || pull.user.id !== bot.id) return;
			const proposed = yield* this.proposedSetup(repository, pull.number);
			if (!proposed) return;
			const base = proposed.choices;
			const options = yield* currentOptions(
				this.store,
				this.gateway,
				repository,
				base,
				this.publishingAccess(repository),
			);
			const body = pull.body ?? '';
			const choices = yield* fromSync(() => decodeSync(setupChoicesSchema, bodyChoices(body, options, base))).pipe(
				Effect.tapError(error =>
					setupStatus(
						this.gateway,
						repository.name,
						repository.id,
						pull.number,
						`Beepboop kept the earlier proposal. This edit is invalid: ${decodeError(error)}`,
					)
				),
			);
			const scheduled = yield* this.coordinators.setupEdited(
				repository.id,
				{ repositoryId: repository.id, number: pull.number, head: pull.head.sha, body, choices },
				!structurallyEqual(choices, base),
			);
			if (scheduled) {
				yield* setupStatus(this.gateway, repository.name, repository.id, pull.number, rebuildingStatus(body));
			}
		});
	}
	releaseEvents() {
		return new ReleaseEvents(sql(this.store.db), releaseRecordDecodersV1);
	}
	eventDelivery(): EventDelivery {
		return {
			events: this.releaseEvents(),
			repositories: this.store.repositories.readable(),
			repository: id => this.store.repositories.get(id),
			packagePublished: (repositoryId, reference, version) =>
				this.coordinators.packagePublished(repositoryId, reference.registry, reference.name, version),
			openIssue: (ready, deliveryId, issue) =>
				this.coordinators.openSubscriptionIssue(ready.id, ready.name, deliveryId, issue),
			enqueue: (ready, execution) => this.enqueue(ready, execution),
		};
	}
	event(event: AutomationEvent): Effect.Effect<void, DomainError> {
		return deliverEvent(this.eventDelivery(), event).pipe(
			Effect.withSpan('release.event', { attributes: { eventId: event.id } }),
			Effect.annotateLogs({ eventId: event.id }),
		);
	}
	get scheduled(): Effect.Effect<void, DomainError> {
		return sweep(this);
	}
}

export interface AutomationDependencies {
	readonly authentication: AuthenticationDependencies;
	readonly store: Store;
	readonly vault: Vault;
	readonly gateway: RepositoryGateway;
	readonly credentials: CredentialStore;
	readonly grants: GrantStore;
	readonly secretDeliveries: SecretDeliveryStore;
	readonly schedules: ScheduleStore;
	readonly setupDocuments: SetupDocumentStore;
	readonly changes: ChangeLog;
	readonly transport: Fetcher;
	readonly coordinators: CoordinatorClient['Service'];
}

export class ApplicationConfiguration extends Context.Service<ApplicationConfiguration, {
	readonly env: ParsedAutomationBindings;
	readonly defer?: (work: Promise<void>) => void;
}>()('beepboop/automation/ApplicationConfiguration') {}

export class HttpTransport
	extends Context.Service<HttpTransport, { readonly fetch: Fetcher }>()('beepboop/automation/HttpTransport')
{}
export class ApplicationVault
	extends Context.Service<ApplicationVault, Vault>()('beepboop/automation/ApplicationVault')
{}
export class Automation extends Context.Service<Automation, AutomationService>()('beepboop/automation/Automation') {}

export const makeAutomation = Effect.gen(function*() {
	const { env, defer } = yield* ApplicationConfiguration;
	const db = yield* Database;
	const vault = yield* ApplicationVault;
	const auth = yield* Authentication;
	const github = yield* GitHubTransport;
	const app = yield* GitHubApp;
	const { fetch: transport } = yield* HttpTransport;
	const coordinators = yield* CoordinatorClient;
	return new AutomationService(env, {
		authentication: auth,
		store: new Store(db),
		vault,
		gateway: new RepositoryGateway(env, env.ownerId, transport, defer, github, app),
		credentials: new CredentialStore(db),
		grants: new GrantStore(db),
		secretDeliveries: new SecretDeliveryStore(db),
		schedules: new ScheduleStore(db),
		setupDocuments: new SetupDocumentStore(db),
		changes: new ChangeLog(db),
		transport,
		coordinators,
	}, defer);
});

export const automationLayer = Layer.effect(Automation, makeAutomation);

export const authenticationLayer = Layer.effect(
	Authentication,
	Effect.gen(function*() {
		const { env } = yield* ApplicationConfiguration;
		const db = yield* Database;
		const { fetch: transport } = yield* HttpTransport;
		return yield* authentication(env, db, transport);
	}),
);

export function applicationLayer(
	env: ParsedAutomationBindings,
	defer?: (work: Promise<void>) => void,
	transport: Fetcher = platformFetch,
) {
	const base = Layer.mergeAll(
		Layer.succeed(ApplicationConfiguration, { env, defer }),
		Layer.succeed(HttpTransport, { fetch: transport }),
		databaseLayer(env.DB),
		githubTransportLayer(transport),
		Layer.sync(GitHubApp, () => isolateGitHubApp(transport, env, env.ownerId)),
		CoordinatorClient.layer(id => env.AUTOMATION.getByName(String(id))),
	);
	const secrets = Layer.effect(
		ApplicationVault,
		Effect.gen(function*() {
			const db = yield* Database;
			return new Vault(
				new AuditStore(db),
				{ credentials: new CredentialStore(db), grants: new GrantStore(db), deliveries: new SecretDeliveryStore(db) },
				webCryptoCipher(env.vaultKeyring),
			);
		}),
	);

	return automationLayer.pipe(
		Layer.provide(Layer.mergeAll(secrets, authenticationLayer).pipe(Layer.provideMerge(base))),
	);
}

export function applicationLayerFromUnparsedBindings(
	env: AutomationBindings,
	defer?: (work: Promise<void>) => void,
	transport: Fetcher = platformFetch,
) {
	const bindings = { ...env };
	return Layer.unwrap(Effect.gen(function*() {
		const vaultKeyring = yield* Effect.fromResult(parseVaultKeyring(bindings)).pipe(
			Effect.mapError(problem => precondition(describeVaultKeyringProblem(problem))),
		);
		const ownerId = yield* Schema.decodeEffect(ownerIdBinding)(bindings.OWNER_ID).pipe(
			Effect.mapError(() => precondition('OWNER_ID must be a positive integer')),
		);
		return applicationLayer({ ...bindings, vaultKeyring, ownerId }, defer, transport);
	}));
}

export function withAutomation<A, E, R>(
	use: (service: AutomationService) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R | Automation> {
	return Effect.flatMap(Automation, use);
}
