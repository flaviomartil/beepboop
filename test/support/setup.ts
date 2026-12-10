import { expect } from 'bun:test';
import type { Pull, Repository } from '@root/test/support/github.ts';
import { botId, ownerId } from '@root/test/support/github.ts';
import type { Api, Reply } from '@root/test/support/http.ts';
import type { World } from '@root/test/support/world.ts';
import { Effect, Predicate, Result } from 'effect';
import { builtinPresets } from '@/domain/configuration/builtin-presets.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import { mergeConfiguration, resolveConfiguration } from '@/domain/configuration/presets.ts';
import type { Configuration } from '@/domain/configuration/schema.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { defaultPreset } from '@/domain/preset.ts';
import { fromJson } from '@/domain/problems/classify.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { setupChoicesReadableCodec } from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import { parseSetupPlan } from '@/domain/setup-plan.ts';
import { encodeSync } from '@/kernel/schema/structs.ts';
import { SetupDocumentStore } from '@/persistence/d1/setup-documents.ts';

export function withDefaultPreset(file: string): unknown {
	const value: unknown = JSON.parse(file);
	const base = builtinPresets.default;
	if (
		!Predicate.isObject(value) || !Array.isArray(value.extends) || !value.extends.includes(defaultPreset)
		|| !Predicate.isObject(base)
	) return value;
	return Result.getOrThrow(mergeConfiguration({ ...base }, { ...value }));
}

export function storedSetupDocument(world: World, repositoryId: number): Promise<unknown> {
	return Effect.runPromise(
		new SetupDocumentStore(world.db).document(repositoryId).pipe(
			Effect.flatMap(document => document === undefined ? Effect.undefined : fromJson(document)),
		),
	);
}

export function saveSetupDocument(world: World, repositoryId: number, document: unknown): Promise<void> {
	return Effect.runPromise(new SetupDocumentStore(world.db).save(repositoryId, document));
}

export function deleteSetupDocument(world: World, repositoryId: number): Promise<void> {
	return Effect.runPromise(new SetupDocumentStore(world.db).delete(repositoryId));
}

export function resolvedRepositoryConfiguration(snapshot: Snapshot): Promise<Configuration> {
	return Effect.runPromise(
		fromJson(snapshot.files[configurationPath] ?? '{}').pipe(
			Effect.flatMap(raw => resolveConfiguration(raw, () => Effect.undefined)),
			Effect.map(resolved => resolved.configuration),
		),
	);
}

export async function previewSetup(api: Api, repository: string, choices?: SetupChoices): Promise<SetupPlan> {
	const preview = await api(
		'/api/repositories/setup/preview',
		choices === undefined ? { repository } : { repository, choices: encodeSync(setupChoicesReadableCodec, choices) },
	);
	return Effect.runPromise(parseSetupPlan(preview.body));
}

export async function discoverSetup(api: Api, repository: string): Promise<SetupPlan> {
	expect((await api('/api/repositories/discover', { repository })).status).toBe(200);
	return previewSetup(api, repository);
}

export function applySetup(
	api: Api,
	repository: string,
	plan: Pick<SetupPlan, 'planId' | 'sourceSha' | 'setupHead'>,
	choices: SetupChoices,
): Promise<Reply> {
	return api('/api/repositories/setup/apply', {
		repository,
		choices: encodeSync(setupChoicesReadableCodec, choices),
		planId: plan.planId,
		sourceSha: plan.sourceSha,
		setupHead: plan.setupHead,
	});
}

export async function applyChoices(api: Api, repository: string, choices: SetupChoices): Promise<SetupPlan> {
	const plan = await previewSetup(api, repository, choices);
	expect(plan.blockers).toEqual([]);
	expect((await applySetup(api, repository, plan, choices)).status).toBe(200);
	return plan;
}

export function editPull(world: World, repository: Repository, pull: Pull, body: string): Promise<Response> {
	const before = pull.body;
	pull.body = body;
	return world.webhook('pull_request', {
		action: 'edited',
		changes: { body: { from: before } },
		sender: { id: ownerId },
		pull_request: {
			number: pull.number,
			state: 'open',
			body,
			user: { id: botId },
			head: { ref: pull.head.ref, sha: pull.head.sha, repo: { id: repository.id } },
			base: { repo: { id: repository.id } },
		},
		repository: { id: repository.id, full_name: repository.name, owner: { id: ownerId } },
	});
}
