import { Cause, Effect, Schema } from 'effect';
import type { Route } from '@/contract/routes.ts';
import { routes } from '@/contract/routes.ts';
import type { Tone } from '@/contract/views.ts';
import { releaseSetRequest, tones } from '@/contract/views.ts';
import type { RepositoryWorkflowChoices } from '@/contract/workflow-choices.ts';
import { repositoryWorkflowChoices } from '@/contract/workflow-choices.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { versionInput } from '@/domain/version-request.ts';
import { awaitWith } from '@/kernel/errors/refusal.ts';
import type { Contract, Decoded, Encoded } from '@/kernel/schema/structs.ts';
import {
	looseStruct,
	mutableArray,
	mutableRecord,
	mutableStruct,
	numberFromInput,
	safeDecode,
} from '@/kernel/schema/structs.ts';
import { sectionPages } from '@/server/sections.ts';
import { api, elevatedApi } from '@/ui/browser/api.ts';
import { chooseChecks } from '@/ui/browser/checks.ts';
import {
	element,
	FieldError,
	field,
	find,
	findAll,
	listen,
	node,
	Refused,
	refuse,
	report,
	selectField,
	show,
	showError,
	watchValidity,
} from '@/ui/browser/dom.ts';
import { rememberFolds } from '@/ui/browser/folds.ts';
import { gates } from '@/ui/browser/gates.ts';
import { pollChanges } from '@/ui/browser/polling.ts';
import { submitRelease } from '@/ui/browser/release.ts';
import type { FormStrings } from '@/ui/browser/route-request-from-form-strings.ts';
import { decodeRouteRequestFromFormStrings } from '@/ui/browser/route-request-from-form-strings.ts';
import { canApplySetup, setup } from '@/ui/browser/setup.ts';

const credentialDescriptor = looseStruct({
	id: Schema.String,
	type: Schema.String,
	transports: Schema.optional(mutableArray(Schema.String)),
});
const extensions = looseStruct({ appid: Schema.optional(Schema.String), credProps: Schema.optional(Schema.Boolean) });
const requirement = Schema.Literals(['discouraged', 'preferred', 'required']);
const requestOptions: Schema.Codec<PublicKeyCredentialRequestOptionsJSON, unknown> = looseStruct({
	allowCredentials: Schema.optional(mutableArray(credentialDescriptor)),
	challenge: Schema.String,
	extensions: Schema.optional(extensions),
	hints: Schema.optional(mutableArray(Schema.String)),
	rpId: Schema.optional(Schema.String),
	timeout: Schema.optional(Schema.Finite),
	userVerification: Schema.optional(Schema.String),
});
const creationOptions: Schema.Codec<PublicKeyCredentialCreationOptionsJSON, unknown> = looseStruct({
	attestation: Schema.optional(Schema.String),
	authenticatorSelection: Schema.optional(looseStruct({
		authenticatorAttachment: Schema.optional(Schema.Literals(['cross-platform', 'platform'])),
		requireResidentKey: Schema.optional(Schema.Boolean),
		residentKey: Schema.optional(requirement),
		userVerification: Schema.optional(requirement),
	})),
	challenge: Schema.String,
	excludeCredentials: Schema.optional(mutableArray(credentialDescriptor)),
	extensions: Schema.optional(extensions),
	hints: Schema.optional(mutableArray(Schema.String)),
	pubKeyCredParams: mutableArray(looseStruct({ alg: Schema.Finite, type: Schema.Literal('public-key') })),
	rp: looseStruct({ id: Schema.optional(Schema.String), name: Schema.String }),
	timeout: Schema.optional(Schema.Finite),
	user: looseStruct({ displayName: Schema.String, id: Schema.String, name: Schema.String }),
});
function storedVersions(form: HTMLFormElement): Effect.Effect<Record<string, number>, Refused> {
	return dataset(mutableRecord(Schema.String, Schema.Finite), form.dataset.versions, '{}');
}
function overwriteConfirmed(form: HTMLFormElement, alias: string, versions: Record<string, number>): boolean {
	const version = versions[alias];
	if (version === undefined || form.dataset.confirmed === 'true') {
		delete form.dataset.confirmed;
		form.querySelector('[data-overwrite]')?.remove();
		return true;
	}
	form.querySelector('[data-overwrite]')?.remove();
	const panel = document.createElement('div');
	panel.dataset.overwrite = '';
	panel.className = 'confirm';
	panel.setAttribute('role', 'alertdialog');
	panel.append(node('p', `Overwrite credential ${alias} (version ${version})?`));
	const cancel = node('button', 'Cancel');
	cancel.type = 'button';
	const overwrite = node('button', 'Overwrite');
	overwrite.type = 'button';
	overwrite.className = 'danger';
	cancel.addEventListener('click', () => panel.remove());
	overwrite.addEventListener('click', () => {
		form.dataset.confirmed = 'true';
		panel.remove();
		form.requestSubmit();
	});
	panel.append(cancel, overwrite);
	form.append(panel);
	cancel.focus();
	return false;
}
const revealTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

