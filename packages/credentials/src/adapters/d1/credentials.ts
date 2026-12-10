import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql, SqlDatabase } from '@/persistence/d1/database.ts';
import { optionalColumn, parse, sql } from '@/persistence/d1/database.ts';

const versionRow = mutableStruct({ version: Schema.NullOr(Schema.Finite) });
const sealedRow = mutableStruct({
	version: Schema.Finite,
	key_id: Schema.String,
	iv: Schema.String,
	ciphertext: Schema.String,
});
const listedRow = mutableStruct({
	alias: Schema.String,
	version: Schema.Finite,
	key_id: Schema.String,
	active: Schema.Finite,
	created_at: Schema.Finite,
});
const activeRow = mutableStruct({ alias: Schema.String, version: Schema.Finite, created_at: Schema.Finite });

export interface SealedCredential {
	readonly version: number;
	readonly keyId: string;
	readonly iv: string;
	readonly ciphertext: string;
}
export interface CredentialVersion {
	readonly alias: string;
	readonly version: number;
	readonly keyId: string;
	readonly active: boolean;
	readonly createdAt: number;
}
export interface ActiveCredential {
	readonly alias: string;
	readonly version: number;
	readonly createdAt: number;
}

function credentialVersion(row: Decoded<typeof listedRow>): CredentialVersion {
	return {
		alias: row.alias,
		version: row.version,
		keyId: row.key_id,
		active: row.active === 1,
		createdAt: row.created_at,
	};
}

export class CredentialStore {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	list(): Effect.Effect<CredentialVersion[], DomainError> {
		return this.sql.all('SELECT alias,version,key_id,active,created_at FROM credentials ORDER BY alias,version DESC')
			.pipe(
				Effect.flatMap(rows => parse(mutableArray(listedRow), rows)),
				Effect.map(rows => rows.map(credentialVersion)),
			);
	}
	active(): Effect.Effect<ActiveCredential[], DomainError> {
		return this.sql.all('SELECT alias,version,created_at FROM credentials WHERE active=1 ORDER BY alias').pipe(
			Effect.flatMap(rows => parse(mutableArray(activeRow), rows)),
			Effect.map(rows => rows.map(row => ({ alias: row.alias, version: row.version, createdAt: row.created_at }))),
		);
	}
	activeVersion(alias: string): Effect.Effect<number | undefined, DomainError> {
		return this.sql.first('SELECT version FROM credentials WHERE alias=? AND active=1', alias).pipe(
			Effect.flatMap(optionalColumn(mutableStruct({ version: Schema.Finite }), row => row.version)),
		);
	}
	sealed(alias: string): Effect.Effect<SealedCredential | undefined, DomainError> {
		return this.sql.first('SELECT version,key_id,iv,ciphertext FROM credentials WHERE alias=? AND active=1', alias)
			.pipe(Effect.flatMap(optionalColumn(sealedRow, row => ({
				version: row.version,
				keyId: row.key_id,
				iv: row.iv,
				ciphertext: row.ciphertext,
			}))));
	}
	nextVersion(alias: string): Effect.Effect<number, DomainError> {
		return this.sql.first('SELECT MAX(version) AS version FROM credentials WHERE alias=?', alias).pipe(
			Effect.flatMap(row => parse(versionRow, row)),
			Effect.map(row => (row.version ?? 0) + 1),
		);
	}
	store(alias: string, sealed: SealedCredential): Effect.Effect<void, DomainError> {
		return Effect.clockWith(clock => {
			return this.sql.batch([
				this.sql.statement('UPDATE credentials SET active=0 WHERE alias=?', alias),
				this.sql.statement(
					'INSERT INTO credentials(alias,version,key_id,ciphertext,iv,active,created_at) VALUES(?,?,?,?,?,1,?)',
					alias,
					sealed.version,
					sealed.keyId,
					sealed.ciphertext,
					sealed.iv,
					clock.currentTimeMillisUnsafe(),
				),
			]).pipe(Effect.asVoid);
		});
	}
}
