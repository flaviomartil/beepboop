import type { WebAuthnCredential } from '@simplewebauthn/server';
import { Effect, Schema } from 'effect';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql, SqlDatabase, SqlResult } from '@/persistence/d1/database.ts';
import { replaceDocument, sql } from '@/persistence/d1/database.ts';
import { documentRow } from '@/persistence/d1/document-row.ts';

export interface SavedAuthenticator {
	label?: string;
	id: string;
	publicKey: string;
	counter: number;
	transports?: WebAuthnCredential['transports'];
}
const savedAuthenticator: Schema.Codec<SavedAuthenticator, unknown> = mutableStruct({
	label: Schema.optional(Schema.String),
	id: Schema.String,
	publicKey: Schema.String,
	counter: Schema.Finite,
	transports: Schema.optional(mutableArray(Schema.String)),
});
export interface StoredAuthenticator {
	document: string;
	authenticator: SavedAuthenticator;
}
type Written = Effect.Effect<SqlResult, DomainError>;

export class AuthenticatorStore {
	private readonly sql: Sql;
	constructor(db: SqlDatabase | Sql) {
		this.sql = sql(db);
	}
	saved(subject: string): Effect.Effect<StoredAuthenticator[], DomainError> {
		return this.sql.all('SELECT document FROM authenticators WHERE subject=?', subject).pipe(
			Effect.flatMap(rows =>
				fromSync(() =>
					rows.map(row => {
						const { document } = decodeSync(documentRow, row);
						return { document, authenticator: decodeSync(savedAuthenticator, JSON.parse(document)) };
					})
				)
			),
		);
	}
	enrollInitial(subject: string, authenticator: SavedAuthenticator): Written {
		return this.sql.run(
			'INSERT INTO authenticators(id,subject,document) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM authenticators WHERE subject=?)',
			authenticator.id,
			subject,
			JSON.stringify(authenticator),
			subject,
		);
	}
	enroll(subject: string, authenticator: SavedAuthenticator): Written {
		return this.sql.run(
			'INSERT INTO authenticators(id,subject,document) VALUES(?,?,?)',
			authenticator.id,
			subject,
			JSON.stringify(authenticator),
		);
	}
	replace(id: string, document: string, next: SavedAuthenticator): Written {
		return replaceDocument(this.sql, 'authenticators', id, document, next);
	}
	remove(subject: string, id: string): Written {
		return this.sql.run(
			'DELETE FROM authenticators WHERE subject=? AND id=? AND (SELECT count(*) FROM authenticators WHERE subject=?)>1',
			subject,
			id,
			subject,
		);
	}
}
