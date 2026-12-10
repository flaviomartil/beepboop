import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import {
	disabled,
	forwardInput,
	inputDefaults,
	literalBindings,
	matrixCombinations,
	staticGuard,
} from '@/discovery/domain/release-graph/bindings.ts';
import { callLimit, liveJobs, ownWorkflow, workflowDocuments } from '@/discovery/domain/release-graph/calls.ts';
import type { Job } from '@/discovery/domain/release-graph/workflows.ts';
import { buildJob } from '@/discovery/domain/release-graph/workflows.ts';
import type { Snapshot } from '@/domain/inventory.ts';

export interface PublishingJob {
	file: string;
	path: string;
	document: Record<string, unknown>;
	raw: Record<string, unknown>;
	job: Job;
	oidc: boolean;
	secret(name: string): string | undefined;
}

function bind(value: unknown, inputs: Record<string, string>, matrix: Record<string, string>): unknown {
	if (Array.isArray(value)) return value.map(entry => bind(entry, inputs, matrix));
	if (value !== null && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, bind(entry, inputs, matrix)]));
	}
	return forwardInput(value, inputs, matrix);
}

export type TraversalFailure =
	| { readonly kind: 'cycle-or-limit'; readonly trail: readonly string[] }
	| { readonly kind: 'missing'; readonly file: string }
	| { readonly kind: 'foreign'; readonly uses: string };

export function traversalFailureMessage(failure: TraversalFailure): string {
	switch (failure.kind) {
		case 'cycle-or-limit':
			return `Reusable workflow traversal cannot inspect ${failure.trail.join(' → ')} (cycle or limit).`;
		case 'missing':
			return `Reusable workflow ${failure.file} is missing from the inspected revision.`;
		case 'foreign':
			return `Cannot inspect reusable workflow ${failure.uses} from this repository revision.`;
	}
}

const secretReference = /^\s*\$\{\{\s*secrets(?:\.([\w]+)|\[['"]([\w]+)['"]\])\s*\}\}\s*$/;

export function cratesPublishingJobs(
	snapshot: Snapshot,
	root: string,
): { jobs: PublishingJob[]; failures: TraversalFailure[] } {
	const documents = new Map(workflowDocuments(Object.entries(snapshot.files)).map(doc => [doc.file, doc]));
	const jobs: PublishingJob[] = [], failures: TraversalFailure[] = [];
	let visits = 0;
	const visit = (
		file: string,
		inputs: Record<string, string>,
		secret: PublishingJob['secret'],
		ceiling: boolean,
		inherited: boolean,
		trail: string[],
	) => {
		if (++visits > callLimit || trail.includes(file)) {
			failures.push({ kind: 'cycle-or-limit', trail: [...trail, file] });
			return;
		}
		const entry = documents.get(file);
		if (!entry) {
			failures.push({ kind: 'missing', file });
			return;
		}
		const document = object(bind(entry.document, inputs, {}));
		for (const [id, original] of liveJobs(entry.document)) {
			const matrix = matrixCombinations(object(object(bind(original.strategy, inputs, {})).matrix));
			for (const assignment of matrix.length ? matrix : [{}]) {
				const executable = (value: Record<string, unknown>): Record<string, unknown> | undefined => {
					const condition = staticGuard(value.if, { inputs, matrix: assignment }) ?? value.if;
					if (disabled(condition) || condition === '' || condition === 0) return undefined;
					return { ...object(bind(value, inputs, assignment)), if: condition };
				};
				const raw = executable(original);
				if (!raw) continue;
				if (Array.isArray(original.steps)) {
					raw.steps = original.steps.flatMap(step => executable(object(step)) ?? []);
				}
				delete raw.strategy;
				const permissions = raw.permissions ?? document.permissions;
				const oidc = ceiling && (permissions === undefined
					? inherited
					: permissions === 'write-all' || object(permissions)['id-token'] === 'write');
				if (typeof raw.uses === 'string') {
					const target = ownWorkflow(raw.uses, snapshot.repository.name);
					if (!target || (target.ref && target.ref !== snapshot.sha)) {
						failures.push({ kind: 'foreign', uses: raw.uses });
						continue;
					}
					const callee = documents.get(target.file);
					const supplied = object(raw.with);
					const bindings = {
						...inputDefaults(object(object(callee?.document.on).workflow_call).inputs, Object.keys(supplied)),
						...literalBindings(supplied),
					};
					const secrets = new Map(
						Object.entries(object(raw.secrets)).map(([key, value]) => [key.toUpperCase(), value]),
					);
					const forwarded: PublishingJob['secret'] = raw.secrets === 'inherit' ? secret : name => {
						const value = secrets.get(name.toUpperCase());
						const match = typeof value === 'string' ? secretReference.exec(value) : null;
						const source = match?.[1] ?? match?.[2];
						return source ? secret(source) : undefined;
					};
					visit(target.file, bindings, forwarded, oidc, oidc, [...trail, file]);
					continue;
				}
				const job = buildJob(snapshot, entry.path, document, id, raw, inputs);
				if (job.effects.some(effect => effect.kind === 'publish' && effect.destination === 'crates-io')) {
					jobs.push({ file, path: [...trail, file, id].join(' / '), document, raw, job, oidc, secret });
				}
			}
		}
	};
	visit(root, {}, name => name.toUpperCase(), true, false, []);
	return { jobs, failures };
}
