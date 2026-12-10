import { expect, test } from 'bun:test';
import { Effect, Result } from 'effect';
import { DomainError } from '@/domain/problems/domain-error.ts';
import { rowDocument } from '@/persistence/d1/document-row.ts';

test('a document row parses its JSON document', async () => {
	expect(await Effect.runPromise(rowDocument({ document: '{"id":"event-1","count":2}' }))).toEqual({
		id: 'event-1',
		count: 2,
	});
});

for (const row of [{ document: '{"id":' }, { document: 7 }, {}]) {
	test(`a malformed document row fails as a domain error (${JSON.stringify(row)})`, async () => {
		const result = await Effect.runPromise(Effect.result(rowDocument(row)));
		expect(Result.isFailure(result) && result.failure instanceof DomainError).toBe(true);
	});
}
