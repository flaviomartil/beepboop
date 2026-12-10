import { Schema } from 'effect';
import { repositoryNameText } from '@/domain/repository-name.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';

export const systemComponents = ['beepboop', 'winget'] as const;
export type SystemComponent = (typeof systemComponents)[number];
export const actorSchema = Schema.Union([
	mutableStruct({ kind: Schema.Literal('admin'), subject: Schema.String }),
	mutableStruct({
		kind: Schema.Literal('run'),
		runId: Schema.Finite,
		repositoryId: Schema.Finite,
		runAttempt: Schema.Finite,
	}),
	mutableStruct({
		kind: Schema.Literal('run'),
		runId: Schema.Finite,
		repositoryId: Schema.optional(Schema.Never),
		runAttempt: Schema.optional(Schema.Never),
	}),
	mutableStruct({ kind: Schema.Literal('system'), component: Schema.Literals(systemComponents) }),
	mutableStruct({ kind: Schema.Literal('setup'), execution: Schema.String }),
	mutableStruct({ kind: Schema.Literal('setup-publishing') }),
	mutableStruct({ kind: Schema.Literal('merge'), login: Schema.String }),
	mutableStruct({ kind: Schema.Literal('notification'), destination: Schema.String }),
	mutableStruct({ kind: Schema.Literal('action-start'), repository: Schema.String, runId: Schema.Finite }),
]);
export type Actor = typeof actorSchema.Type;

export const auditActions = [
	'admin.reindex',
	'authenticator.remove',
	'cli.revoke',
	'cli.revoke-all',
	'credential.grant',
	'credential.replace',
	'credential.reveal',
	'execution.backfill',
	'execution.cancel',
	'execution.checks.rerun',
	'execution.checks.skip',
	'execution.prepare',
	'execution.prepare-set',
	'execution.prepared',
	'execution.publish',
	'execution.push',
	'execution.push.failed',
	'execution.quarantined',
	'execution.reconcile',
	'execution.redispatch',
	'execution.release',
	'execution.retry',
	'execution.start',
	'execution.start-set',
	'grant.revoke',
	'hooks.update',
	'inbox.dead',
	'notification.remove',
	'notification.save',
	'notification.subscribe',
	'notification.unsubscribe',
	'observe.dead',
	'package.unwatch',
	'package.watch',
	'repository.package-tags',
	'repository.setup',
	'repository.setup.edited',
	'repository.setup.failed',
	'repository.setup.migrated',
	'repository.setup.refreshed',
	'stream.gate.restore',
	'stream.gate.skip',
	'token.issued',
	'track.dead',
	'winget.failed',
	'winget.submit',
] as const;
export type AuditAction = (typeof auditActions)[number];

export interface RunAttempt {
	readonly repositoryId: number;
	readonly runId: number;
	readonly runAttempt: number;
}

const setupPublishingActor = 'beepboop:setup-publishing';

const systemLabels = {
	beepboop: 'Beepboop',
	winget: 'WinGet automation',
} as const satisfies Record<SystemComponent, string>;

function identifier(digits: string | undefined): number | undefined {
	const value = Number(digits);
	return digits !== undefined && Number.isSafeInteger(value) ? value : undefined;
}

function parseRun(value: string): Actor | undefined {
	const run = /^run:(?:([1-9][0-9]*):)?([1-9][0-9]*)(?::([1-9][0-9]*))?$/.exec(value);
	const runId = identifier(run?.[2]);
	if (runId === undefined) return undefined;
	if (run?.[1] === undefined && run?.[3] === undefined) return { kind: 'run', runId };
	const repositoryId = identifier(run?.[1]);
	const runAttempt = identifier(run?.[3]);
	return repositoryId === undefined || runAttempt === undefined
		? undefined
		: { kind: 'run', runId, repositoryId, runAttempt };
}

const actionStartPattern = new RegExp(`^github-actions:(${repositoryNameText})#([1-9][0-9]*)$`);

function parseActionStart(value: string): Actor | undefined {
	const start = actionStartPattern.exec(value);
	const runId = identifier(start?.[2]);
	return start?.[1] === undefined || runId === undefined
		? undefined
		: { kind: 'action-start', repository: start[1], runId };
}

export function parseActor(value: string): Actor {
	const run = parseRun(value) ?? parseActionStart(value);
	if (run) return run;
	const setup = /^setup:(.+)$/.exec(value)?.[1];
	if (setup) return { kind: 'setup', execution: setup };
	if (value === setupPublishingActor) return { kind: 'setup-publishing' };
	const login = /^merge:([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\[bot\])?)$/.exec(value)?.[1];
	if (login) return { kind: 'merge', login };
	const destination = /^notify:(.+)$/.exec(value)?.[1];
	if (destination) return { kind: 'notification', destination };
	const component = systemComponents.find(name => name === value);
	return component ? { kind: 'system', component } : { kind: 'admin', subject: value };
}

export function formatActor(actor: Actor): string {
	switch (actor.kind) {
		case 'admin':
			return actor.subject;
		case 'run':
			return actor.repositoryId === undefined
				? `run:${actor.runId}`
				: `run:${actor.repositoryId}:${actor.runId}:${actor.runAttempt}`;
		case 'system':
			return actor.component;
		case 'setup':
			return `setup:${actor.execution}`;
		case 'setup-publishing':
			return setupPublishingActor;
		case 'merge':
			return `merge:${actor.login}`;
		case 'notification':
			return `notify:${actor.destination}`;
		case 'action-start':
			return `github-actions:${actor.repository}#${actor.runId}`;
	}
}

export type AdminActor = Extract<Actor, { kind: 'admin' }>;
export const beepboopActor: Actor = { kind: 'system', component: 'beepboop' };
export const wingetActor: Actor = { kind: 'system', component: 'winget' };

export function runAttemptActor(run: RunAttempt): Actor {
	return { kind: 'run', runId: run.runId, repositoryId: run.repositoryId, runAttempt: run.runAttempt };
}

export function runActor(run: RunAttempt): string {
	return formatActor(runAttemptActor(run));
}

export function actorLabel(actor: Actor): string {
	switch (actor.kind) {
		case 'run':
		case 'action-start':
			return `Workflow run ${actor.runId}`;
		case 'system':
			return systemLabels[actor.component];
		case 'setup':
		case 'setup-publishing':
			return 'Beepboop setup';
		case 'merge':
			return `Setup PR merged by ${actor.login}`;
		case 'notification':
			return 'Notification delivery';
		case 'admin':
			return 'Administrator';
	}
}
