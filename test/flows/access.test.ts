import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoveredWidget } from '@root/test/support/client.ts';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import type { Repository } from '@root/test/support/github.ts';
import { installationId, ownerId } from '@root/test/support/github.ts';
import type { Reply } from '@root/test/support/http.ts';
import { bearer, field, text } from '@root/test/support/http.ts';
import type { World } from '@root/test/support/world.ts';
import { adminSubject, eachWorld, origin } from '@root/test/support/world.ts';
import { experimental_AstroContainer } from 'astro/container';
import { Effect, Schema, Struct } from 'effect';
import { Automation, withAutomation } from '@/automation/service.ts';
import { Store } from '@/automation/store.ts';
import { errorEnvelope } from '@/domain/problems/domain-error.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { InstallationState } from '@/domain/repository.ts';
import { installationAccess, readiness } from '@/domain/repository.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableRecord,
	mutableStruct,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';
import { loaders } from '@/server/loaders.ts';

type Component = Parameters<experimental_AstroContainer['renderToString']>[0];
const componentModule = mutableStruct({
	default: Schema.declare<Component>((value): value is Component => typeof value === 'function'),
});
const repositoriesComponent = join(import.meta.dir, '../../src/components/Repositories.astro');

let world: World;
eachWorld(created => {
	world = created;
});

function installationEvent(
	event: 'installation' | 'installation_repositories',
	action: string,
	extra: Record<string, unknown> = {},
): Promise<Response> {
	return world.webhook(event, { action, installation: { id: installationId, account: { id: ownerId } }, ...extra });
}

async function journalAccess(repository: Repository): Promise<unknown> {
	return (await world.coordinator(repository).exportJournal()).find(entry => entry.key === 'access')?.value;
}

function refusal(response: Reply): { status: number; error: string } {
	return { status: response.status, error: decodeSync(errorEnvelope, response.body).error };
}

async function badge(): Promise<string> {
	const data = await world.run(loaders.repositories({ env: world.env, actor: adminSubject, query: {} }));
	const loaded: unknown = await import(repositoriesComponent);
	const container = await experimental_AstroContainer.create();
	const html = await container.renderToString(decodeSync(componentModule, loaded).default, {
		props: { data },
		request: new Request(`${origin}/repositories`),
	});
	const label = /<span class="badge" data-tone="(\w+)">([^<]+)<\/span>/.exec(html);
	return `${label?.[1]} ${label?.[2]}${html.includes('Prepare a release') ? ' +prepare' : ''}`;
}

async function stored(repository: Repository) {
	const record = await Effect.runPromise(new Store(world.db).repositories.get(repository.id));
	if (!record) throw new Error('Repository is not enrolled');
	return record;
}

