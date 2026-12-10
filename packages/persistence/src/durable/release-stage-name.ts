import {
	storedDocumentWithNeedsJobsKeysRepairedAfterReleaseStageRename,
	storedDocumentWithReleaseStageName,
	storedWithPreviousReleaseStageName,
} from '@/persistence/codecs/release-stage-name.ts';

export const releaseStageNameMigrationMarkerKey = 'storage-migration:release-stage-name';
const durableObjectPutBatchLimit = 128;

type MigratedStorage = Pick<DurableObjectStorage, 'get' | 'list' | 'put'>;

export async function migrateStoredExecutionsToReleaseStageName(
	storage: MigratedStorage,
	storedExecutionKeyPrefix: string,
): Promise<void> {
	if (await storage.get(releaseStageNameMigrationMarkerKey) === true) return;
	const executions = await storage.list<unknown>({ prefix: storedExecutionKeyPrefix });
	if (!executions.size) return;
	const rewritten = [...executions].flatMap(([key, execution]) =>
		storedWithPreviousReleaseStageName(execution) ? [[key, storedDocumentWithReleaseStageName(execution)]] : []
	);
	for (let start = 0; start < rewritten.length; start += durableObjectPutBatchLimit) {
		await storage.put(Object.fromEntries(rewritten.slice(start, start + durableObjectPutBatchLimit)));
	}
	await storage.put(releaseStageNameMigrationMarkerKey, true);
}

export const releaseStageNameNeedsJobsRepairMarkerKey = 'storage-migration:release-stage-name-needs-jobs';

export async function repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename(
	storage: MigratedStorage,
	storedExecutionKeyPrefix: string,
): Promise<void> {
	if (await storage.get(releaseStageNameNeedsJobsRepairMarkerKey) === true) return;
	const executions = await storage.list<unknown>({ prefix: storedExecutionKeyPrefix });
	if (!executions.size) return;
	const repaired = [...executions].flatMap(([key, execution]) => {
		const current = storedDocumentWithNeedsJobsKeysRepairedAfterReleaseStageRename(execution);
		return current !== execution ? [[key, current]] : [];
	});
	for (let start = 0; start < repaired.length; start += durableObjectPutBatchLimit) {
		await storage.put(Object.fromEntries(repaired.slice(start, start + durableObjectPutBatchLimit)));
	}
	await storage.put(releaseStageNameNeedsJobsRepairMarkerKey, true);
}
