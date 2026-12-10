import type { WatchedPackageReference } from '@/domain/watched-registries.ts';

export type WatchedRelease =
	| { readonly kind: 'unseen' }
	| { readonly kind: 'awaiting-first-release' }
	| { readonly kind: 'seen'; readonly version: string; readonly changedAt: number | null };

export type RegistryCheck =
	| { readonly kind: 'never' }
	| { readonly kind: 'found'; readonly checkedAt: number }
	| { readonly kind: 'failed'; readonly checkedAt: number; readonly reason: string };

export type RegistryAbsence =
	| { readonly kind: 'missing' }
	| { readonly kind: 'lookup-failed'; readonly reason: string };

export const missingPackageReason = 'Not published';

export interface WatchedPackageState extends WatchedPackageReference {
	readonly manual: boolean;
	readonly release: WatchedRelease;
	readonly lastCheck: RegistryCheck;
}

export interface WatchedPackageSources extends WatchedPackageReference {
	readonly publishers: string[];
	readonly dependents: string[];
}

export type WatchedPackage = WatchedPackageState & WatchedPackageSources;

export function absenceReason(absence: RegistryAbsence): string {
	return absence.kind === 'missing' ? missingPackageReason : absence.reason;
}
