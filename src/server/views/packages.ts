import type { ViewOf } from '@/server/loaders.ts';

export function packagesPage(data: ViewOf<'packages'>) {
	return data.packages.map(pkg => ({
		...pkg,
		version: pkg.release.kind === 'seen' ? pkg.release.version : undefined,
		checkedAt: pkg.lastCheck.kind === 'never' ? undefined : pkg.lastCheck.checkedAt,
		error: pkg.lastCheck.kind === 'failed' ? pkg.lastCheck.reason : undefined,
		notifications: data.destinations.map(destination => ({
			destination,
			subscribed: data.subscriptions.some(s =>
				s.destinationId === destination.id && s.registry === pkg.registry && s.name === pkg.name
			),
		})),
	}));
}
