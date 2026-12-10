import { Clock, Duration, Effect, Result, Schema } from 'effect';
import type { EphemeralDocument, EphemeralDocumentKind } from '@/auth/ephemeral-documents.ts';
import { ephemeralDocuments } from '@/auth/ephemeral-documents.ts';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { optionalColumn, sql } from '@/persistence/d1/database.ts';
import { documentRow } from '@/persistence/d1/document-row.ts';

export class EphemeralDocumentStore {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	open<K extends EphemeralDocumentKind>(
		kind: K,
		id: string,
		document: EphemeralDocument<K>,
		lifetime: Duration.Duration,
	): Effect.Effect<void, DomainError> {
		return this.insert('INSERT', kind, id, document, lifetime);
	}
	offer<K extends EphemeralDocumentKind>(
		kind: K,
		id: string,
		document: EphemeralDocument<K>,
		lifetime: Duration.Duration,
	): Effect.Effect<void, DomainError> {
		return this.insert('INSERT OR IGNORE', kind, id, document, lifetime);
	}
	private insert<K extends EphemeralDocumentKind>(
		verb: 'INSERT' | 'INSERT OR IGNORE',
		kind: K,
		id: string,
		document: EphemeralDocument<K>,
		lifetime: Duration.Duration,
	): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const encoded = yield* fromSync((): unknown => Schema.encodeUnknownSync(ephemeralDocuments[kind])(document));
			const now = yield* Clock.currentTimeMillis;
			yield* this.sql.run(
				`${verb} INTO ephemeral_documents(id,kind,document,expires_at) VALUES(?,?,?,?)`,
				id,
				kind,
				JSON.stringify(encoded),
				now + Duration.toMillis(lifetime),
			);
		});
	}
	take<K extends EphemeralDocumentKind>(
		kind: K,
		id: string,
	): Effect.Effect<EphemeralDocument<K> | undefined, DomainError> {
		return Effect.clockWith(clock => {
			return this.sql.first(
				'DELETE FROM ephemeral_documents WHERE kind=? AND id=? AND expires_at>? RETURNING document',
				kind,
				id,
				clock.currentTimeMillisUnsafe(),
			).pipe(
				Effect.flatMap(optionalColumn(documentRow, row => row.document)),
				Effect.map(document => {
					if (document === undefined) return undefined;
					const decoded = Result.try((): unknown => JSON.parse(document)).pipe(
						Result.flatMap(Schema.decodeUnknownResult(ephemeralDocuments[kind])),
					);
					return Result.getOrUndefined(decoded);
				}),
			);
		});
	}
	sweep(): Effect.Effect<number, DomainError> {
		return Effect.clockWith(clock => {
			return this.sql.run('DELETE FROM ephemeral_documents WHERE expires_at<=?', clock.currentTimeMillisUnsafe()).pipe(
				Effect.map(result => result.meta.changes),
			);
		});
	}
}
