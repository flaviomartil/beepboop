import { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';

export interface BackfillProgress {
	selected: number;
	changed: number;
}

export type ProjectionTable = 'executions' | 'releases';
const unprojectedRows: Readonly<Record<ProjectionTable, string>> = {
	executions: 'state_version IS NULL',
	releases: 'completion_format IS NULL',
};
export type RebuildScope = 'all' | 'repository-id' | 'repository-name' | 'repository-ids';
const scopeFilters: Readonly<Record<RebuildScope, string>> = {
	all: '',
	'repository-id': 'AND repository_id=?',
	'repository-name': 'AND repository_id IN (SELECT id FROM repositories WHERE LOWER(name)=LOWER(?))',
	'repository-ids': 'AND repository_id IN (SELECT value FROM json_each(?))',
};

export function rebuildProjection(table: ProjectionTable, columns: string, scope: RebuildScope): string {
	return `SELECT ${columns} FROM (
 SELECT ${columns},SUM(length(CAST(document AS BLOB))) OVER (ORDER BY id) AS document_bytes,
  ROW_NUMBER() OVER (ORDER BY id) AS ordinal
 FROM (SELECT ${columns} FROM ${table} WHERE ${unprojectedRows[table]} ${scopeFilters[scope]} LIMIT ?)
) WHERE document_bytes<=512000 OR ordinal=1`;
}

export function drainBackfill(
	step: () => Effect.Effect<BackfillProgress, DomainError>,
): Effect.Effect<number, DomainError> {
	return Effect.gen(function*() {
		let total = 0, stalled = 0;
		for (;;) {
			const progress = yield* step();
			if (!progress.selected) return total;
			total += progress.changed;
			stalled = progress.changed ? 0 : stalled + 1;
			if (stalled >= 8) {
				return yield* precondition(
					'Projection maintenance could not make progress; retry after concurrent writes settle',
				);
			}
		}
	});
}