test('a suspended repository refuses releases and returns only where GitHub restored access', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const api = bearer(world, token);
	const request = { repositoryId: repository.id, stream: 'main', version: '1.1.0' };
	expect((await api('/api/releases/plan', request)).status).toBe(200);
	expect(await badge()).toBe('ok Configured +prepare');

	world.github.suspend();
	expect((await installationEvent('installation', 'suspend')).status).toBe(202);
	const suspendedAt = Date.now();
	const refused = { status: 422, error: 'GitHub App access to octo/widget is suspended or removed' };
	expect(refusal(await api('/api/releases/plan', request))).toEqual(refused);
	const plan = { groups: [{ id: 'widget', packages: ['pkg:npm/widget'], version: '1.1.0' }] };
	expect(refusal(await api('/api/releases/plan-set', { ...request, plan }))).toEqual(refused);
	expect(refusal(await api('/api/releases/prepare', { ...request, sourceSha: 'a'.repeat(40), planId: 'x' })))
		.toEqual(refused);
	const begin = await bearer(
		world,
		await world.runToken({ repository, runId: 9, sha: world.github.head(repository), file: 'publish.yml' }),
	)('/api/workflow/begin', { stream: 'main', operation: releaseOperation });
	expect(refusal(begin)).toEqual({ status: 403, error: 'Repository is not enrolled or has been suspended' });
	expect(readiness(await stored(repository))).toEqual({ kind: 'suspended', since: suspendedAt });
	expect(await badge()).toBe('warn App access unavailable');

	expect((await api('/api/repositories/discover', { repository: 'octo/widget' })).status).toBe(200);
	expect(readiness(await stored(repository))).toEqual({ kind: 'suspended', since: suspendedAt });
	expect(await journalAccess(repository)).toBeUndefined();
	expect(field((await api('/api/repositories')).body, '0')).toMatchObject({ suspended: true });
	expect(refusal(await api('/api/releases/plan', request))).toEqual(refused);
	expect(world.github.dispatches).toEqual([]);
	expect(await badge()).toBe('warn App access unavailable');
	const gadget = world.github.create('octo/gadget', { 'README.md': '# gadget\n' });
	expect(refusal(await api('/api/repositories/discover', { repository: 'octo/gadget' }))).toEqual({
		status: 422,
		error: 'GitHub App access to octo/gadget is suspended',
	});

	world.github.unsuspend();
	expect((await installationEvent('installation', 'unsuspend')).status).toBe(202);
	expect(readiness(await stored(repository)).kind).toBe('ready');
	expect(field((await api('/api/repositories')).body, '0')).not.toHaveProperty('suspended');
	expect((await api('/api/releases/plan', request)).status).toBe(200);
	expect(await badge()).toBe('ok Configured +prepare');

	world.github.uninstall(repository);
	expect(
		(await installationEvent('installation_repositories', 'removed', { repositories_removed: [{ id: repository.id }] }))
			.status,
	).toBe(202);
	expect(readiness(await stored(repository)).kind).toBe('suspended');
	world.github.suspend();
	expect((await installationEvent('installation', 'suspend')).status).toBe(202);
	world.github.unsuspend();
	expect((await installationEvent('installation', 'unsuspend')).status).toBe(202);
	expect(readiness(await stored(repository)).kind).toBe('suspended');
	expect(await badge()).toBe('warn App access unavailable');
	world.github.uninstall(gadget);
	expect(refusal(await api('/api/repositories/discover', { repository: 'octo/gadget' }))).toEqual({
		status: 404,
		error: 'The GitHub App is not installed on octo/gadget',
	});
	world.github.install(repository);
	expect(
		(await installationEvent('installation_repositories', 'added', { repositories_added: [{ id: repository.id }] }))
			.status,
	).toBe(202);
	expect(readiness(await stored(repository)).kind).toBe('ready');

	const legacy = decodeSync(
		mutableRecord(Schema.String, Schema.Unknown),
		JSON.parse(
			decodeSync(
				mutableStruct({ document: Schema.String }),
				await world.db.prepare('SELECT document FROM repositories WHERE id=?').bind(repository.id).first(),
			).document,
		),
	);
	const finding = { code: 'unsupported', severity: 'blocking', message: 'App access removed or suspended' };
	world.advance(60_000);
	await world.db.prepare(
		'INSERT INTO repositories(id,name,document,updated_at,added_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,document=excluded.document,updated_at=excluded.updated_at',
	).bind(
		repository.id,
		repository.name,
		JSON.stringify({
			...legacy,
			suspended: true,
			diagnostics: [finding.message],
			findings: [finding],
			updatedAt: Date.now(),
		}),
		Date.now(),
		Date.now(),
	).run();
	expect(readiness(await stored(repository)).kind).toBe('ready');
	expect(await badge()).toBe('ok Configured +prepare');
	expect((await installationEvent('installation', 'unsuspend')).status).toBe(202);
	expect(readiness(await stored(repository)).kind).toBe('ready');
	expect(await badge()).toBe('ok Configured +prepare');
	expect(world.network.unrouted).toEqual([]);
});

