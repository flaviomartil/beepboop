import { storedHasLegacyPypiPurls, storedWithPypiPurls } from '@/persistence/codecs/pypi-purl.ts';

export const pypiPurlMigrationMarkerKey = 'storage-migration:pypi-purl';
const durableObjectPutBatchLimit = 128;

type MigratedStorage = Pick<DurableObjectStorage, 'get' | 'list' | 'put'>;

export async function migrateStoredPypiPurls(storage: MigratedStorage, prefixes: readonly string[]): Promise<void> {
	if (await storage.get(pypiPurlMigrationMarkerKey) === true) return;
	const rewritten: [string, unknown][] = [];
	let listed = 0;
	for (const prefix of prefixes) {
		for (const [key, value] of await storage.list<unknown>({ prefix })) {
			listed++;
			if (storedHasLegacyPypiPurls(value)) rewritten.push([key, storedWithPypiPurls(value)]);
		}
	}
	if (!listed) return;
	for (let start = 0; start < rewritten.length; start += durableObjectPutBatchLimit) {
		await storage.put(Object.fromEntries(rewritten.slice(start, start + durableObjectPutBatchLimit)));
	}
	await storage.put(pypiPurlMigrationMarkerKey, true);
}
