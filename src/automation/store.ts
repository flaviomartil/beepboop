import type { Effect } from 'effect';
import type { ExecutionFilter } from '@/contract/routes.ts';
import { RepositoryStore } from '@/discovery/adapters/d1/repositories.ts';
import type { Actor, AuditAction } from '@/domain/audit.ts';
import { recover } from '@/domain/problems/classify.ts';
import { decodeError } from '@/domain/problems/decoding.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { AuditStore } from '@/persistence/d1/audit.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { sql } from '@/persistence/d1/database.ts';
import { GateSkipStore } from '@/persistence/d1/gate-skips.ts';
import { SetupDocumentStore } from '@/persistence/d1/setup-documents.ts';
import type { CompletionCandidate } from '@/release/adapters/d1/completions.ts';
import { CompletionStore } from '@/release/adapters/d1/completions.ts';
import { ExecutionStore } from '@/release/adapters/d1/execution-store.ts';
import type { ActivityEntry } from '@/release/domain/execution/types.ts';

export class Store {
	private readonly auditLog: AuditStore;
	private readonly completions: CompletionStore;
	private readonly setupDocuments: SetupDocumentStore;
	private readonly executionStore: ExecutionStore;
	readonly gateSkips: GateSkipStore;
	readonly repositories: RepositoryStore;
	constructor(readonly db: SqlDatabase | Sql) {
		const statements = sql(db);
		this.auditLog = new AuditStore(db);
		this.completions = new CompletionStore(statements);
		this.setupDocuments = new SetupDocumentStore(db);
		this.executionStore = new ExecutionStore(statements);
		this.gateSkips = new GateSkipStore(db);
		this.repositories = new RepositoryStore(db);
	}
	setupPullRequestUrls(): Effect.Effect<Map<number, string>, DomainError> {
		return this.setupDocuments.pullRequestUrls();
	}
	completionEvidence(visible: readonly CompletionCandidate[]) {
		return this.completions.evidence(visible);
	}
	execution(id: string) {
		return this.executionStore.execution(id);
	}
	executionsStarting(prefix: string) {
		return this.executionStore.executionsStarting(prefix);
	}
	backfillExecutions() {
		return this.executionStore.backfillExecutions();
	}
	executions(repositoryId?: number) {
		return this.executionStore.executions(repositoryId);
	}
	filteredExecutions(filter: ExecutionFilter) {
		return this.executionStore.filteredExecutions(filter);
	}
	succeededExecutions() {
		return this.executionStore.succeededExecutions();
	}
	readExecutions(repositoryId?: number) {
		return this.executionStore.readExecutions(repositoryId);
	}
	activity(): Effect.Effect<ActivityEntry[], DomainError> {
		return this.auditLog.recent();
	}
	audit(actor: Actor, action: AuditAction, target: string): Effect.Effect<void, DomainError> {
		return this.auditLog.record(actor, action, target);
	}
	auditFailure(actor: Actor, action: AuditAction, name: string) {
		return recover(error => this.audit(actor, action, `${name}: ${decodeError(error)}`));
	}
}
