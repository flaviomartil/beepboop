import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { WatchedPackageReference } from '@/domain/watched-registries.ts';
import { watchedRegistries } from '@/domain/watched-registries.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { RegistryAbsence, WatchedPackageState } from '@/notifications/watched-package.ts';
import { absenceReason } from '@/notifications/watched-package.ts';
import type { Sql } from '@/persistence/d1/database.ts';
import { parse } from '@/persistence/d1/database.ts';

const watchedRow = mutableStruct({
	registry: Schema.Literals(watchedRegistries),
	name: Schema.String,
	manual: Schema.Finite,
	version: Schema.NullOr(Schema.String),
	checked_at: Schema.NullOr(Schema.Finite),
	changed_at: Schema.NullOr(Schema.Finite),
	error: Schema.NullOr(Schema.String),
	awaiting_release: Schema.Finite,
});

function watchedPackageState(row: Decoded<typeof watchedRow>): WatchedPackageState {
	return {
		registry: row.registry,
		name: row.name,
		manual: row.manual === 1,
		release: row.version !== null
			? { kind: 'seen', version: row.version, changedAt: row.changed_at }
			: row.awaiting_release === 1
			? { kind: 'awaiting-first-release' }
			: { kind: 'unseen' },
		lastCheck: row.checked_at === null
			? { kind: 'never' }
			: row.error === null
			? { kind: 'found', checkedAt: row.checked_at }
			: { kind: 'failed', checkedAt: row.checked_at, reason: row.error },
	};
}

export class WatchedPackageStore {
	constructor(private readonly sql: Sql) {}

	list(): Effect.Effect<WatchedPackageState[], DomainError> {
		return this.sql.all('SELECT * FROM watched_packages ORDER BY registry, name').pipe(
			Effect.flatMap(rows => parse(mutableArray(watchedRow), rows)),
			Effect.map(rows => rows.map(watchedPackageState)),
		);
	}

	insert(reference: WatchedPackageReference, manual: boolean, addedAt: number): Effect.Effect<boolean, DomainError> {
		return this.sql.run(
			'INSERT OR IGNORE INTO watched_packages (registry, name, manual, added_at) VALUES (?, ?, ?, ?)',
			reference.registry,
			reference.name,
			Number(manual),
			addedAt,
		).pipe(Effect.map(inserted => inserted.meta.changes > 0));
	}

	markManual(reference: WatchedPackageReference): Effect.Effect<void, DomainError> {
		return this.sql.run(
			'UPDATE watched_packages SET manual = 1 WHERE registry = ? AND name = ?',
			reference.registry,
			reference.name,
		).pipe(Effect.asVoid);
	}

	clearManual(reference: WatchedPackageReference): Effect.Effect<void, DomainError> {
		return this.sql.run(
			'UPDATE watched_packages SET manual = 0 WHERE registry = ? AND name = ?',
			reference.registry,
			reference.name,
		).pipe(Effect.asVoid);
	}

	unpublished(
		reference: WatchedPackageReference,
		checkedAt: number,
		absence: RegistryAbsence,
	): Effect.Effect<void, DomainError> {
		return this.sql.run(
			'UPDATE watched_packages SET checked_at = ?, error = ?, awaiting_release = CASE WHEN ? AND version IS NULL THEN 1 ELSE awaiting_release END WHERE registry = ? AND name = ?',
			checkedAt,
			absenceReason(absence),
			Number(absence.kind === 'missing'),
			reference.registry,
			reference.name,
		).pipe(Effect.asVoid);
	}

	published(reference: WatchedPackageReference, version: string, checkedAt: number): Effect.Effect<void, DomainError> {
		return this.sql.run(
			'UPDATE watched_packages SET version = ?, checked_at = ?, error = NULL, awaiting_release = 0, changed_at = CASE WHEN version IS NOT ? THEN ? ELSE changed_at END WHERE registry = ? AND name = ?',
			version,
			checkedAt,
			version,
			checkedAt,
			reference.registry,
			reference.name,
		).pipe(Effect.asVoid);
	}
}
