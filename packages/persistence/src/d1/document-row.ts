import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';
import { parse } from '@/persistence/d1/database.ts';

export const documentRow = mutableStruct({ document: Schema.String });
const parsedDocumentRow = mutableStruct({ document: Schema.fromJsonString(Schema.Unknown) });

export function rowDocument(row: unknown): Effect.Effect<unknown, DomainError> {
	return parse(parsedDocumentRow, row).pipe(Effect.map(({ document }) => document));
}
