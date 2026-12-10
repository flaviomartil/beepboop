import { Effect, Schema } from 'effect';
import type { GitHubActionsSettings } from '@/domain/github-actions-settings.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { looseStruct, mutableArray, safeDecode } from '@/kernel/schema/structs.ts';

type SettingKind = 'secrets' | 'variables';
const organizationPageSize = 100;
const organizationPageLimit = 100;
const namedSetting = looseStruct({ name: Schema.String, value: Schema.optional(Schema.String) });
const organizationSettingPage = looseStruct({
	secrets: Schema.optional(mutableArray(namedSetting)),
	variables: Schema.optional(mutableArray(namedSetting)),
});

export function githubActionsSettings(
	github: (path: string) => Effect.Effect<unknown, DomainError>,
	repository: string,
): GitHubActionsSettings {
	const root = `/repos/${repository}`;
	const cache = new Map<string, Effect.Effect<unknown, DomainError>>();
	const cached = (path: string) =>
		Effect.gen(function*() {
			let found = cache.get(path);
			if (!found) {
				found = yield* Effect.cached(github(path));
				cache.set(path, found);
			}
			return yield* found;
		});
	const environmentPath = (environment: string) => `${root}/environments/${encodeURIComponent(environment)}`;
	const exists = (path: string) => cached(path).pipe(Effect.map(found => found !== null));
	const setting = (kind: SettingKind, name: string, environment?: string) =>
		Effect.gen(function*() {
			const paths = [
				...(environment ? [`${environmentPath(environment)}/${kind}/${name}`] : []),
				`${root}/actions/${kind}/${name}`,
			];
			for (const path of paths) {
				const found = yield* cached(path);
				if (found === null) continue;
				const decoded = safeDecode(namedSetting, found);
				if (!decoded.success) return yield* precondition(`Invalid GitHub ${kind} response`);
				return decoded.data;
			}
			for (let number = 1; number <= organizationPageLimit; number++) {
				const body = yield* cached(
					`${root}/actions/organization-${kind}?per_page=${organizationPageSize}&page=${number}`,
				);
				if (body === null) return undefined;
				const decoded = safeDecode(organizationSettingPage, body);
				const items = decoded.success ? decoded.data[kind] : undefined;
				if (!items) return yield* precondition(`Invalid GitHub ${kind} response`);
				const match = items.find(item => item.name === name);
				if (match) return match;
				if (items.length < organizationPageSize) return undefined;
			}
			return yield* precondition(`GitHub ${kind} pagination limit exceeded`);
		});
	return {
		environmentExists: environment => exists(environmentPath(environment)),
		secretExistsInEnvironment: (environment, name) => exists(`${environmentPath(environment)}/secrets/${name}`),
		secretExistsInRepositoryOrOrganization: name =>
			setting('secrets', name).pipe(Effect.map(found => found !== undefined)),
		findVariableInEnvironmentRepositoryOrOrganization: (name, environment) => setting('variables', name, environment),
	};
}