const releaseTarget = mutableStruct({ repositoryId: numberFromInput.check(Schema.isInt()), stream: streamNameSchema });
function decoded<S extends Contract>(schema: S, value: unknown, message: string): Effect.Effect<Decoded<S>, Refused> {
	const parsed = safeDecode(schema, value);
	return parsed.success ? Effect.succeed(parsed.data) : refuse(message);
}
function dataset<S extends Contract>(schema: S, source: string | undefined, fallback: string) {
	const malformed = 'The dashboard sent malformed form data.';
	return Effect.try({
		try: (): unknown => JSON.parse(source ?? fallback),
		catch: () => new Refused({ message: malformed }),
	}).pipe(Effect.flatMap(value => decoded(schema, value, malformed)));
}
function repositoryChoices(form: HTMLFormElement): Effect.Effect<RepositoryWorkflowChoices[], Refused> {
	return dataset(mutableArray(repositoryWorkflowChoices), form.dataset.repositories, '[]');
}
function fields(form: HTMLFormElement): Record<string, string> {
	const submitted: Record<string, string> = Object.fromEntries(
		[...new FormData(form)].filter((entry): entry is [string, string] =>
			typeof entry[1] === 'string' && entry[1] !== ''
		),
	);
	for (const checkbox of findAll(form, 'input[type="checkbox"][name][value="true"]', HTMLInputElement)) {
		if (!checkbox.checked && submitted[checkbox.name] === undefined) submitted[checkbox.name] = 'false';
	}
	return submitted;
}
const browser = awaitWith(message => new Refused({ message }));
function routeRequestFromFormOrRefusal<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	strings: FormStrings,
	message: string,
): Effect.Effect<Encoded<Q>, Refused> {
	return decodeRouteRequestFromFormStrings(route, strings).pipe(Effect.mapError(() => new Refused({ message })));
}
function elevated(form: HTMLFormElement) {
	return Effect.gen(function*() {
		show('Touch your enrolled authenticator to approve this action.', form);
		const challenge = yield* api(routes.authenticatorsOptions, { kind: 'authenticate' });
		const options = yield* decoded(requestOptions, challenge.options, 'The server sent invalid security-key options.');
		const credential = yield* browser(() =>
			navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })
		);
		if (!(credential instanceof PublicKeyCredential)) return yield* refuse('Authenticator verification cancelled.');
		const { proof } = yield* api(routes.authenticatorsVerify, { id: challenge.id, response: credential.toJSON() });
		if (!proof) return yield* refuse('The server returned no security-key proof.');
		return proof;
	});
}
function clearRevealed() {
	for (const [output, timer] of revealTimers) {
		clearTimeout(timer);
		output.textContent = '';
	}
	revealTimers.clear();
}
window.addEventListener('pagehide', clearRevealed);
document.addEventListener('visibilitychange', () => {
	if (document.hidden) clearRevealed();
});
function toneOf(value: string | undefined): Tone {
	return tones.find(tone => tone === value) ?? 'neutral';
}
function showTone(badge: HTMLElement, tone: Tone): void {
	badge.dataset.tone = tone;
}
function inspecting(form: HTMLFormElement, name: string): () => void {
	const card = form.closest('article');
	if (!card) return () => {};
	if (form.querySelector('input[type="hidden"][name="repository"]')) {
		const badge = find(card, 'summary .badge', HTMLElement);
		const previous = { label: badge?.textContent ?? '', tone: toneOf(badge?.dataset.tone) };
		card.classList.add('busy');
		if (badge) {
			badge.textContent = 'Inspecting…';
			showTone(badge, 'active');
		}
		return () => {
			card.classList.remove('busy');
			if (badge) {
				badge.textContent = previous.label;
				showTone(badge, previous.tone);
			}
		};
	}
	const placeholder = node('article', '');
	placeholder.className = 'busy';
	const heading = node('div', '');
	heading.className = 'section-heading';
	const badge = node('span', 'Inspecting…');
	badge.className = 'badge';
	showTone(badge, 'active');
	heading.append(node('h2', name), badge);
	placeholder.append(heading);
	card.after(placeholder);
	return () => placeholder.remove();
}
function selectedWorkflow(form: HTMLFormElement) {
	return Effect.gen(function*() {
		const repositoryId = yield* field(form, 'repositoryId'), workflowField = yield* field(form, 'workflow');
		const repository = (yield* repositoryChoices(form)).find(r => String(r.id) === repositoryId.value);
		const workflow = repository?.workflows.find((_, index) => String(index) === workflowField.value);
		if (!workflow) {
			return yield* new FieldError({
				message: 'Choose a repository and workflow.',
				fields: [repositoryId, workflowField],
			});
		}
		return workflow;
	});
}
function each<E>(selector: string, setup: (form: HTMLFormElement) => Effect.Effect<void, E>): void {
	for (const form of findAll(document, selector, HTMLFormElement)) Effect.runSync(report(setup(form)));
}
const wingetPlans = new WeakMap<HTMLFormElement, { digest: string }>();
each('form[data-action="winget-submit"]', form =>
	Effect.gen(function*() {
		const submit = yield* element(form, 'button[value="submit"]', HTMLButtonElement);
		const repositoryId = yield* field(form, 'repositoryId');
		const release = yield* selectField(form, 'releaseId');
		let revision = 0;
		listen(form, 'change', event =>
			Effect.gen(function*() {
				wingetPlans.delete(form);
				submit.disabled = true;
				form.querySelector('.plan-result')?.replaceChildren();
				if (event.target !== repositoryId) return;
				const current = ++revision;
				release.disabled = true;
				release.replaceChildren(new Option('Loading releases…', ''));
				if (!repositoryId.value) {
					release.replaceChildren(new Option('Choose a repository first', ''));
					return;
				}
				yield* routeRequestFromFormOrRefusal(
					routes.wingetReleases,
					{ repositoryId: repositoryId.value },
					'Choose a repository.',
				).pipe(
					Effect.flatMap(request => api(routes.wingetReleases, request)),
					Effect.matchCause({
						onSuccess: rows => {
							if (revision !== current) return;
							release.replaceChildren(new Option(rows.length ? 'Choose a release' : 'No eligible stable releases', ''));
							for (const row of rows) release.add(new Option(`${row.name} (${row.tag})`, String(row.id)));
							release.disabled = !rows.length;
						},
						onFailure: cause => {
							if (revision !== current) return;
							release.replaceChildren(new Option('Unable to load releases', ''));
							showError(Cause.squash(cause), form);
						},
					}),
				);
			}), form);
	}));
