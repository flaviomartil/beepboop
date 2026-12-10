import { Effect, Result } from 'effect';
import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import { cargoJobPackages } from '@/discovery/domain/release-graph/graph.ts';
import { cratesPublishingJobs, traversalFailureMessage } from '@/discovery/domain/workflow-analysis/publishing-jobs.ts';
import { references, usedActions } from '@/discovery/domain/workflow-analysis/workflow-references.ts';
import type { GitHubActionsSettings } from '@/domain/github-actions-settings.ts';
import type { Inventory, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import type { PublishingCheck } from '@/domain/setup-plan.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { ioConcurrency } from '@/kernel/http/retry.ts';
import { cargoManager } from '@/publication/registries/cargo.ts';
import { trustedPublisher } from '@/publication/setup/crates.ts';

export interface PublishingAccess {
	request: Fetcher;
	newActionsSettingsReader: () => GitHubActionsSettings;
	cargoToken(file: string, secrets: string[]): Effect.Effect<string | undefined, DomainError>;
}

export function checkPublishing(
	snapshot: Snapshot,
	inventory: Inventory,
	choices: SetupChoices,
	access: PublishingAccess,
): Effect.Effect<PublishingCheck[]> {
	return Effect.gen(function*() {
		const checks: PublishingCheck[] = [];
		const packages = new Map(
			inventory.packages.filter(pkg => pkg.manager === 'cargo').map(pkg => [packageId(pkg), pkg]),
		);
		const files = new Map<string, Set<string>>();
		for (const stream of choices.streams) {
			for (const entry of stream.observe ?? []) {
				const ids = entry.publications.filter(id => packages.has(id));
				if (ids.length) files.set(entry.file, new Set([...(files.get(entry.file) ?? []), ...ids]));
			}
		}
		if (!files.size) return checks;
		const settings = access.newActionsSettingsReader();
		const versions = new Map(
			yield* Effect.forEach([...new Set([...files.values()].flatMap(ids => [...ids]))], id =>
				Effect.gen(function*() {
					const pkg = packages.get(id);
					if (!pkg) return [id, undefined] as const;
					return [id, yield* cargoManager.latest(pkg, access.request)] as const;
				}), { concurrency: ioConcurrency }),
		);
		for (const [file, ids] of files) {
			const add = (subject: string, status: PublishingCheck['status'], message: string) =>
				checks.push({ file, subject, status, message });

			for (const id of ids) {
				const pkg = packages.get(id), version = versions.get(id);
				if (!pkg || !version) continue;
				if (version._tag === 'Published') {
					add(pkg.name, 'passed', `crates.io contains ${pkg.name} (latest ${version.version}).`);
				} else if (version._tag === 'Missing') {
					add(
						pkg.name,
						'action-required',
						`crates.io returned 404 for ${pkg.name}. Publish its first version with a crates.io API token before using Trusted Publishing, then configure its trusted publisher.`,
					);
				} else {
					add(
						pkg.name,
						'failed',
						`crates.io lookup failed for ${pkg.name}: ${version.reason} (${version.url}). Run setup again after resolving the lookup failure.`,
					);
				}
			}
			const publishers = cratesPublishingJobs(snapshot, file);
			for (const failure of publishers.failures) add(file, 'failed', traversalFailureMessage(failure));
			for (const publisher of publishers.jobs) {
				const { job, raw, document } = publisher;
				const selected = cargoJobPackages(snapshot, inventory, publisher.file, job).filter(id => ids.has(id));
				if (!selected.length) continue;
				const subject = publisher.path;
				const configured = { env: document?.env, job: raw };
				const secretNames = references(configured, 'secrets').filter(name => name.toUpperCase() !== 'GITHUB_TOKEN');
				const declaredEnvironment = typeof raw.environment === 'string'
					? raw.environment
					: object(raw.environment).name;
				let environment = typeof declaredEnvironment === 'string' ? declaredEnvironment : undefined;
				const checked = yield* Effect.result(Effect.gen(function*() {
					if (typeof environment === 'string') {
						for (const name of references(environment, 'vars')) {
							const variable = yield* settings.findVariableInEnvironmentRepositoryOrOrganization(name);
							if (typeof variable?.value !== 'string') {
								return yield* precondition(`Environment variable vars.${name} is missing`);
							}
							environment = (environment ?? '').replace(
								new RegExp(`\\$\\{\\{\\s*vars\\.${name}\\s*\\}\\}`, 'g'),
								variable.value,
							);
						}
						if (environment?.includes('${{')) {
							return yield* precondition(
								'The publishing environment uses an expression that cannot be resolved during setup',
							);
						}
						if (!(yield* settings.environmentExists(environment ?? ''))) {
							return yield* precondition(`Publishing environment ${environment} does not exist`);
						}
					}
					for (const name of references(configured, 'vars')) {
						const variable = yield* settings.findVariableInEnvironmentRepositoryOrOrganization(
							name,
							typeof environment === 'string' ? environment : undefined,
						);
						add(
							subject,
							variable ? 'passed' : 'action-required',
							variable
								? `GitHub Actions variable ${name} is available.`
								: `GitHub Actions variable ${name} is missing; configure it before publishing.`,
						);
					}
					const effectiveSecrets = new Map<string, string>();
					for (const name of secretNames) {
						const source = publisher.secret(name);
						const local = source && environment
							? yield* settings.secretExistsInEnvironment(environment, name.toUpperCase())
							: false;
						const secret = local || (source ? yield* settings.secretExistsInRepositoryOrOrganization(source) : false);
						if (source) effectiveSecrets.set(name.toUpperCase(), local ? name.toUpperCase() : source);
						add(
							subject,
							secret ? 'passed' : 'action-required',
							secret
								? `GitHub Actions secret ${name} is available.`
								: `GitHub Actions secret ${name} is missing; configure it before publishing.`,
						);
					}
					const oidc = usedActions(snapshot, raw.steps).some(action =>
						/^rust-lang\/crates-io-auth-action@/.test(action)
					);
					if (!oidc) return;
					const allowed = publisher.oidc;
					add(
						subject,
						allowed ? 'passed' : 'action-required',
						allowed
							? 'The crates.io authentication action has id-token: write.'
							: 'The crates.io authentication action needs id-token: write on this job.',
					);
					const steps = Array.isArray(raw.steps) ? raw.steps.map(object) : [];
					const tokenSources = [document?.env, raw.env, ...steps.map(step => step.env)].flatMap(env =>
						Object.entries(object(env)).filter(([key]) => /^CARGO_REGISTR(?:Y_TOKEN|IES_CRATES_IO_TOKEN)$/.test(key))
							.map(([, value]) => value)
					);
					const published = selected.filter(id => versions.get(id)?._tag === 'Published');
					if (!published.length) return;
					const token = yield* access.cargoToken(
						file,
						references(tokenSources, 'secrets').flatMap(name => effectiveSecrets.get(name.toUpperCase()) ?? []),
					);
					for (const id of published) {
						const pkg = packages.get(id);
						if (!pkg) continue;
						const result = yield* trustedPublisher(
							access.request,
							pkg.name,
							snapshot.repository.name,
							file,
							typeof environment === 'string' ? environment : undefined,
							token,
						);
						add(`${subject} / ${pkg.name}`, result.status, result.message);
					}
				}));
				if (Result.isFailure(checked)) {
					add(
						subject,
						'failed',
						checked.failure.message.startsWith('GitHub App installation lacks')
							? checked.failure.message
							: `Publishing configuration check failed: ${checked.failure.message}.`,
					);
				}
			}
		}
		return checks;
	});
}
