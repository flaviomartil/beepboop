import { Effect, Schema } from 'effect';
import { releaseAutomationEvent } from '@/domain/automation-events.ts';
import type { ExecutionState } from '@/domain/execution-states.ts';
import { isDecodingFailure } from '@/domain/problems/decoding.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import { precedenceKey } from '@/domain/semver.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Sql } from '@/persistence/d1/database.ts';
import { parse } from '@/persistence/d1/database.ts';
import { jsonBatches } from '@/persistence/d1/json-batches.ts';
import type { CompletionMetadata, ProjectionRules } from '@/persistence/d1/projection.ts';
import { readyRead } from '@/persistence/d1/ready-read.ts';
import { drainBackfill, rebuildProjection } from '@/persistence/d1/rebuild-projection.ts';
import { decodeEventV1, decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

export function completionMetadata(document: string, repositoryId: number): CompletionMetadata | undefined {
	try {
		const event = decodeEventV1(JSON.parse(document));
		if (event.event !== releaseAutomationEvent || !event.release || event.release.repository.id !== repositoryId) {
			return undefined;
		}
		const sort = precedenceKey(event.release.version);
		if (!sort) return undefined;
		return {
			stream: event.release.stream,
			group: event.release.group ?? null,
			version: event.release.version,
			sort,
			at: event.occurredAt ?? null,
		};
	} catch (error) {
		if (!isDecodingFailure(error)) throw error;
		return undefined;
	}
}

function executionState(document: string): ExecutionState | undefined {
	try {
		return decodeExecutionV1(JSON.parse(document)).state;
	} catch (error) {
		if (!isDecodingFailure(error)) throw error;
		return undefined;
	}
}

export const projectionRules: ProjectionRules = { executionState, completion: completionMetadata };

const legacyRow = mutableStruct({
	id: Schema.String,
	repository_id: Schema.Finite,
	document: Schema.String,
	updated_at: Schema.Finite,
	revision: Schema.Finite,
});
const proofRow = mutableStruct({
	repository_id: Schema.Finite,
	completion_stream: streamNameSchema,
	completion_group: Schema.NullOr(Schema.String),
	completion_release_version: Schema.String,
	completion_at: Schema.Finite,
});

export type CompletionCandidate =
	& Pick<Execution, 'repositoryId' | 'stream' | 'state' | 'version' | 'updatedAt'>
	& Partial<Pick<Execution, 'operation'>>
	& { releaseSet?: { group?: string } };

export class CompletionStore {
	constructor(private readonly sql: Sql) {}
	private normalize(repositoryIds: number[] | undefined, limit = 10) {
		return Effect.gen({ self: this }, function*() {
			const rows = yield* this.sql.all(
				rebuildProjection(
					'releases',
					'id,repository_id,document,updated_at,revision',
					repositoryIds === undefined ? 'all' : 'repository-ids',
				),
				...(repositoryIds === undefined ? [] : [JSON.stringify(repositoryIds)]),
				limit,
			).pipe(Effect.flatMap(rows => parse(mutableArray(legacyRow), rows)));
			if (!rows.length) return { selected: 0, changed: 0 };
			let changed = 0;
			// Revisions and documents stay authoritative. A concurrently replaced row is normalized on the next pass.
			const entries = rows.map(row => ({
				...row,
				metadata: completionMetadata(row.document, row.repository_id) ?? null,
			}));
			for (const batch of jsonBatches(entries)) {
				if ('json' in batch) {
					changed += (yield* this.sql.all(
						`UPDATE releases SET completion_format=1,completion_revision=json_extract(normalized.value,'$.revision'),
        completion_stream=json_extract(normalized.value,'$.metadata.stream'),
        completion_group=json_extract(normalized.value,'$.metadata.group'),
        completion_release_version=json_extract(normalized.value,'$.metadata.version'),
        completion_sort=json_extract(normalized.value,'$.metadata.sort'),
        completion_at=CASE WHEN json_extract(normalized.value,'$.metadata') IS NULL THEN NULL
         ELSE COALESCE(json_extract(normalized.value,'$.metadata.at'),json_extract(normalized.value,'$.updated_at')) END
        FROM json_each(?) AS normalized
        WHERE releases.id=json_extract(normalized.value,'$.id') AND releases.document=json_extract(normalized.value,'$.document')
         AND releases.revision IS json_extract(normalized.value,'$.revision') AND releases.updated_at=json_extract(normalized.value,'$.updated_at') AND releases.completion_format IS NULL RETURNING id`,
						batch.json,
					)).length;
					continue;
				}
				const entry = batch.row, meta = entry.metadata;
				changed += (yield* this.sql.all(
					`UPDATE releases SET completion_format=1,completion_revision=?,completion_stream=?,completion_group=?,completion_release_version=?,completion_sort=?,completion_at=?
       WHERE id=? AND document=? AND updated_at=? AND revision IS ? AND completion_format IS NULL RETURNING id`,
					entry.revision,
					meta?.stream ?? null,
					meta?.group ?? null,
					meta?.version ?? null,
					meta?.sort ?? null,
					meta ? meta.at ?? entry.updated_at : null,
					entry.id,
					entry.document,
					entry.updated_at,
					entry.revision,
				)).length;
			}
			return { selected: rows.length, changed };
		});
	}
	backfill() {
		return drainBackfill(() => this.normalize(undefined, 100));
	}

	evidence(visible: readonly CompletionCandidate[]) {
		const candidates = visible.filter(run => run.state === 'failed' || run.state === 'cancelled').map(run => ({
			repositoryId: run.repositoryId,
			stream: run.stream,
			group: run.releaseSet?.group ?? null,
			sort: precedenceKey(run.version ?? '') ?? '',
			same: run.operation === prepareOperation ? 1 : 0,
			after: run.updatedAt,
		}));
		if (!candidates.length) return Effect.succeed([]);
		return Effect.gen({ self: this }, function*() {
			const repositories = [...new Set(candidates.map(candidate => candidate.repositoryId))];
			yield* this.normalize(repositories);
			// Frontier timestamps strictly decrease as versions increase. Its first version above the candidate,
			// or at it for a preparation, is therefore the newest possible qualifying proof; test time after the bounded seek.
			const rows = yield* readyRead(
				this.sql,
				{
					query:
						'SELECT id FROM releases WHERE completion_format IS NULL AND repository_id IN (SELECT value FROM json_each(?)) LIMIT 1',
					values: [JSON.stringify(repositories)],
				},
				{
					query:
						`SELECT DISTINCT r.repository_id,r.completion_stream,r.completion_group,r.completion_release_version,r.completion_at
     FROM json_each(?) AS candidate JOIN releases AS r ON r.id=(
      SELECT proof.id FROM release_completion_frontier AS proof
      WHERE proof.repository_id=json_extract(candidate.value,'$.repositoryId')
       AND proof.completion_stream=json_extract(candidate.value,'$.stream')
       AND proof.completion_group IS json_extract(candidate.value,'$.group')
       AND proof.completion_sort>=json_extract(candidate.value,'$.sort')
       AND (json_extract(candidate.value,'$.same')=1 OR proof.completion_sort<>json_extract(candidate.value,'$.sort'))
      ORDER BY proof.completion_sort LIMIT 1)
     WHERE r.completion_at>json_extract(candidate.value,'$.after')`,
					values: [JSON.stringify(candidates)],
				},
				proofRow,
				'Release completion backfill is pending; run the database migration command before retrying',
			);
			return rows.map(row => ({
				repositoryId: row.repository_id,
				stream: row.completion_stream,
				...(row.completion_group === null ? {} : { group: row.completion_group }),
				version: row.completion_release_version,
				completedAt: row.completion_at,
			}));
		});
	}
}