each('form[data-action="grant-save"]', form =>
	Effect.gen(function*() {
		const repositories = yield* repositoryChoices(form);
		const repository = yield* field(form, 'repositoryId'), workflow = yield* selectField(form, 'workflow');
		const delivery = yield* selectField(form, 'delivery'), alias = yield* field(form, 'alias');
		const secretName = yield* field(form, 'secretName'), environment = yield* field(form, 'environment');
		const updateScope = () => {
			const scope = find(form, '.workflow-scope', HTMLElement);
			const selected = workflow.value === ''
				? undefined
				: repositories.find(r => String(r.id) === repository.value)?.workflows.find((_, index) =>
					String(index) === workflow.value
				);
			if (scope) {
				scope.replaceChildren();
				if (selected) {
					const details = node('dl', '');
					details.className = 'metadata-grid';
					const rows: [string, string][] = [
						['Stream', selected.stream],
						['Operation', selected.operation],
						['Workflow', selected.file],
						['Allowed ref', selected.ref],
					];
					for (const [label, value] of rows) {
						const entry = node('div', '');
						entry.append(node('dt', label), node('dd', value));
						details.append(entry);
					}
					scope.append(details);
				} else scope.textContent = 'Choose a repository and workflow.';
			}
			const runtime = delivery.options[0];
			if (runtime) runtime.disabled = !!selected && !selected.credentials.includes(alias.value);
			const help = find(form, '.delivery-help', HTMLElement);
			if (help) {
				help.textContent = selected && !selected.credentials.includes(alias.value)
					? 'Runtime retrieval is unavailable until this name is added to this release stream’s credentials list in .github/beepboop.json. You can choose GitHub delivery instead.'
					: 'Runtime retrieval uses the credentials Action. GitHub delivery is copied separately after saving the grant.';
			}
		};
		repository.addEventListener('change', () => {
			const selected = repositories.find(r => String(r.id) === repository.value);
			workflow.replaceChildren(new Option('Choose a workflow', ''));
			selected?.workflows.forEach((w, index) => {
				workflow.add(new Option(`${w.stream} / ${w.operation} (${w.file})`, String(index)));
			});
			workflow.disabled = !selected;
			updateScope();
		});
		workflow.addEventListener('change', updateScope);
		delivery.addEventListener('change', () => {
			const label = find(form, '[data-secret-name]', HTMLElement);
			if (label) label.hidden = delivery.value === 'runtime';
			secretName.disabled = delivery.value === 'runtime';
			secretName.required = delivery.value !== 'runtime';
			environment.required = delivery.value === 'environment';
			updateScope();
		});
	}));
