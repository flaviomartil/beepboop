import { isRecord } from '@/kernel/collections/records.ts';

function publicationShaped(value: Record<string, unknown>): boolean {
	return typeof value.manager === 'string' && typeof value.name === 'string' && typeof value.version === 'string'
		&& ('outcome' in value || 'status' in value || 'purl' in value);
}

export function storedWithDistTags(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(storedWithDistTags);
	if (!isRecord(value)) return value;
	const entries = Object.entries(value).map(([key, entry]): [string, unknown] => [key, storedWithDistTags(entry)]);
	const renamed = Object.fromEntries(entries);
	if (!publicationShaped(renamed) || !('channel' in renamed)) return renamed;
	const { channel, ...rest } = renamed;
	return rest.distTag === undefined ? { ...rest, distTag: channel } : rest;
}

export function storedHasPublicationChannels(value: unknown): boolean {
	if (Array.isArray(value)) return value.some(storedHasPublicationChannels);
	if (!isRecord(value)) return false;
	return (publicationShaped(value) && 'channel' in value) || Object.values(value).some(storedHasPublicationChannels);
}
