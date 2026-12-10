import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { Contract, Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql } from '@/persistence/d1/database.ts';
import { parse } from '@/persistence/d1/database.ts';

interface Query {
	query: string;
	values: unknown[];
}

const results = mutableStruct({ results: mutableArray(Schema.Unknown) });
const readyResults = Schema.Tuple([results, results]);

export function readyRead<S extends Contract>(
	sql: Sql,
	pending: Query,
	selected: Query,
	row: S,
	message: string,
): Effect.Effect<Decoded<S>[], DomainError> {
	return sql.batch([
		sql.statement(pending.query, ...pending.values),
		sql.statement(selected.query, ...selected.values),
	]).pipe(
		Effect.flatMap(result => parse(readyResults, result)),
		Effect.flatMap(([pendingResult, selectedResult]) =>
			pendingResult.results.length
				? Effect.fail(precondition(message))
				: parse(mutableArray(row), selectedResult.results)
		),
	);
}