test('a lost unsuspend webhook leaves refresh suspended until discover asks GitHub', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const api = bearer(world, token);
	world.github.suspend();
	expect((await installationEvent('installation', 'suspend')).status).toBe(202);
	const suspendedAt = Date.now();
	world.github.unsuspend();

	world.advance(60_000);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(1_000);
	const refreshed = await stored(repository);
	expect(refreshed.updatedAt).toBeGreaterThan(suspendedAt);
	expect(readiness(refreshed)).toEqual({ kind: 'suspended', since: suspendedAt });
	expect(refreshed.diagnostics).toEqual([]);
	expect(await journalAccess(repository)).toBeUndefined();

	const document = decodeSync(
		mutableStruct({ document: Schema.String }),
		await world.db.prepare('SELECT document FROM repositories WHERE id=?').bind(repository.id).first(),
	).document;
	const deployed = new TestD1(migrationFiles().filter(file => file < '0012'));
	await deployed.prepare(
		'INSERT INTO repositories(id,name,document,updated_at,added_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,document=excluded.document,updated_at=excluded.updated_at',
	).bind(
		repository.id,
		repository.name,
		JSON.stringify({ ...JSON.parse(document), suspended: true }),
		refreshed.updatedAt,
		refreshed.updatedAt,
	).run();
	deployed.sqlite.run(readFileSync(join(migrationsDirectory, '0012_repository_access.sql'), 'utf8'));
	const migrated = await Effect.runPromise(new Store(deployed).repositories.get(repository.id));
	expect(migrated && readiness(migrated)).toEqual({ kind: 'suspended', since: refreshed.updatedAt });

	expect((await api('/api/repositories/discover', { repository: 'octo/widget' })).status).toBe(200);
	expect(readiness(await stored(repository)).kind).toBe('ready');
	expect(await journalAccess(repository)).toBeUndefined();
	expect((await api('/api/releases/plan', { repositoryId: repository.id, stream: 'main', version: '1.1.0' })).status)
		.toBe(200);
	expect(world.network.unrouted).toEqual([]);
});

test('discover and the cron refresh rewrite a repository row that no longer decodes', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const api = bearer(world, token);
	const corrupt = () =>
		world.db.prepare('UPDATE repositories SET document=? WHERE id=?').bind('{"broken":true}', repository.id).run();

	await corrupt();
	expect((await api('/api/repositories/resolve', { repository: 'widget' })).status).toBe(500);
	expect((await api('/api/repositories/discover', { repository: 'octo/widget' })).status).toBe(200);
	expect(readiness(await stored(repository)).kind).toBe('ready');
	expect(text((await api('/api/repositories/resolve', { repository: 'widget' })).body, 'name')).toBe('octo/widget');

	await corrupt();
	await world.run(withAutomation(service => service.scheduled));
	expect(readiness(await stored(repository)).kind).toBe('ready');
	expect(world.network.unrouted).toEqual([]);
});

for (const startingSuspended of [false, true]) {
	test(`discovery cannot overwrite access changed in flight: initially suspended=${startingSuspended}`, async () => {
		const repository = await discoveredWidget(world, await world.cliSession());
		const service = await world.run(Automation);
		if (startingSuspended) {
			await world.run(service.catalog.setAccess(repository.id, { kind: 'suspended', since: Date.now() }));
		}
		const entered = Promise.withResolvers<void>();
		const resume = Promise.withResolvers<void>();
		world.network.serve('registry.npmjs.org', async request => {
			entered.resolve();
			await resume.promise;
			return world.npm.handle(request);
		});
		const refreshing = world.run(service.catalog.refresh(repository.name, repository.id));
		await entered.promise;
		const access = startingSuspended ? { kind: 'active' as const } : { kind: 'suspended' as const, since: Date.now() };
		await world.run(service.catalog.setAccess(repository.id, access));
		resume.resolve();
		expect((await refreshing).access).toEqual(access);
		expect((await stored(repository)).access).toEqual(access);
		expect(await journalAccess(repository)).toBeUndefined();
	});
}

test('repository access storage rejects contradictory access and suspension columns', async () => {
	const repository = await discoveredWidget(world, await world.cliSession());
	for (
		const assignment of ["access='unknown'", "access='suspended',suspended_at=NULL", "access='active',suspended_at=123"]
	) {
		expect(() => world.db.execute(`UPDATE repositories SET ${assignment} WHERE id=?`, [repository.id])).toThrow();
	}
});

test.each<InstallationState>(['suspended', 'uninstalled'])(
	'a %s installation gives suspended access from now',
	installation => {
		expect(installationAccess(installation, 1234)).toEqual({ kind: 'suspended', since: 1234 });
	},
);

test('an active installation gives active access', () => {
	expect(installationAccess('active', 1234)).toEqual({ kind: 'active' });
});
