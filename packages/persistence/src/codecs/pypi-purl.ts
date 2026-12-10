import { Result } from 'effect';
import { legacyPypiIdentity, parseIdentityUpgradingLegacyTypes } from '@/domain/package-identity.ts';
import { purl } from '@/domain/purl/index.ts';
import { isRecord } from '@/kernel/collections/records.ts';

export const legacyPypiPurlPrefix = 'pkg:generic/pypi/';

function legacyIdentityShaped(value: Record<string, unknown>): boolean {
	return typeof value.type === 'string' && typeof value.name === 'string'
		&& legacyPypiIdentity({
			type: value.type,
			namespace: typeof value.namespace === 'string' ? value.namespace : undefined,
		});
}

function storedPurl(text: string): string {
	if (!text.startsWith(legacyPypiPurlPrefix)) return text;
	return Result.match(parseIdentityUpgradingLegacyTypes(text), { onFailure: () => text, onSuccess: purl });
}

function storedIdentity(value: Record<string, unknown>): Record<string, unknown> {
	const { namespace: _namespace, ...rest } = value;
	const upgraded = Result.getOrUndefined(parseIdentityUpgradingLegacyTypes({
		type: 'generic',
		namespace: 'pypi',
		name: String(rest.name),
		...(typeof rest.version === 'string' ? { version: rest.version } : {}),
	}));
	return upgraded ? { ...rest, type: upgraded.type, name: upgraded.name } : value;
}

export function storedWithPypiPurls(value: unknown): unknown {
	if (typeof value === 'string') return storedPurl(value);
	if (Array.isArray(value)) return value.map(storedWithPypiPurls);
	if (!isRecord(value)) return value;
	const rewritten = Object.fromEntries(
		Object.entries(value).map(([key, entry]): [string, unknown] => [storedPurl(key), storedWithPypiPurls(entry)]),
	);
	return legacyIdentityShaped(rewritten) ? storedIdentity(rewritten) : rewritten;
}

export function storedHasLegacyPypiPurls(value: unknown): boolean {
	if (typeof value === 'string') return value.startsWith(legacyPypiPurlPrefix);
	if (Array.isArray(value)) return value.some(storedHasLegacyPypiPurls);
	if (!isRecord(value)) return false;
	return legacyIdentityShaped(value)
		|| Object.entries(value).some(([key, entry]) =>
			key.startsWith(legacyPypiPurlPrefix) || storedHasLegacyPypiPurls(entry)
		);
}