each(
	'form[data-action="release-prepare"],form[data-action="release-set"]',
	form =>
		Effect.sync(() =>
			listen(form, 'change', () =>
				Effect.gen(function*() {
					const mode = form.elements.namedItem('versionMode');
					if (!(mode instanceof HTMLSelectElement)) return;
					for (const hidden of findAll(form, '[data-explicit]', HTMLElement)) {
						hidden.hidden = mode.value !== 'explicit';
					}
					for (const hidden of findAll(form, '[data-prerelease]', HTMLElement)) {
						hidden.hidden = mode.value !== 'prerelease';
					}
					(yield* field(form, 'version')).required = mode.value === 'explicit';
				}), form)
		),
);
each('form[data-action="publish"]', form =>
	Effect.gen(function*() {
		const status = find(form, '.approval-status', HTMLElement);
		const approve = find(form, 'button', HTMLButtonElement);
		const id = (yield* field(form, 'id')).value;
		const force = yield* field(form, 'force');
		const automatic = form.dataset.automatic === 'true';
		const override = () => {
			force.value = 'true';
			if (!approve) return;
			approve.textContent = `${automatic ? 'Publish now' : approve.textContent?.trim() ?? 'Publish'} anyway`;
			approve.hidden = false;
		};
		yield* Effect.forkDetach(
			api(routes.executionsApprovalReadiness, { id }).pipe(
				Effect.matchCause({
					onSuccess: ({ problems, blocked }) => {
						status?.replaceChildren(
							...(blocked.length ? blocked : problems.length ? problems : ['Signature verified and checks passed.'])
								.map(
									text => node('li', text),
								),
						);
						if (blocked.length) {
							if (approve) approve.hidden = true;
						} else if (problems.length) override();
					},
					onFailure: cause => {
						const error = Cause.squash(cause);
						status?.replaceChildren(
							node('li', error instanceof Error ? error.message : 'Could not check this commit.'),
						);
						override();
					},
				}),
				Effect.ensuring(Effect.sync(() => {
					if (approve) approve.disabled = false;
				})),
			),
		);
	}));
