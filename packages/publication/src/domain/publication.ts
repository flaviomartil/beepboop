import type { ManagerName } from '@/domain/catalog.ts';
import type { Outcome } from '@/domain/publication-outcomes.ts';
import type { PackageIdentity } from '@/domain/purl/index.ts';

interface PublicationFields {
	identity?: PackageIdentity;
	id: string;
	manager: ManagerName;
	name: string;
	version: string;
	digest?: string;
	url?: string;
	distTag?: string;
	required: boolean;
}
export type Publication =
	| (PublicationFields & { outcome: Outcome })
	| (PublicationFields & { outcome: 'rate-limited'; retryAfter: string });
