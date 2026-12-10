import { Effect, Schema } from 'effect';
import type { Actor, AuditAction } from '@/domain/audit.ts';
import { actorSchema, auditActions, formatActor } from '@/domain/audit.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { actorText } from '@/domain/stored-actor.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { parse, sql } from '@/persistence/d1/database.ts';

const legacyAuditActions = [
	'release.backfill',
	'release.checks.rerun',
	'release.checks.skip',
	'release.prepare',
	'release.prepare-set',
	'release.prepared',
	'release.publish',
	'release.push',
	'release.push.failed',
	'release.start',
	'release.start-set',
	'hooks.prepare',
	'winget.request',
	'credential.access',
	'credential.revoke',
] as const;
type LegacyAuditAction = (typeof legacyAuditActions)[number];
const currentAuditActionOfLegacyAuditAction: Readonly<Record<LegacyAuditAction, AuditAction>> = {
	'release.backfill': 'execution.backfill',
	'release.checks.rerun': 'execution.checks.rerun',
	'release.checks.skip': 'execution.checks.skip',
	'release.prepare': 'execution.prepare',
	'release.prepare-set': 'execution.prepare-set',
	'release.prepared': 'execution.prepared',
	'release.publish': 'execution.publish',
	'release.push': 'execution.push',
	'release.push.failed': 'execution.push.failed',
	'release.start': 'execution.start',
	'release.start-set': 'execution.start-set',
	'hooks.prepare': 'hooks.update',
	'winget.request': 'winget.submit',
	'credential.access': 'credential.reveal',
	'credential.revoke': 'grant.revoke',
};
const isLegacyAuditAction = Schema.is(Schema.Literals(legacyAuditActions));
function currentAuditAction(action: AuditAction | LegacyAuditAction): AuditAction {
	return isLegacyAuditAction(action) ? currentAuditActionOfLegacyAuditAction[action] : action;
}
const activityRow = mutableStruct({
	id: Schema.String,
	actor: actorText,
	actor_json: Schema.NullOr(Schema.fromJsonString(actorSchema)),
	action: Schema.Literals([...auditActions, ...legacyAuditActions]),
	target: Schema.String,
	created_at: Schema.Finite,
});
export interface AuditRow {
	id: string;
	actor: Actor;
	action: AuditAction;
	target: string;
	createdAt: number;
}

export class AuditStore {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	record(actor: Actor, action: AuditAction, target: string): Effect.Effect<void, DomainError> {
		return Effect.clockWith(clock => {
			return this.sql.run(
				'INSERT INTO audit(id,actor,actor_json,action,target,created_at) VALUES(?,?,?,?,?,?)',
				crypto.randomUUID(),
				formatActor(actor),
				JSON.stringify(actor),
				action,
				target,
				clock.currentTimeMillisUnsafe(),
			).pipe(Effect.asVoid);
		});
	}
	recent(): Effect.Effect<AuditRow[], DomainError> {
		return this.sql.all(
			'SELECT id, actor, actor_json, action, target, created_at FROM audit ORDER BY created_at DESC LIMIT 200',
		).pipe(
			Effect.flatMap(rows => parse(mutableArray(activityRow), rows)),
			Effect.map(rows =>
				rows.map(row => ({
					id: row.id,
					actor: row.actor_json ?? row.actor,
					action: currentAuditAction(row.action),
					target: row.target,
					createdAt: row.created_at,
				}))
			),
		);
	}
}
