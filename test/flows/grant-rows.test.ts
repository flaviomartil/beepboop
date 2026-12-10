import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { Cause, Effect, Exit } from 'effect';
import { GrantStore } from '@/credentials/adapters/d1/grants.ts';
import { allowsRun, coversBinding, encodeGrant, parseGrant, requestGrant } from '@/credentials/grant.ts';
import type { Grant } from '@/domain/credential-grants.ts';
import { unresolvedLegacyReleaseGrantOperation } from '@/domain/credential-grants.ts';
import { credentialAliasPattern } from '@/domain/credential-names.ts';
import { DomainError } from '@/domain/problems/domain-error.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { workflowRef } from '@/domain/workflow-path.ts';
import { identifierPattern } from '@/kernel/schema/ids.ts';

const fields = {
	id: 'grant-1',
	alias: 'npm-token',
	repositoryId: 42,
	repository: 'octo/widget',
	operation: releaseOperation,
	workflow: 'release.yml',
	ref: 'refs/heads/main',
};

const rows = {
	Runtime: { ...fields, delivery: 'runtime' },
	'Runtime with environment': { ...fields, delivery: 'runtime', environment: 'release' },
	RepositorySecret: { ...fields, delivery: 'repository', secretName: 'NPM_TOKEN' },
	'RepositorySecret with environment': {
		...fields,
		delivery: 'repository',
		environment: 'release',
		secretName: 'NPM_TOKEN',
	},
	EnvironmentSecret: { ...fields, delivery: 'environment', environment: 'release', secretName: 'NPM_TOKEN' },
};

function failure(exit: Exit.Exit<unknown, DomainError>): DomainError {
	if (Exit.isSuccess(exit)) throw new Error('Expected the row to fail decoding');
	const error = Cause.squash(exit.cause);
	if (!(error instanceof DomainError)) throw new Error('Expected a DomainError');
	return error;
}

const shapes: [string, Grant['delivery'], Record<string, unknown>][] = [
	['Runtime', 'runtime', rows.Runtime],
	['Runtime with environment', 'runtime', rows['Runtime with environment']],
	['RepositorySecret', 'repository', rows.RepositorySecret],
	['RepositorySecret with environment', 'repository', rows['RepositorySecret with environment']],
	['EnvironmentSecret', 'environment', rows.EnvironmentSecret],
];

for (const [name, tag, row] of shapes) {
	test(`a ${name} row decodes and encodes to the same JSON`, async () => {
		const grant = await Effect.runPromise(parseGrant(JSON.parse(JSON.stringify(row))));
		expect(grant.delivery).toBe(tag);
		expect(JSON.stringify(encodeGrant(grant))).toBe(JSON.stringify(row));
	});
}

test('the grant store reads every row shape and writes the same documents back', async () => {
	const db = new TestD1();
	for (const [index, [, , row]] of shapes.entries()) {
		db.sqlite.run('INSERT INTO grants(id,alias,repository_id,document) VALUES(?,?,?,?)', [
			`grant-${index}`,
			'npm-token',
			42,
			JSON.stringify({ ...row, id: `grant-${index}` }),
		]);
	}
	const stored = () => db.sqlite.query('SELECT id,alias,repository_id,document FROM grants ORDER BY id').all();
	const before = stored();
	const store = new GrantStore(db);
	const grants = await Effect.runPromise(store.list({ alias: 'npm-token', repositoryId: 42 }));
	expect(grants.map(grant => grant.delivery)).toEqual(shapes.map(([, tag]) => tag));
	await Effect.runPromise(Effect.forEach(grants, grant => store.put(grant)));
	expect(stored()).toEqual(before);
});

