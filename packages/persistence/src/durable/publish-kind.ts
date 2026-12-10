import { isRecord } from '@/kernel/collections/records.ts';

export const publishKindMigrationMarkerKey = 'storage-migration:publish-kind';
const durableObjectPutBatchLimit = 128;

type MigratedStorage = Pick<DurableObjectStorage, 'get' | 'list' | 'put'>;

function withPublishKind(value: Record<string, unknown>): Record<string, unknown> {
	const { reservation, ...rest } = value;
	return reservation === undefined || rest.publishKind !== undefined ? rest : { ...rest, publishKind: reservation };
}

function renamedExecution(value: unknown): unknown {
	return isRecord(value) && 'reservation' in value ? withPublishKind(value) : undefined;
}

function renamedLedger(value: unknown): unknown {
	if (!isRecord(value) || !Array.isArray(value.records)) return undefined;
	if (!value.records.some(record => isRecord(record) && 'reservation' in record)) return undefined;
	return { ...value, records: value.records.map(record => isRecord(record) ? withPublishKind(record) : record) };
}

export async function migrateStoredPublishKinds(
	storage: MigratedStorage,
	prefixes: { execution: string; ledger: string },
): Promise<void> {
	if (await storage.get(publishKindMigrationMarkerKey) === true) return;
	const rewritten: [string, unknown][] = [];
	let listed = 0;
	for (const [prefix, rename] of [[prefixes.execution, renamedExecution], [prefixes.ledger, renamedLedger]] as const) {
		for (const [key, value] of await storage.list<unknown>({ prefix })) {
			listed++;
			const next = rename(value);
			if (next !== undefined) rewritten.push([key, next]);
		}
	}
	if (!listed) return;
	for (let start = 0; start < rewritten.length; start += durableObjectPutBatchLimit) {
		await storage.put(Object.fromEntries(rewritten.slice(start, start + durableObjectPutBatchLimit)));
	}
	await storage.put(publishKindMigrationMarkerKey, true);
}
