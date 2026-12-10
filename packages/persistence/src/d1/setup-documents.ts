import { Effect, Schema } from 'effect';
import { record } from '@/domain/parsing/schema-result.ts';
import { fromJson, fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { optionalColumn, sql, upsertDocument } from '@/persistence/d1/database.ts';
import { documentRow } from '@/persistence/d1/document-row.ts';

const setupDocumentRow = mutableStruct({ repository_id: Schema.Finite, document: Schema.String });

export class SetupDocumentStore {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	document(repositoryId: number): Effect.Effect<string | undefined, DomainError> {
		return this.sql.first('SELECT document FROM setup_documents WHERE repository_id=?', repositoryId).pipe(
			Effect.flatMap(optionalColumn(documentRow, row => row.document)),
		);
	}
	pullRequestUrls(): Effect.Effect<Map<number, string>, DomainError> {
		return this.sql.all('SELECT repository_id, document FROM setup_documents').pipe(
			Effect.flatMap(rows => fromSync(() => decodeSync(mutableArray(setupDocumentRow), rows))),
			Effect.flatMap(rows =>
				Effect.gen(function*() {
					const pulls = new Map<number, string>();
					for (const row of rows) {
						const { url } = yield* Effect.fromResult(record(yield* fromJson(row.document)));
						if (typeof url === 'string') pulls.set(row.repository_id, url);
					}
					return pulls;
				})
			),
		);
	}
	save(repositoryId: number, document: unknown): Effect.Effect<void, DomainError> {
		return upsertDocument(this.sql, 'setup_documents', { repository_id: repositoryId }, document);
	}
	delete(repositoryId: number): Effect.Effect<void, DomainError> {
		return this.sql.run('DELETE FROM setup_documents WHERE repository_id=?', repositoryId).pipe(Effect.asVoid);
	}
}
