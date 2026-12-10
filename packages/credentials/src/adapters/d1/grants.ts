import { Effect } from 'effect';
import { encodeGrant, parseGrant } from '@/credentials/grant.ts';
import type { Grant } from '@/domain/credential-grants.ts';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { mutableArray } from '@/kernel/schema/structs.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { parse, sql, upsertDocument } from '@/persistence/d1/database.ts';
import { documentRow } from '@/persistence/d1/document-row.ts';

export class GrantStore {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	list(filter: { alias?: string; repositoryId?: number } = {}): Effect.Effect<Grant[], DomainError> {
		const rows = filter.alias === undefined
			? filter.repositoryId === undefined
				? this.sql.all('SELECT document FROM grants')
				: this.sql.all('SELECT document FROM grants WHERE repository_id=?', filter.repositoryId)
			: filter.repositoryId === undefined
			? this.sql.all('SELECT document FROM grants WHERE alias=?', filter.alias)
			: this.sql.all(
				'SELECT document FROM grants WHERE alias=? AND repository_id=?',
				filter.alias,
				filter.repositoryId,
			);
		return rows.pipe(
			Effect.flatMap(rows => parse(mutableArray(documentRow), rows)),
			Effect.flatMap(rows => fromSync(() => rows.map((row): unknown => JSON.parse(row.document)))),
			Effect.flatMap(documents => Effect.forEach(documents, parseGrant)),
		);
	}
	has(id: string): Effect.Effect<boolean, DomainError> {
		return this.sql.first('SELECT id FROM grants WHERE id=?', id).pipe(Effect.map(row => row !== null));
	}
	put(grant: Grant): Effect.Effect<void, DomainError> {
		return fromSync(() => encodeGrant(grant)).pipe(
			Effect.flatMap(row =>
				upsertDocument(
					this.sql,
					'grants',
					{ id: row.id, alias: row.alias, repository_id: row.repositoryId },
					row,
				)
			),
		);
	}
	delete(id: string): Effect.Effect<void, DomainError> {
		return this.sql.run('DELETE FROM grants WHERE id=?', id).pipe(Effect.asVoid);
	}
}
