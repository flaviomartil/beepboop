import { storedHasPublicationChannels, storedWithDistTags } from '@/persistence/codecs/dist-tag.ts';

export const distTagMigrationMarkerKey = 'storage-migration:dist-tag';
const durableObjectPutBatchLimit = 128;

type MigratedStorage = Pick<DurableObjectStorage, 'get' | 'list' | 'put'>;

export async function migrateStoredDistTags(storage: MigratedStorage, prefixes: readonly string[]): Promise<void> {
	if (await storage.get(distTagMigrationMarkerKey) === true) return;
	const rewritten: [string, unknown][] = [];
	let listed = 0;
	for (const prefix of prefixes) {
		for (const [key, value] of await storage.list<unknown>({ prefix })) {
			listed++;
			if (storedHasPublicationChannels(value)) rewritten.push([key, storedWithDistTags(value)]);
		}
	}
	if (!listed) return;
	for (let start = 0; start < rewritten.length; start += durableObjectPutBatchLimit) {
		await storage.put(Object.fromEntries(rewritten.slice(start, start + durableObjectPutBatchLimit)));
	}
	await storage.put(distTagMigrationMarkerKey, true);
}
