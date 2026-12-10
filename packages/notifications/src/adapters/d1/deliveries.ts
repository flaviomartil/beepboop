import { Effect, Result, Schema } from 'effect';
import type { DeliveryProblem, VersionChangedPayload } from '@/domain/notification-delivery-payloads.ts';
import { deliveryProblem, versionChangedPayload } from '@/domain/notification-delivery-payloads.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type {
	ClaimedDelivery,
	DeliveryClaim,
	DeliveryFields,
	DeliveryRecord,
	NotificationDelivery,
} from '@/notifications/notification.ts';
import { deliveryStates, notificationQueueMaxRetries } from '@/notifications/notification.ts';
import type { Sql } from '@/persistence/d1/database.ts';
import { optionalColumn, parse } from '@/persistence/d1/database.ts';

const storedProblem = Schema.fromJsonString(deliveryProblem);
const deliveryLeaseDuration = 60_000;
const maximumDeliveryAttempts = notificationQueueMaxRetries + 1;
const fields = {
	id: Schema.String,
	event_id: Schema.String,
	destination_id: Schema.String,
	document: Schema.String,
	attempts: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	updated_at: Schema.Finite,
};
const [pending, delivered, failed] = deliveryStates;
const delivery = Schema.Union([
	mutableStruct({ ...fields, state: Schema.Literal(pending), problem: Schema.NullOr(storedProblem) }),
	mutableStruct({ ...fields, state: Schema.Literal(delivered), problem: Schema.Null }),
	mutableStruct({ ...fields, state: Schema.Literal(failed), problem: storedProblem }),
]);
type DeliveryRow = Decoded<typeof delivery>;
const pendingDelivery = mutableStruct({ id: Schema.String });
const claimWait = mutableStruct({ lease_until: Schema.NullOr(Schema.Finite), attempts: fields.attempts });

function notificationDelivery(row: DeliveryRow): NotificationDelivery {
	const decoded = Result.try((): unknown => JSON.parse(row.document)).pipe(
		Result.flatMap(Schema.decodeUnknownResult(versionChangedPayload)),
	);
	const fields: DeliveryFields = {
		id: row.id,
		eventId: row.event_id,
		destinationId: row.destination_id,
		payload: Result.getOrNull(decoded),
		...(Result.isFailure(decoded) ? { payloadError: 'Invalid notification payload' } : {}),
		attempts: row.attempts,
		updatedAt: row.updated_at,
	};
	if (row.state === 'delivered') return { ...fields, state: row.state };
	if (row.state === 'failed') return { ...fields, state: row.state, problem: row.problem };
	return { ...fields, state: row.state, ...(row.problem === null ? {} : { problem: row.problem }) };
}

function encodedProblem(problem: DeliveryProblem): string {
	return Schema.encodeSync(storedProblem)(problem);
}

function delayUntilAvailable(leaseUntil: number | null, now: number): number {
	return Math.max(1, Math.ceil(((leaseUntil ?? now) - now) / 1000));
}

export class NotificationDeliveryStore {
	constructor(private readonly sql: Sql) {}

	recent(): Effect.Effect<NotificationDelivery[], DomainError> {
		return this.sql.all('SELECT * FROM notification_deliveries ORDER BY updated_at DESC LIMIT 50').pipe(
			Effect.flatMap(rows => parse(mutableArray(delivery), rows)),
			Effect.map(rows => rows.map(notificationDelivery)),
		);
	}

	stage(payload: VersionChangedPayload): Effect.Effect<string[], DomainError> {
		return Effect.clockWith(clock =>
			this.sql.run(
				"INSERT OR IGNORE INTO notification_deliveries (id, event_id, destination_id, document, state, attempts, updated_at) SELECT ? || ':' || d.id, ?, d.id, ?, 'pending', 0, ? FROM notification_destinations d JOIN notification_subscriptions s ON s.destination_id = d.id WHERE d.enabled=1 AND s.registry=? AND s.name=?",
				payload.id,
				payload.id,
				JSON.stringify(payload),
				clock.currentTimeMillisUnsafe(),
				payload.package.registry,
				payload.package.name,
			).pipe(
				Effect.andThen(
					this.sql.all(
						"SELECT id FROM notification_deliveries WHERE event_id=? AND state='pending' ORDER BY id",
						payload.id,
					),
				),
				Effect.flatMap(rows => parse(mutableArray(pendingDelivery), rows)),
				Effect.map(rows => rows.map(row => row.id)),
			)
		);
	}

