import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { projectedEntities } from '@/domain/change-feed.ts';
import { notificationKinds } from '@/domain/notification-kinds.ts';
import { watchedRegistries } from '@/domain/watched-registries.ts';

function checkedValues(table: string, column: string): string[] {
	const pattern = new RegExp(`\\b${column} TEXT NOT NULL[^,]*?CHECK \\(${column} IN \\(([^)]*)\\)\\)`, 'g');
	const lists = migrationFiles().flatMap(file => {
		const source = readFileSync(join(migrationsDirectory, file), 'utf8');
		if (!new RegExp(`CREATE TABLE (?:IF NOT EXISTS )?${table}\\b`).test(source)) return [];
		return [...source.matchAll(pattern)].map(match => match[1] ?? '');
	});
	const last = lists.at(-1) ?? '';
	return [...last.matchAll(/'([^']*)'/g)].map(match => match[1] ?? '').sort();
}

test.each([
	{ table: 'changes_checked', column: 'entity', values: projectedEntities },
	{ table: 'watched_packages', column: 'registry', values: watchedRegistries },
	{ table: 'notification_destinations', column: 'kind', values: notificationKinds },
])('the $table $column CHECK list matches the domain values', ({ table, column, values }) => {
	expect(checkedValues(table, column)).toEqual([...values].sort());
});

test('the changes table refuses an entity outside the projected entities', () => {
	const db = new TestD1();
	expect(() =>
		db.sqlite.run("INSERT INTO changes(repository_id, entity, id, revision, created_at) VALUES (1, 'gate', 'x', 1, 0)")
	).toThrow();
	db.sqlite.run(
		"INSERT INTO changes(repository_id, entity, id, revision, created_at) VALUES (1, 'release', 'x', 1, 0)",
	);
});