test('release-stage migration preserves credential restrictions and retires ambiguous old release grants', async () => {
	const migration = '0022_release_stage_name.sql';
	const before = migrationFiles().filter(file => file < migration);
	const db = new TestD1(before);
	const observed = { file: 'observe.yml', ref: 'refs/tags/v*' };
	const streams = {
		main: {
			promote: { workflow: { file: 'release.yml', ref: 'main' } },
			workflows: { release: observed, 'observe-release': { file: 'other.yml' } },
		},
		other: {
			promote: { workflow: { file: 'shared.yml', ref: 'main' } },
			workflows: {
				release: { file: 'shared.yml', ref: 'main' },
				'observe-release-2': { file: 'observe.yml', ref: 'refs/tags/test-*' },
			},
		},
		also: { workflows: { 'observe-release': { file: 'shared.yml' } } },
		tagged: { workflows: { release: { file: 'tagged.yml', ref: 'refs/tags/v*' } } },
		preexisting: { workflows: { 'observe-release': { file: 'tagged.yml', ref: 'v*' } } },
	};
	await db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(?,?,?,1)').bind(
		fields.repositoryId,
		fields.repository,
		JSON.stringify({ defaultBranch: 'main', configuration: { streams } }),
	).run();
	const cases = [
		...shapes.map(([name, , row]) => ({
			row: { ...row, id: name, operation: 'promote' },
			expected: releaseOperation,
		})),
		{
			row: { ...rows.Runtime, id: 'existing', operation: 'prepare' },
			expected: 'prepare',
		},
		{
			row: { ...rows['Runtime with environment'], id: 'configured', workflow: observed.file, ref: observed.ref },
			expected: 'observe-release-2',
		},
		{
			row: { ...rows['Runtime with environment'], id: 'ambiguous', workflow: 'shared.yml' },
			expected: unresolvedLegacyReleaseGrantOperation,
		},
		{
			row: { ...rows.Runtime, id: 'orphan', workflow: 'removed.yml' },
			expected: unresolvedLegacyReleaseGrantOperation,
		},
		{
			row: { ...rows.Runtime, id: 'tag-conflict', workflow: 'tagged.yml', ref: 'refs/tags/v1' },
			expected: unresolvedLegacyReleaseGrantOperation,
		},
	];
	for (const { row } of cases) {
		await db.prepare('INSERT INTO grants(id,alias,repository_id,document) VALUES(?,?,?,?)').bind(
			row.id,
			fields.alias,
			fields.repositoryId,
			JSON.stringify(row),
		).run();
	}
	for (const file of migrationFiles().slice(before.length)) {
		db.sqlite.run(readFileSync(join(migrationsDirectory, file), 'utf8'));
	}
	const store = new GrantStore(db);
	const grants = await Effect.runPromise(store.list({ repositoryId: fields.repositoryId }));
	expect(grants).toHaveLength(cases.length);
	for (const { row, expected } of cases) {
		expect(grants.find(grant => grant.id === row.id)).toEqual<unknown>({ ...row, operation: expected });
	}

	const run = {
		repository: fields.repository,
		ref: fields.ref,
		workflowRef: workflowRef(fields.repository, fields.workflow, fields.ref),
		deploymentEnvironment: 'release',
	};
	const migrated = grants.find(grant => grant.id === 'Runtime with environment');
	const ambiguous = grants.find(grant => grant.id === 'ambiguous');
	if (!migrated || !ambiguous) throw new Error('Expected both migrated grants');
	expect(allowsRun(migrated, releaseOperation, run)).toBe(true);
	expect(allowsRun(migrated, releaseOperation, { ...run, deploymentEnvironment: 'other' })).toBe(false);
	for (const [file, ref] of [[fields.workflow, 'refs/heads/other'], ['other.yml', fields.ref]] as const) {
		expect(allowsRun(migrated, releaseOperation, { ...run, ref, workflowRef: workflowRef(run.repository, file, ref) }))
			.toBe(false);
	}
	const sharedRun = { ...run, workflowRef: workflowRef(run.repository, ambiguous.workflow, run.ref) };
	for (const operation of [releaseOperation, 'observe-release', unresolvedLegacyReleaseGrantOperation]) {
		expect(allowsRun(ambiguous, operation, sharedRun)).toBe(false);
		expect(coversBinding([ambiguous], [{ operation, file: ambiguous.workflow, ref: run.ref }], run.repository))
			.toBe(false);
	}
	expect(await Effect.runPromise(store.has(ambiguous.id))).toBe(true);
});

test('an encoded grant lists its keys in the stored order whatever order the request used', async () => {
	const grant = await Effect.runPromise(requestGrant({
		secretName: 'NPM_TOKEN',
		environment: 'release',
		delivery: 'environment',
		ref: 'refs/heads/main',
		workflow: 'release.yml',
		operation: releaseOperation,
		repository: 'octo/widget',
		repositoryId: 42,
		alias: 'npm-token',
		id: 'grant-1',
	}));
	expect(Object.keys(encodeGrant(grant))).toEqual([
		'id',
		'alias',
		'repositoryId',
		'repository',
		'operation',
		'workflow',
		'ref',
		'delivery',
		'environment',
		'secretName',
	]);
});

test('a grant row drops keys outside its delivery', async () => {
	const retired = await Effect.runPromise(parseGrant({ ...rows.Runtime, retired: true }));
	expect(JSON.stringify(encodeGrant(retired))).toBe(JSON.stringify(rows.Runtime));
	const named = await Effect.runPromise(parseGrant({ ...rows.Runtime, secretName: 'NPM_TOKEN' }));
	expect(JSON.stringify(encodeGrant(named))).toBe(JSON.stringify(rows.Runtime));
});

const union =
	'Expected { "delivery": "runtime", ... } | { "delivery": "repository", ... } | { "delivery": "environment", ... }';
