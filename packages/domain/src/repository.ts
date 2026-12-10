import { Effect } from 'effect';
import type { Configuration } from '@/domain/configuration/schema.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import { blocking } from '@/domain/problems/diagnostics.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { domainError, precondition } from '@/domain/problems/domain-error.ts';

export type Access = { kind: 'active' } | { kind: 'suspended'; since: number };
export type InstallationState = 'active' | 'suspended' | 'uninstalled';
export type RepositoryDiscovery = Omit<RepositoryRecord, 'access'>;
export interface Enrollment {
	id: number;
	name: string;
	access: Access;
}

export function installationAccess(installation: InstallationState, now: number): Access {
	switch (installation) {
		case 'active':
			return { kind: 'active' };
		case 'suspended':
		case 'uninstalled':
			return { kind: 'suspended', since: now };
	}
}

declare const ready: unique symbol;
export type ReadyRepository = RepositoryRecord & {
	access: { kind: 'active' };
	configuration: Configuration;
	readonly [ready]: true;
};

export type Readiness =
	| { kind: 'ready'; repository: ReadyRepository }
	| { kind: 'suspended'; since: number }
	| { kind: 'unconfigured' }
	| { kind: 'invalid'; diagnostics: Diagnostic[] };

function isReady(repository: RepositoryRecord): repository is ReadyRepository {
	return repository.access.kind === 'active' && repository.configuration !== undefined
		&& !blocking(repository.diagnostics).length;
}

export function readiness(repository: RepositoryRecord): Readiness {
	if (repository.access.kind === 'suspended') return { kind: 'suspended', since: repository.access.since };
	if (isReady(repository)) return { kind: 'ready', repository };
	const problems = blocking(repository.diagnostics);
	if (!repository.configuration && problems.every(problem => problem.code === 'unconfigured')) {
		return { kind: 'unconfigured' };
	}
	return { kind: 'invalid', diagnostics: problems };
}

export function requireReady(repository: RepositoryRecord): Effect.Effect<ReadyRepository, DomainError> {
	const state = readiness(repository);
	switch (state.kind) {
		case 'ready':
			return Effect.succeed(state.repository);
		case 'suspended':
			return Effect.fail(precondition(`GitHub App access to ${repository.name} is suspended or removed`));
		case 'unconfigured':
			return Effect.fail(precondition('Repository not configured'));
		case 'invalid':
			return Effect.fail(domainError({ code: 'precondition', diagnostics: state.diagnostics }));
	}
}