	claim(id: string): Effect.Effect<DeliveryClaim, DomainError> {
		return Effect.clockWith(clock =>
			Effect.gen({ self: this }, function*() {
				const now = clock.currentTimeMillisUnsafe();
				const lease = crypto.randomUUID();
				const leaseUntil = now + deliveryLeaseDuration;
				const acquired = yield* this.sql.first(
					"UPDATE notification_deliveries SET lease=?, lease_until=?, attempts=attempts+1, updated_at=? WHERE id=? AND state='pending' AND attempts<? AND (lease IS NULL OR lease_until<=?) RETURNING *",
					lease,
					leaseUntil,
					now,
					id,
					maximumDeliveryAttempts,
					now,
				).pipe(Effect.flatMap(optionalColumn(delivery, notificationDelivery)));
				if (acquired) return { kind: 'claimed', delivery: acquired, lease, leaseUntil };

				const waiting = yield* this.waiting(id);
				if (!waiting) return { kind: 'settled' };
				const checkedAt = clock.currentTimeMillisUnsafe();
				if ((waiting.lease_until ?? checkedAt) <= checkedAt && waiting.attempts >= maximumDeliveryAttempts) {
					if (yield* this.exhaustAvailable(id, checkedAt, maximumDeliveryAttempts)) return { kind: 'settled' };
				}
				return { kind: 'busy', delaySeconds: delayUntilAvailable(waiting.lease_until, checkedAt) };
			})
		);
	}

	remainingLease(claim: ClaimedDelivery, revision: number): Effect.Effect<number, DomainError> {
		return Effect.clockWith(clock =>
			this.sql.first(
				"SELECT d.id FROM notification_deliveries d JOIN notification_destinations t ON t.id=d.destination_id WHERE d.id=? AND d.state='pending' AND d.lease=? AND d.lease_until>? AND t.enabled=1 AND t.revision=?",
				claim.delivery.id,
				claim.lease,
				clock.currentTimeMillisUnsafe(),
				revision,
			).pipe(Effect.map(row => row === null ? 0 : claim.leaseUntil - clock.currentTimeMillisUnsafe()))
		);
	}

	record(claim: ClaimedDelivery, record: DeliveryRecord): Effect.Effect<boolean, DomainError> {
		return Effect.clockWith(clock =>
			this.sql.run(
				"UPDATE notification_deliveries SET state=?, problem=?, lease=NULL, lease_until=NULL, updated_at=? WHERE id=? AND state='pending' AND lease=? AND lease_until>?",
				record.state,
				record.state === 'delivered' ? null : encodedProblem(record.problem),
				clock.currentTimeMillisUnsafe(),
				claim.delivery.id,
				claim.lease,
				clock.currentTimeMillisUnsafe(),
			).pipe(Effect.map(result => result.meta.changes === 1))
		);
	}

	exhaust(id: string): Effect.Effect<number | undefined, DomainError> {
		return Effect.clockWith(clock =>
			Effect.gen({ self: this }, function*() {
				if (yield* this.exhaustAvailable(id, clock.currentTimeMillisUnsafe(), 0)) return undefined;
				const waiting = yield* this.waiting(id);
				return waiting && delayUntilAvailable(waiting.lease_until, clock.currentTimeMillisUnsafe());
			})
		);
	}

	private waiting(id: string): Effect.Effect<Decoded<typeof claimWait> | undefined, DomainError> {
		return this.sql.first(
			"SELECT lease_until, attempts FROM notification_deliveries WHERE id=? AND state='pending'",
			id,
		).pipe(Effect.flatMap(optionalColumn(claimWait, row => row)));
	}

	private exhaustAvailable(id: string, now: number, minimumAttempts: number): Effect.Effect<boolean, DomainError> {
		return this.sql.run(
			"UPDATE notification_deliveries SET state='failed', problem=?, lease=NULL, lease_until=NULL, updated_at=? WHERE id=? AND state='pending' AND attempts>=? AND (lease IS NULL OR lease_until<=?)",
			encodedProblem({ kind: 'attempts-exhausted' }),
			now,
			id,
			minimumAttempts,
			now,
		).pipe(Effect.map(result => result.meta.changes === 1));
	}
}