const repositorySelection = find(document, '.selection select[name="repository"]', HTMLSelectElement);
repositorySelection?.addEventListener('change', () => {
	location.assign(`${sectionPages.releases.path}?repository=${encodeURIComponent(repositorySelection.value)}`);
});

rememberFolds(document, () => sessionStorage);
for (const details of findAll(document, 'details[data-gates]', HTMLDetailsElement)) {
	Effect.runFork(report(gates(details)));
}
const executionsLatest = find(document, '[data-executions-latest]', HTMLElement);
const executionsPolling = mutableStruct({ rendered: numberFromInput });
if (executionsLatest) {
	const polling = safeDecode(executionsPolling, { rendered: executionsLatest.dataset.executionsLatest });
	const filter = routeRequestFromFormOrRefusal(
		routes.executionsList,
		{ repository: executionsLatest.dataset.executionsRepository },
		'The dashboard sent a malformed execution filter.',
	);
	if (polling.success) {
		pollChanges({
			rendered: polling.data.rendered,
			load: signal =>
				Effect.runPromise(
					filter.pipe(
						Effect.flatMap(request => api(routes.executionsList, request)),
						Effect.map(executions => Math.max(0, ...executions.map(execution => execution.updatedAt))),
					),
					{ signal },
				),
			changed: () => location.reload(),
		});
	}
}

const reload = Effect.sync(() => location.reload());
function navigate(url: string) {
	return Effect.sync(() => location.assign(url));
}