const malformed: [string, unknown, string, { path: string[]; message: string }][] = [
	['a string', 'grant', union, { path: [], message: union }],
	['null', null, union, { path: [], message: union }],
	['an array', [], union, { path: [], message: union }],
	['a row without delivery', fields, union, { path: [], message: union }],
	['an unknown delivery', { ...fields, delivery: 'carrier-pigeon' }, union, { path: [], message: union }],
	[
		'an empty id',
		{ ...rows.Runtime, id: '' },
		'Expected a value with a length of at least 1\n  at ["id"]',
		{ path: ['id'], message: 'Expected a valid value' },
	],
	[
		'a missing id',
		Object.fromEntries(Object.entries(rows.Runtime).filter(([key]) => key !== 'id')),
		'Missing key\n  at ["id"]',
		{ path: ['id'], message: 'Missing key' },
	],
	[
		'an alias with spaces',
		{ ...rows.Runtime, alias: 'npm token' },
		`Expected a string matching the RegExp ${credentialAliasPattern.source}\n  at ["alias"]`,
		{ path: ['alias'], message: 'Expected a valid value' },
	],
	[
		'a zero repository id',
		{ ...rows.Runtime, repositoryId: 0 },
		'Expected a value greater than 0\n  at ["repositoryId"]',
		{ path: ['repositoryId'], message: 'Expected a valid value' },
	],
	[
		'a fractional repository id',
		{ ...rows.Runtime, repositoryId: 4.2 },
		'Expected an integer\n  at ["repositoryId"]',
		{ path: ['repositoryId'], message: 'Expected a valid value' },
	],
	[
		'a string repository id',
		{ ...rows.Runtime, repositoryId: '42' },
		'Expected number\n  at ["repositoryId"]',
		{ path: ['repositoryId'], message: 'Expected number' },
	],
	[
		'a repository without owner',
		{ ...rows.Runtime, repository: 'widget' },
		'Expected a string matching the RegExp ^[\\w.-]+\\/[\\w.-]+$\n  at ["repository"]',
		{ path: ['repository'], message: 'Expected a valid value' },
	],
	[
		'a workflow outside YAML',
		{ ...rows.Runtime, workflow: 'release.txt' },
		'Expected a string matching the RegExp ^[\\w-][\\w.-]*\\.ya?ml$\n  at ["workflow"]',
		{ path: ['workflow'], message: 'Expected a valid value' },
	],
	[
		'a bare ref',
		{ ...rows.Runtime, ref: 'main' },
		'Expected a string starting with "refs/"\n  at ["ref"]',
		{ path: ['ref'], message: 'Expected a valid value' },
	],
	[
		'a runtime row with an empty environment',
		{ ...rows.Runtime, environment: '' },
		'Expected a value with a length of at least 1\n  at ["environment"]',
		{ path: ['environment'], message: 'Expected a valid value' },
	],
	[
		'a repository row without a secret name',
		{ ...fields, delivery: 'repository' },
		'Secret name required\n  at ["secretName"]',
		{ path: ['secretName'], message: 'Secret name required' },
	],
	[
		'a repository row with an empty environment',
		{ ...rows.RepositorySecret, environment: '' },
		'Expected a value with a length of at least 1\n  at ["environment"]',
		{ path: ['environment'], message: 'Expected a valid value' },
	],
	[
		'an environment row without an environment',
		{ ...fields, delivery: 'environment', secretName: 'NPM_TOKEN' },
		'Missing key\n  at ["environment"]',
		{ path: ['environment'], message: 'Missing key' },
	],
	[
		'an environment row with an empty environment',
		{ ...rows.EnvironmentSecret, environment: '' },
		'Environment required\n  at ["environment"]',
		{ path: ['environment'], message: 'Expected a valid value' },
	],
	[
		'an environment row without a secret name',
		{ ...fields, delivery: 'environment', environment: 'release' },
		'Secret name required\n  at ["secretName"]',
		{ path: ['secretName'], message: 'Secret name required' },
	],
];

test('malformed grant rows fail to decode with the stored-row and request errors', async () => {
	for (const [name, row, detail, issue] of malformed) {
		const stored = failure(await Effect.runPromiseExit(parseGrant(row)));
		expect([name, stored.problem.code, stored.detail]).toEqual([name, 'internal', detail]);
		const requested = failure(await Effect.runPromiseExit(requestGrant(row)));
		expect([name, requested.problem, requested.message]).toEqual([
			name,
			{ code: 'invalid', issues: [issue] },
			issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
		]);
	}
});

test('an empty operation is neither a reserved nor a configured operation name', async () => {
	const row = { ...rows.Runtime, operation: '' };
	const stored = failure(await Effect.runPromiseExit(parseGrant(row)));
	expect(stored.detail).toBe(
		`Expected "prepare" | "release"\n  at ["operation"]\nExpected a string matching the RegExp ${identifierPattern.source}\n  at ["operation"]`,
	);
	const requested = failure(await Effect.runPromiseExit(requestGrant(row)));
	expect(requested.problem).toEqual({
		code: 'invalid',
		issues: [
			{ path: ['operation'], message: 'Expected "prepare" | "release"' },
			{ path: ['operation'], message: 'Expected a valid value' },
		],
	});
});
