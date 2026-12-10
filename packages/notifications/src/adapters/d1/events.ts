import { Clock, Effect, Schema } from 'effect';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { decodeDeliveryV1 } from '@/notifications/codecs.ts';
import type { Sql } from '@/persistence/d1/database.ts';
import { parse } from '@/persistence/d1/database.ts';
import { documentRow, rowDocument } from '@/persistence/d1/document-row.ts';
import type { AutomationEvent, Execution, SubscriptionDelivery } from '@/release/domain/execution/types.ts';

export interface ReleaseRecordDecoders {
	readonly decodeEvent: (value: unknown) => AutomationEvent;
	readonly decodeExecution: (value: unknown) => Execution;
}

export class ReleaseEvents {
	constructor(private readonly sql: Sql, private readonly decoders: ReleaseRecordDecoders) {}

	event(id: string): Effect.Effect<AutomationEvent | undefined, DomainError> {
		return this.sql.first('SELECT document FROM release_events WHERE id=?', id).pipe(
			Effect.flatMap(row =>
				row
					? rowDocument(row).pipe(Effect.flatMap(document => fromSync(() => this.decoders.decodeEvent(document))))
					: Effect.undefined
			),
		);
	}

	queue(event: AutomationEvent, deliveries: SubscriptionDelivery[]): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const clock = yield* Clock.Clock;

			const serialized = JSON.stringify(event);
			yield* this.sql.batch([
				this.sql.statement(
					'INSERT OR IGNORE INTO release_events(id,document,created_at) VALUES(?,?,?)',
					event.id,
					serialized,
					clock.currentTimeMillisUnsafe(),
				),
				...deliveries.map(delivery =>
					this.sql.statement(
						"INSERT OR IGNORE INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) SELECT ?,?,?,?,'pending',? WHERE EXISTS (SELECT 1 FROM release_events WHERE id=? AND document=?)",
						delivery.id,
						event.id,
						delivery.repositoryId,
						JSON.stringify(delivery),
						clock.currentTimeMillisUnsafe(),
						event.id,
						serialized,
					)
				),
			]);
			const saved = yield* parse(
				Schema.NullOr(documentRow),
				yield* this.sql.first('SELECT document FROM release_events WHERE id=?', event.id),
			);
			if (saved?.document !== serialized) return yield* precondition('Event identity changed');
		});
	}

	pending(): Effect.Effect<SubscriptionDelivery[], DomainError> {
		return this.sql.all(
			"SELECT document FROM subscription_deliveries WHERE state='pending' ORDER BY updated_at,id LIMIT 100",
		).pipe(
			Effect.flatMap(rows => Effect.forEach(rows, rowDocument)),
			Effect.flatMap(documents =>
				fromSync(() => documents.map(document => decodeDeliveryV1(document, this.decoders.decodeExecution)))
			),
		);
	}

	settle(id: string, succeeded: boolean): Effect.Effect<void, DomainError> {
		return Effect.clockWith(clock => {
			return this.sql.run(
				'UPDATE subscription_deliveries SET state=?,error=?,updated_at=? WHERE id=?',
				succeeded ? 'delivered' : 'pending',
				succeeded ? null : 'Delivery awaiting retry',
				clock.currentTimeMillisUnsafe(),
				id,
			).pipe(Effect.asVoid);
		});
	}
}
