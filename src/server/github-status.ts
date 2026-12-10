import { Effect, Semaphore } from 'effect';
import { Automation } from '@/automation/service.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { GitHubStatusPageOutage, GitHubStatusPagePolicy } from '@/github/status.ts';
import { fetchGitHubStatusPageOutage } from '@/github/status.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';

export const beepboopGitHubStatusPolicy: GitHubStatusPagePolicy = {
	reliedOnComponents: new Set([
		'Git Operations',
		'API Requests',
		'Webhooks',
		'Pull Requests',
		'Actions',
		'Packages',
		'Pages',
	]),
	outagePage: 'https://github-up.kjanat.dev',
};

interface Snapshot {
	readonly at: number;
	readonly outage: GitHubStatusPageOutage | undefined;
}

const snapshots = new WeakMap<Fetcher, Snapshot>();
const refreshing = Semaphore.makeUnsafe(1);

export function knownOutage(transport: Fetcher): GitHubStatusPageOutage | undefined {
	return snapshots.get(transport)?.outage;
}

export const refreshOutage: Effect.Effect<void, DomainError, Automation> = Semaphore.withPermit(
	refreshing,
	Effect.flatMap(Automation, ({ dependencies: { transport } }) =>
		Effect.clockWith(clock => {
			const latest = snapshots.get(transport);
			return latest && clock.currentTimeMillisUnsafe() - latest.at < 60_000
				? Effect.void
				: fetchGitHubStatusPageOutage(transport, beepboopGitHubStatusPolicy).pipe(
					Effect.flatMap(outage =>
						Effect.sync(() => {
							snapshots.set(transport, { at: clock.currentTimeMillisUnsafe(), outage });
						})
					),
				);
		})),
);

export const githubOutage: Effect.Effect<GitHubStatusPageOutage | undefined, DomainError, Automation> = Effect.flatMap(
	Automation,
	({ dependencies: { transport } }) => refreshOutage.pipe(Effect.map(() => knownOutage(transport))),
);
