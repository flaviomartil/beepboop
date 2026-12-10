import { Effect, Schema } from 'effect';
import type { ChangesResponse } from '@/domain/change-feed.ts';
import { change } from '@/domain/change-feed.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { mapped, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { parse, sql } from '@/persistence/d1/database.ts';

const page = 500;
const changeRow = mapped(
	mutableStruct({
		seq: Schema.Finite,
		repository_id: Schema.Finite,
		entity: change.fields.entity,
		id: Schema.String,
		revision: Schema.Finite,
	}),
	change,
	({ repository_id, ...row }) => ({ ...row, repositoryId: repository_id }),
	({ repositoryId, ...row }) => ({ ...row, repository_id: repositoryId }),
);

export class ChangeLog {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	since(cursor: number, repositoryId?: number): Effect.Effect<ChangesResponse, DomainError> {
		const rows = repositoryId === undefined
			? this.sql.all(
				'SELECT seq,repository_id,entity,id,revision FROM changes WHERE seq>? ORDER BY seq LIMIT ?',
				cursor,
				page,
			)
			: this.sql.all(
				'SELECT seq,repository_id,entity,id,revision FROM changes WHERE seq>? AND repository_id=? ORDER BY seq LIMIT ?',
				cursor,
				repositoryId,
				page,
			);
		return rows.pipe(
			Effect.flatMap(rows => parse(mutableArray(changeRow), rows)),
			Effect.map(changes => ({ cursor: changes.at(-1)?.seq ?? cursor, changes })),
		);
	}
	prune(before: number): Effect.Effect<void, DomainError> {
		return this.sql.run('DELETE FROM changes WHERE created_at<?', before).pipe(Effect.asVoid);
	}
}
