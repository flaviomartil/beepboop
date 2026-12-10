import { Context, Effect, Layer } from 'effect';
import { toDomainError } from '@/domain/problems/classify.ts';
import type { ApiError } from '@/domain/problems/domain-error.ts';
import { DomainError, messageOf } from '@/domain/problems/domain-error.ts';
import { parseWith } from '@/kernel/schema/decode.ts';
import type { Contract, Decoded } from '@/kernel/schema/structs.ts';

export interface SqlResult {
	results: unknown[];
	meta: { changes: number };
}

export interface SqlStatement {
	bind(...values: unknown[]): SqlStatement;
	first(): Promise<unknown>;
	run(): Promise<SqlResult>;
	all(): Promise<SqlResult>;
}

export interface SqlDatabase {
	prepare(query: string): SqlStatement;
	batch(statements: SqlStatement[]): Promise<unknown[]>;
}

export interface Sql {
	readonly statement: (query: string, ...values: unknown[]) => SqlStatement;
	readonly first: (query: string, ...values: unknown[]) => Effect.Effect<unknown, DomainError>;
	readonly all: (query: string, ...values: unknown[]) => Effect.Effect<unknown[], DomainError>;
	readonly run: (query: string, ...values: unknown[]) => Effect.Effect<SqlResult, DomainError>;
	readonly batch: (statements: SqlStatement[]) => Effect.Effect<unknown[], DomainError>;
}

const d1Failure = /^D1_ERROR\b/;
const d1Unavailable: ApiError = { code: 'upstream', service: 'd1', retryable: true };

function d1Error(error: unknown): DomainError {
	return error instanceof Error && d1Failure.test(error.message)
		? new DomainError({
			problem: d1Unavailable,
			message: messageOf(d1Unavailable),
			detail: error.message,
			cause: error,
		})
		: toDomainError(error);
}

function d1<A>(run: () => Promise<A>): Effect.Effect<A, DomainError> {
	return Effect.tryPromise({ try: run, catch: d1Error });
}

export function sql(db: SqlDatabase | Sql): Sql {
	if ('statement' in db) return db;
	const statement = (query: string, ...values: unknown[]) =>
		values.length ? db.prepare(query).bind(...values) : db.prepare(query);
	return {
		statement,
		first: (query, ...values) => d1(() => statement(query, ...values).first()),
		all: (query, ...values) => d1(() => statement(query, ...values).all()).pipe(Effect.map(result => result.results)),
		run: (query, ...values) => d1(() => statement(query, ...values).run()),
		batch: statements => d1(() => db.batch(statements)),
	};
}

export const parse = parseWith(toDomainError);

export function optionalColumn<S extends Contract, T>(
	schema: S,
	pick: (row: Decoded<S>) => T,
): (row: unknown) => Effect.Effect<T | undefined, DomainError> {
	return row => row === null ? Effect.undefined : parse(schema, row).pipe(Effect.map(pick));
}

const documentKeys: {
	readonly setup_documents: 'repository_id';
	readonly authenticators: 'id';
	readonly grants: 'id';
} = {
	setup_documents: 'repository_id',
	authenticators: 'id',
	grants: 'id',
};
export type DocumentTable = keyof typeof documentKeys;
interface UpsertedColumns {
	readonly setup_documents: { readonly repository_id: number };
	readonly grants: { readonly id: string; readonly alias: string; readonly repository_id: number };
}

export function replaceDocument(
	db: Sql,
	table: DocumentTable,
	id: string | number,
	previous: string,
	next: unknown,
): Effect.Effect<SqlResult, DomainError> {
	return db.run(
		`UPDATE ${table} SET document=? WHERE ${documentKeys[table]}=? AND document=?`,
		JSON.stringify(next),
		id,
		previous,
	);
}

export function upsertDocument<T extends keyof UpsertedColumns>(
	db: Sql,
	table: T,
	columns: UpsertedColumns[T],
	document: unknown,
): Effect.Effect<void, DomainError> {
	const key = documentKeys[table];
	const names = [...Object.keys(columns), 'document'];
	const updates = names.filter(name => name !== key).map(name => `${name}=excluded.${name}`);
	return db.run(
		`INSERT INTO ${table}(${names.join(',')}) VALUES(${
			names.map(() => '?').join(',')
		}) ON CONFLICT(${key}) DO UPDATE SET ${updates.join(',')}`,
		...Object.values(columns),
		JSON.stringify(document),
	).pipe(Effect.asVoid);
}

export class Database extends Context.Service<Database, Sql>()('beepboopbot/persistence/Database') {}

export function databaseLayer(db: SqlDatabase): Layer.Layer<Database> {
	return Layer.succeed(Database, sql(db));
}
