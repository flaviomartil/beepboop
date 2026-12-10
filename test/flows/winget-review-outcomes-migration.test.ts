import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, TestD1 } from '@root/test/support/d1.ts';
import { Effect } from 'effect';
import { sql } from '@/persistence/d1/database.ts';
import { WinGetSubmissions } from '@/publication/adapters/d1/winget-submissions.ts';

const migration = '0031_winget_review_outcomes.sql';
const plan = {
	id: '42:10',
	repositoryId: 42,
	repository: 'octo/widget',
	releaseId: 10,
	tag: 'v1.1.0',
	version: '1.1.0',
	packageIdentifier: 'Octo.Widget',
	sourceSha: 'a'.repeat(40),
	configurationSha: 'b'.repeat(64),
	files: {},
	digest: 'c'.repeat(64),
	releaseUrl: 'https://github.com/octo/widget/releases/tag/v1.1.0',
};
const pullRequest = { number: 123, url: 'https://github.com/microsoft/winget-pkgs/pull/123', head: 'd'.repeat(40) };
const stored = (id: string, reviews?: string) => ({
	plan: { ...plan, id },
	state: 'open',
	...pullRequest,
	...(reviews === undefined ? {} : { reviews }),
	updatedAt: 1,
});

test('the D1 migration rewrites stored WinGet review labels to review outcomes', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const documents: [string, string][] = [
		['changes', JSON.stringify(stored('changes', 'Changes requested'))],
		['awaiting', JSON.stringify(stored('awaiting', 'Awaiting review'))],
		['current', JSON.stringify(stored('current', 'changes-requested'))],
		['unreviewed', JSON.stringify(stored('unreviewed'))],
		['broken', '{"plan":'],
	];
	await db.batch(
		documents.map(([id, document]) =>
			db.prepare('INSERT INTO winget_submissions(id,package,version,document,updated_at) VALUES(?,?,?,?,1)').bind(
				id,
				plan.packageIdentifier,
				id,
				document,
			)
		),
	);
	db.sqlite.run(readFileSync(join(import.meta.dir, '../../packages/persistence/migrations', migration), 'utf8'));
	const document = (id: string) =>
		String(
			db.sqlite.query<{ document: string }, [string]>('SELECT document FROM winget_submissions WHERE id=?').get(id)
				?.document,
		);
	expect(JSON.parse(document('changes'))).toEqual(stored('changes', 'changes-requested'));
	expect(JSON.parse(document('awaiting'))).toEqual(stored('awaiting', 'awaiting-review'));
	expect(JSON.parse(document('current'))).toEqual(stored('current', 'changes-requested'));
	expect(JSON.parse(document('unreviewed'))).toEqual(stored('unreviewed'));
	expect(document('broken')).toBe('{"plan":');

	const submissions = new WinGetSubmissions(sql(db));
	expect((await Effect.runPromise(submissions.get('awaiting')))?.state).toBe('open');
	expect(await Effect.runPromise(submissions.get('changes'))).toEqual({
		plan: { ...plan, id: 'changes' },
		state: 'open',
		...pullRequest,
		reviews: 'changes-requested',
		updatedAt: 1,
	});
});