function submitted(form: HTMLFormElement, action: string | undefined, clicked: string, data: Record<string, string>) {
	return Effect.gen(function*() {
		if (action === 'setup') {
			yield* setup(form, clicked);
		} else if (action === 'winget-refresh') {
			yield* api(routes.wingetRefresh, {});
			yield* reload;
		} else if (action === 'winget-retry') {
			yield* api(
				routes.wingetSubmit,
				yield* routeRequestFromFormOrRefusal(routes.wingetSubmit, data, 'The WinGet retry form is incomplete.'),
			);
			yield* reload;
		} else if (action === 'winget-submit') {
			const selection = yield* routeRequestFromFormOrRefusal(
				routes.wingetPreview,
				data,
				'Choose a repository and a release.',
			);
			if (clicked === 'preview') {
				const plan = yield* api(routes.wingetPreview, selection);
				if (
					(yield* field(form, 'repositoryId')).value !== data.repositoryId
					|| (yield* field(form, 'releaseId')).value !== data.releaseId
				) return yield* refuse('Selection changed; preview again.');
				wingetPlans.set(form, plan);
				const result = form.querySelector('.plan-result');
				if (!result) return yield* refuse('Missing WinGet preview');
				result.replaceChildren(
					node('h3', 'Review the WinGet submission'),
					node('p', `Source commit: ${plan.sourceSha}`),
				);
				for (const [path, content] of Object.entries(plan.files)) {
					const detail = node('details', '');
					detail.append(node('summary', path), node('pre', content));
					result.append(detail);
				}
				const submit = find(form, 'button[value="submit"]', HTMLButtonElement);
				if (!submit) return yield* refuse('Missing WinGet submit button');
				submit.disabled = submit.dataset.submitReady !== 'true';
				show('Review the manifests, then submit. Microsoft controls acceptance and merging.', form);
			} else {
				const plan = wingetPlans.get(form);
				if (!plan) return yield* refuse('Preview the release before submitting.');
				yield* api(routes.wingetSubmit, { ...selection, digest: plan.digest });
				yield* reload;
			}
		} else if (action === 'release-prepare' || action === 'release-set') {
			const common = yield* decoded(releaseTarget, data, 'Choose a repository and a release stream.');
			const chosen = findAll(form, 'fieldset[data-group]', HTMLFieldSetElement).filter(group => {
				const selected = group.querySelector('input[type=checkbox]');
				return selected instanceof HTMLInputElement && selected.checked;
			});
			const entries = yield* Effect.forEach(chosen, group =>
				Effect.gen(function*() {
					const versionField = yield* field(form, `version-${group.dataset.group}`);
					return {
						group: {
							id: group.dataset.group,
							packages: yield* dataset(mutableArray(Schema.String), group.dataset.packages, '[]'),
							version: versionField.value,
						},
						versionField,
					};
				}));
			const groups = entries.map(entry => entry.group);
			const operations = findAll(form, 'select[data-operation]', HTMLSelectElement).filter(select => select.value)
				.map(select => ({ id: select.dataset.operation, group: select.value }));
			if (action === 'release-set' && !groups.length) {
				return yield* new FieldError({
					message: 'Select at least one package group.',
					fields: findAll(form, 'fieldset[data-group] input[type=checkbox]', HTMLInputElement),
				});
			}
			const unversioned = entries.filter(entry => !entry.group.version);
			if (action === 'release-set' && unversioned.length) {
				return yield* new FieldError({
					message: 'Enter a version for each selected group.',
					fields: unversioned.map(entry => entry.versionField),
				});
			}
			let execution: { id: string };
			if (action === 'release-set') {
				const plan = yield* decoded(releaseSetRequest, { groups, operations }, 'The release set is not complete.');
				const request = { ...common, plan };
				const reviewed = yield* api(routes.releasesPlanSet, request);
				execution = yield* api(routes.releasesPrepareSet, {
					...request,
					sourceSha: reviewed.sourceSha,
					planId: reviewed.planId,
				});
			} else {
				const version = yield* decoded(
					versionInput,
					data.versionMode === 'explicit'
						? data.version
						: data.versionMode === 'prerelease'
						? { bump: 'prerelease', base: data.base, identifier: data.identifier }
						: { bump: data.versionMode },
					'Choose a version or a bump.',
				);
				execution = yield* submitRelease({ ...common, version });
			}
			yield* navigate(`${sectionPages.executions.path}#${encodeURIComponent(execution.id)}`);
		} else if (action === 'discover') {
			const request = yield* routeRequestFromFormOrRefusal(
				routes.repositoriesDiscover,
				data,
				'Enter a repository as owner/name.',
			);
			show(`Inspecting ${request.repository}…`, form);
			const undo = inspecting(form, request.repository);
			const repository = yield* api(routes.repositoriesDiscover, request).pipe(
				Effect.onError(() => Effect.sync(undo)),
			);
			yield* navigate(`${sectionPages.repositories.path}?repository=${encodeURIComponent(repository.name)}`);
		} else if (action === 'checks') {
			const { id } = yield* routeRequestFromFormOrRefusal(
				routes.executionsCancel,
				data,
				'The dashboard sent no execution ID.',
			);
			yield* chooseChecks(id, clicked);
			yield* reload;
		} else if (action === 'cancel') {
			yield* api(
				routes.executionsCancel,
				yield* routeRequestFromFormOrRefusal(routes.executionsCancel, data, 'The dashboard sent no execution ID.'),
			);
			yield* reload;
		} else if (action === 'publish' || action === 'recover') {
			if (action === 'publish') {
				yield* api(
					routes.executionsPublish,
					yield* routeRequestFromFormOrRefusal(
						routes.executionsPublish,
						data,
						'The dashboard sent no execution ID or commit.',
					),
				);
			} else {
				yield* api(
					routes.executionsRecover,
					yield* routeRequestFromFormOrRefusal(routes.executionsRecover, data, 'Choose a recovery action.'),
				);
			}
			yield* reload;
		} else if (action === 'start-set') {
			yield* api(
				routes.releasesStartSet,
				yield* routeRequestFromFormOrRefusal(
					routes.releasesStartSet,
					data,
					'The dashboard sent no release set or commit.',
				),
			);
			yield* navigate(sectionPages.executions.path);
		} else if (action === 'secret-save') {
			const versions = yield* storedVersions(form);
			const request = yield* routeRequestFromFormOrRefusal(
				routes.credentialsReplace,
				data,
				'Enter a credential name and a value.',
			);
			if (!overwriteConfirmed(form, request.alias, versions)) return;
			const valueField = yield* field(form, 'value');
			yield* elevatedApi(routes.credentialsReplace, proof => ({
				alias: request.alias,
				value: request.value,
				proof,
				expectedVersion: versions[request.alias] ?? null,
			}), elevated(form));
			valueField.value = '';
			yield* reload;
		} else if (action === 'secret-reveal') {
			clearRevealed();
			const { alias } = yield* routeRequestFromFormOrRefusal(
				routes.credentialsReveal,
				data,
				'The dashboard sent no credential name.',
			);
			const result = yield* elevatedApi(
				routes.credentialsReveal,
				proof => ({ alias, proof }),
				elevated(form),
			);
			const output = find(form, '.revealed', HTMLElement);
			if (output) {
				output.textContent = result.value;
				revealTimers.set(
					output,
					setTimeout(() => {
						output.textContent = '';
						revealTimers.delete(output);
					}, 30_000),
				);
			}
			show('Value shown for 30 seconds. It also clears when you leave this page.', form);
		} else if (action === 'secret-sync') {
			const { alias } = yield* routeRequestFromFormOrRefusal(
				routes.credentialsDeliverSecrets,
				data,
				'The dashboard sent no credential name.',
			);
			const results = yield* elevatedApi(
				routes.credentialsDeliverSecrets,
				proof => ({ alias, proof }),
				elevated(form),
			);
			const failed = results.filter(r => r.state !== 'succeeded').length;
			show(
				failed
					? `${failed} destination(s) failed. Refresh to see which grants need another copy.`
					: `Latest value copied to ${results.length} GitHub destination(s). Refresh to update their status.`,
				form,
			);
		} else if (action === 'grant-save') {
			const selected = yield* selectedWorkflow(form);
			const { selection } = yield* routeRequestFromFormOrRefusal(routes.credentialsGrant, {
				selection: {
					alias: data.alias,
					repositoryId: data.repositoryId,
					stream: selected.stream,
					operation: selected.operation,
					delivery: data.delivery,
					environment: data.environment,
					secretName: data.secretName,
				},
			}, 'Choose a credential alias, a delivery and a workflow.');
			if (selection.delivery === 'runtime' && !selected.credentials.includes(selection.alias)) {
				return yield* new FieldError({
					message: 'Add this name to the stream’s credentials list before choosing runtime delivery.',
					fields: [yield* field(form, 'delivery')],
				});
			}
			yield* elevatedApi(routes.credentialsGrant, proof => ({ selection, proof }), elevated(form));
			yield* reload;
		} else if (action === 'grant-revoke') {
			if (
				form.dataset.delivery !== 'runtime'
				&& !confirm(
					'Revoke this grant? The value already copied to GitHub will remain there. Delete that GitHub secret separately to remove it.',
				)
			) return;
			const { grantId } = yield* routeRequestFromFormOrRefusal(
				routes.grantsRevoke,
				data,
				'The dashboard sent no grant ID.',
			);
			yield* elevatedApi(routes.grantsRevoke, proof => ({ grantId, proof }), elevated(form));
			yield* reload;
		} else if (action === 'package-add' || action === 'package-remove') {
			const route = action === 'package-add' ? routes.watchedPackagesAdd : routes.watchedPackagesRemove;
			yield* api(route, yield* routeRequestFromFormOrRefusal(route, data, 'Choose npm or JSR and a package name.'));
			yield* reload;
		} else if (action === 'package-subscription') {
			yield* api(
				routes.notificationsSubscription,
				yield* routeRequestFromFormOrRefusal(
					routes.notificationsSubscription,
					data,
					'Choose a destination and a package.',
				),
			);
			yield* reload;
		} else if (action === 'notification-save') {
			yield* api(
				routes.notificationsSave,
				yield* routeRequestFromFormOrRefusal(routes.notificationsSave, {
					destination: {
						id: data.id,
						name: data.name,
						kind: data.kind,
						credential: data.credential,
						subscribeNew: data.subscribeNew,
						enabled: data.enabled,
					},
				}, 'Enter a name, a destination type and a credential.'),
			);
			yield* reload;
		} else if (action === 'notification-remove') {
			if (!confirm('Remove this destination? Its package subscriptions are removed too.')) return;
			yield* api(
				routes.notificationsRemove,
				yield* routeRequestFromFormOrRefusal(
					routes.notificationsRemove,
					data,
					'The dashboard sent no destination ID.',
				),
			);
			yield* reload;
		} else if (action === 'key-enroll') {
			const proof = form.dataset.first === 'true' ? undefined : yield* elevated(form);
			const challenge = yield* api(routes.authenticatorsOptions, { kind: 'register', label: data.label, proof });
			show('Touch the authenticator you want to enroll.', form);
			const options = yield* decoded(creationOptions, challenge.options, 'The server sent invalid enrollment options.');
			const credential = yield* browser(() =>
				navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })
			);
			if (!(credential instanceof PublicKeyCredential)) return yield* refuse('Authenticator enrollment cancelled.');
			yield* api(routes.authenticatorsVerify, { id: challenge.id, response: credential.toJSON() });
			yield* reload;
		} else if (action === 'cli-revoke' || action === 'cli-revoke-all') {
			if (action === 'cli-revoke') {
				yield* api(
					routes.cliSessionsRevoke,
					yield* routeRequestFromFormOrRefusal(routes.cliSessionsRevoke, data, 'The dashboard sent no session ID.'),
				);
			} else yield* api(routes.cliSessionsRevokeAll, {});
			yield* reload;
		} else if (action === 'key-remove') {
			const { id } = yield* routeRequestFromFormOrRefusal(
				routes.authenticatorsRemove,
				data,
				'The dashboard sent no authenticator ID.',
			);
			yield* elevatedApi(routes.authenticatorsRemove, proof => ({ id, proof }), elevated(form));
			yield* reload;
		}
	});
}

each('form[data-action]', form =>
	Effect.sync(() => {
		watchValidity(form);
		form.addEventListener('submit', event => {
			event.preventDefault();
			const action = form.dataset.action;
			const data = fields(form);
			const submitter = event.submitter;
			const button = submitter instanceof HTMLButtonElement ? submitter : form.querySelector('button');
			if (!button || form.dataset.busy === 'true') return;
			const clicked = button.value;
			form.dataset.busy = 'true';
			button.disabled = true;
			Effect.runFork(
				report(submitted(form, action, clicked, data), form).pipe(
					Effect.ensuring(Effect.sync(() => {
						form.dataset.busy = 'false';
						button.disabled = action === 'setup' && clicked === 'apply' && !canApplySetup(form);
					})),
				),
			);
		});
	}));
