import { Effect, Result } from 'effect';
import { routes } from '@/contract/routes.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { configurableStarts } from '@/domain/release-start.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import {
	actionReleaseKind,
	emptySetupStream,
	setupChoicesReadableCodec,
	setupStream,
	unusedAddedSetupStreamName,
} from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import type { VersionScope } from '@/domain/setup-terms.ts';
import {
	alwaysStarted,
	companionModulesSentence,
	publicationNeedsSentence,
	publishWhenQuestion,
	publishWhenSentences,
	publishWhens,
	startFromEffect,
	startFromSentences,
	versionLandings,
	versionLandsQuestion,
	versionLandsSentences,
	versionPrMergeQuestion,
	versionPrMergeSentences,
	versionPrMerges,
	versionScopeQuestion,
	versionScopeSentences,
	versionScopes,
} from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { encodeSync, safeDecode } from '@/kernel/schema/structs.ts';
import type { StreamField } from '@/setup/editing/fields.ts';
import { jsonFields, streamEditors, streamFields } from '@/setup/editing/fields.ts';
import {
	chosenMerge,
	chosenPublishWhen,
	chosenVersionLanding,
	packageCandidates,
	versionScopeChoicesFor,
} from '@/setup/editing/rules.ts';
import { api } from '@/ui/browser/api.ts';
import { feedbackFor, find, Refused, refuse, show } from '@/ui/browser/dom.ts';
import { element, hint, issueText, jsonEditor, label, select, text, workflow } from '@/ui/browser/setup-fields.ts';

const streamHelp: Record<StreamField, string> = {
	name: '',
	packages: '',
	mustPublish: '',
	versionScope: '',
	publishWhen: '',
	startFrom: '',
	versionLands: '',
	versionPrMerge: '',
	actionRelease: '',
	observe: '',
	prepare: '',
	release: '',
	versionSource: 'Read versions from tags, for example {"kind": "tags", "prefix": "v"}.',
	versionFiles: 'Other files that carry the version, each with a path, a format and a key.',
	companionModules: companionModulesSentence,
	publicationNeeds: `${publicationNeedsSentence}.`,
	operations: 'Workflows that run after other operations, each with a name, file, needs and publications.',
};

const sessions = new WeakMap<
	HTMLFormElement,
	{ plan: SetupPlan; choices: () => Result.Result<SetupChoices, Refused>; reviewed?: string; takeOver?: string }
>();
function editor(form: HTMLFormElement, plan: SetupPlan) {
	form.replaceChildren();
	form.append(
		element('h3', 'Set up releases'),
		element(
			'p',
			'Select the packages, review how they are published, then preview the PR. Nothing is published during setup.',
		),
	);
	const streams = element('div');
	form.append(streams);
	const readers: (() => Result.Result<SetupChoices['streams'][number] | undefined, Refused>)[] = [];
	const advanced = element('details');
	advanced.append(element('summary', 'Advanced settings'));
	const revision = text(advanced, 'Actions revision override (optional)', plan.choices.actionsRevision ?? '');
	revision.dataset.field = 'actionsRevision';
	hint(
		advanced,
		'Normally leave this empty. Generated workflows use the current compatible v1 Actions release. Override it only when deliberately testing another revision.',
	);
	const streamNames: StreamName[] = [];
	const add = (value: SetupChoices['streams'][number]) => {
		streamNames.push(value.name);
		const box = element('fieldset');
		box.append(
			element(
				'legend',
				value.name === defaultStreamName && plan.choices.streams.length === 1
					? 'Packages to release'
					: `Release stream: ${value.name}`,
			),
		);
		const enabled = element('input');
		enabled.type = 'checkbox';
		enabled.checked = true;
		if (plan.choices.streams.length > 1 || readers.length > 0) label(box, 'Include this release stream', enabled);
		const body = element('fieldset');
		body.className = 'setup-group-body';
		box.append(body);
		const selected = packageCandidates(plan).map(pkg => {
			const input = element('input');
			input.type = 'checkbox';
			input.checked = value.packages.includes(pkg.id);
			label(body, `${pkg.name} (${pkg.manifest})`, input);
			return { input, pkg };
		});
		body.dataset.field = 'packages mustPublish';
		const distributionChoice: [string, string] = [
			'distribution',
			'Publish generated files on version refs; keep the default branch source-only',
		];
		const action = plan.actionReleaseOffer
			? select(body, 'GitHub Action release refs', [
				['', 'Keep the current release setup'],
				['source', 'Immutable patch GitHub Releases and mutable major/minor refs'],
				...(plan.actionReleaseOffer.files.length ? [distributionChoice] : []),
			], value.actionRelease?.kind ?? '')
			: undefined;
		if (action) action.dataset.field = 'actionRelease';
		const distributionFiles = action
			? text(
				body,
				'Distribution files (comma-separated; review entry points and add every runtime asset, chunk and license)',
				value.actionRelease?.kind === 'distribution'
					? value.actionRelease.files.join(', ')
					: plan.actionReleaseOffer?.files.join(', ') ?? '',
			)
			: undefined;
		if (action) {
			hint(
				body,
				`Detected ${
					plan.actionReleaseOffer?.manifests.join(', ')
				}. Enable immutable Releases in repository settings before publishing. Review build commands and tool setup for generated files; publication requires permission to update the default branch with an ours merge.`,
			);
		}
		const observing = element('input');
		observing.dataset.field = 'observe';
		observing.type = 'checkbox';
		observing.checked = !!value.observe?.length;
		observing.disabled = !value.observe?.length;
		label(
			body,
			`Keep ${
				value.observe?.map(entry => entry.file).join(', ') || 'observed workflows'
			} with their own triggers; Beepboop observes their runs and publications`,
			observing,
		).hidden = !value.observe?.length;
		const groupAdvanced = element('details');
		groupAdvanced.append(element('summary', 'Versioning and stream settings'));
		const name = text(groupAdvanced, 'Release stream name', value.name);
		name.dataset.field = 'name';
		name.required = true;
		name.pattern = '[a-z][a-z0-9\\-]{0,63}';
		hint(groupAdvanced, 'A release stream is a set of packages released together. Most repositories only need one.');
		const scope = (entry: VersionScope): [string, string] => [entry, `${entry}: ${versionScopeSentences[entry]}`];
		const versionScope = select(
			groupAdvanced,
			`versionScope: ${versionScopeQuestion}`,
			versionScopeChoicesFor(value.versionScope).map(scope),
			value.versionScope,
		);
		versionScope.dataset.field = 'versionScope';
		hint(groupAdvanced, 'Choose the actual version when preparing a release. Setup does not change package versions.');
		const releasing = element('fieldset');
		releasing.append(element('legend', 'How a release starts and publishes'));
		const starts = configurableStarts.map(channel => {
			const input = element('input');
			input.type = 'checkbox';
			input.value = channel;
			input.dataset.field = 'startFrom';
			input.checked = value.startFrom?.includes(channel) ?? false;
			label(releasing, `startFrom ${channel}: ${startFromSentences[channel].replaceAll('`', '')}`, input);
			return { channel, input };
		});
		hint(releasing, `${startFromEffect} ${alwaysStarted.replaceAll('`', '')}`);
		const versionLands = select(releasing, `versionLands: ${versionLandsQuestion}`, [
			['', 'Choose'],
			...versionLandings.map((entry): [string, string] => [entry, `${entry}: ${versionLandsSentences[entry]}`]),
		], value.versionLands ?? '');
		versionLands.dataset.field = 'versionLands';
		const merging = select(
			releasing,
			`versionPrMerge: ${versionPrMergeQuestion}`,
			versionPrMerges.map((
				entry,
			): [string, string] => [entry, `${entry}: ${versionPrMergeSentences[entry].replaceAll('`', '')}`]),
			value.versionPrMerge ?? 'manual',
		);
		merging.dataset.field = 'versionPrMerge';
		const publishWhen = select(releasing, `publishWhen: ${publishWhenQuestion}`, [
			['', 'Choose'],
			...publishWhens.map((entry): [string, string] => [
				entry,
				`${entry}: ${publishWhenSentences[entry].replaceAll('`', '')}`,
			]),
		], value.publishWhen ?? '');
		publishWhen.dataset.field = 'publishWhen';
		body.append(releasing);
		const advancedFields = jsonFields(streamFields, streamEditors).map(field =>
			[field, jsonEditor(groupAdvanced, field, value[field], streamHelp[field])] as const
		);
		const selection = () => ({
			name: name.value,
			actionRelease: safeDecode(actionReleaseKind, action?.value).data,
			packages: selected.filter(entry => entry.input.checked).map(entry => entry.pkg),
		});
		const published = () => {
			const chosen = selection();
			const observed = observing.checked ? value.observe ?? [] : [];
			return {
				...chosen,
				packages: chosen.packages.filter(pkg => !observed.some(entry => entry.publications.includes(pkg.id))),
			};
		};
		const publishing = workflow(body, 'release', plan, published, value.release);
		const preparing = workflow(body, 'prepare', plan, selection, value.prepare, publishing);
		action?.addEventListener('change', () => {
			publishing.refresh();
			preparing.refresh();
		});
		publishing.onChange = () => preparing.refresh();
		for (const { input } of selected) {
			input.addEventListener('change', () => {
				publishing.refresh();
				preparing.refresh();
			});
		}
		name.addEventListener('input', () => {
			publishing.refresh();
			preparing.refresh();
		});
		const kept = (role: string | undefined) =>
			!observing.checked || role === prepareOperation && !!value.prepare
			|| role === releaseOperation && !!value.release;
		const pickers = () => [...body.querySelectorAll<HTMLFieldSetElement>('fieldset[data-workflow-role]')];
		const showPickers = () => {
			for (const picker of pickers()) {
				picker.hidden = !kept(picker.dataset.workflowRole);
				picker.disabled = !kept(picker.dataset.workflowRole);
			}
		};
		observing.addEventListener('change', () => {
			showPickers();
			publishing.refresh();
			preparing.refresh();
		});
		showPickers();
		body.append(groupAdvanced);
		enabled.addEventListener('change', () => {
			body.disabled = !enabled.checked;
		});
		streams.append(box);
		readers.push(() =>
			Result.gen(function*() {
				if (!enabled.checked) return undefined;
				const ticked = selection().packages.map(pkg => pkg.id);
				const packages = [
					...value.packages.filter(id => ticked.includes(id)),
					...ticked.filter(id => !value.packages.includes(id)),
				];
				const scoped = versionScopes.find(entry => entry === versionScope.value) ?? 'one-for-stream';
				const publishWhenChosen = chosenPublishWhen(publishWhen.value);
				const landing = chosenVersionLanding(versionLands.value);
				const merge = chosenMerge(merging.value, value.versionPrMerge);
				const started = starts.filter(entry => entry.input.checked).map(entry => entry.channel);
				const extra: Record<string, unknown> = {
					...(action?.value === 'source'
						? { actionRelease: { kind: 'source' } }
						: action?.value === 'distribution'
						? {
							actionRelease: {
								kind: 'distribution',
								files: distributionFiles?.value.split(',').map(file => file.trim()).filter(Boolean),
							},
						}
						: {}),
					...(publishWhenChosen ? { publishWhen: publishWhenChosen } : {}),
					...(landing ? { versionLands: landing } : {}),
					...(merge ? { versionPrMerge: merge } : {}),
					...(started.length || value.startFrom ? { startFrom: started } : {}),
				};
				for (const [field, editor] of advancedFields) {
					const entered = yield* editor.read();
					if (entered !== undefined) extra[field] = entered;
				}
				const checked = (stream: Record<string, unknown>) => {
					const parsed = safeDecode(setupStream, { ...extra, ...stream });
					return parsed.success
						? Result.succeed(parsed.data)
						: Result.fail(new Refused({ message: `${name.value}: ${issueText(parsed.error)}` }));
				};
				const watched = (observed: NonNullable<typeof value.observe>) =>
					observed.map(entry => ({
						...entry,
						publications: entry.publications.filter(id =>
							packages.includes(id) || !selected.some(offered => offered.pkg.id === id)
						),
					}));
				const observed = observing.checked && value.observe?.length ? value.observe : undefined;
				if (observed && !value.release) {
					const unchecked = observed.every(entry => entry.publications.length === 0);
					const unobserved = packages.filter(id =>
						!observed.some(entry => entry.publications.includes(id)) && !(unchecked && value.packages.includes(id))
					);
					if (unobserved.length) {
						return yield* Result.fail(
							new Refused({
								message: `${unobserved.join(', ')} ${
									unobserved.length === 1 ? 'is' : 'are'
								} not published by the observed workflows. Deselect ${
									unobserved.length === 1 ? 'it' : 'them'
								} or clear the observation option.`,
							}),
						);
					}
				}
				if (!observed && !packages.length && !action?.value) {
					return yield* Result.fail(new Refused({ message: 'Select at least one package to release.' }));
				}
				const prepare = kept('prepare') ? yield* preparing.read() : undefined;
				const releaseWorkflow = kept('release') ? yield* publishing.read() : undefined;
				return yield* checked({
					name: name.value,
					packages,
					mustPublish: observed
						? [
							...value.mustPublish.filter(id => packages.includes(id)),
							...packages.filter(id => !value.packages.includes(id) && !value.mustPublish.includes(id)),
						]
						: packages,
					versionScope: scoped,
					...(prepare ? { prepare } : {}),
					...(releaseWorkflow ? { release: releaseWorkflow } : {}),
					...(observed ? { observe: watched(observed) } : {}),
				});
			})
		);
	};
	plan.choices.streams.forEach(add);
	const addButton = element('button', 'Add another release stream');
	addButton.type = 'button';
	addButton.addEventListener('click', () => {
		add(emptySetupStream(unusedAddedSetupStreamName(streamNames)));
		invalidate();
	});
	advanced.append(addButton);
	form.append(advanced);
	const preview = element('button', 'Preview release setup');
	preview.value = 'preview';
	const apply = element('button', 'Open setup PR');
	apply.value = 'apply';
	apply.disabled = true;
	const takeOver = element('button', 'Replace edited setup branch');
	takeOver.value = 'takeover';
	takeOver.hidden = true;
	const result = element('div');
	result.className = 'setup-result';
	result.setAttribute('aria-live', 'polite');
	form.append(preview, apply, takeOver, result);
	feedbackFor(form);
	const choices = (): Result.Result<SetupChoices, Refused> =>
		Result.all(readers.map(read => read())).pipe(Result.map(streams => ({
			streams: streams.filter((stream): stream is NonNullable<typeof stream> => stream !== undefined),
			...(revision.value ? { actionsRevision: revision.value } : {}),
		})));
	sessions.set(form, { plan, choices });
	function invalidate() {
		const session = sessions.get(form);
		if (session) {
			delete session.reviewed;
			delete session.takeOver;
		}
		apply.disabled = true;
		takeOver.hidden = true;
		if (result.childNodes.length) {
			result.replaceChildren(element('p', 'Your choices changed. Preview again to review the updated workflow.'));
		}
	}
	form.addEventListener('input', invalidate);
	form.addEventListener('change', invalidate);
}
function review(form: HTMLFormElement, plan: SetupPlan) {
	const result = form.querySelector('.setup-result');
	if (!result) return;
	result.replaceChildren(element('h3', 'Review setup changes'), element('p', `Inspected commit: ${plan.sourceSha}`));
	for (const message of [...plan.blockers, ...plan.notes]) {
		const paragraph = element('p');
		let start = 0;
		for (const match of message.matchAll(/https:\/\/github\.com\/apps\/[a-z0-9-]+/g)) {
			paragraph.append(message.slice(start, match.index));
			const link = element('a', 'GitHub App');
			link.href = match[0];
			paragraph.append(link);
			start = match.index + match[0].length;
		}
		paragraph.append(message.slice(start));
		result.append(paragraph);
	}
	if (plan.prior) {
		const link = element(
			'a',
			plan.prior.superseded ? 'Previous setup proposal — superseded by current configuration' : 'Existing setup PR',
		);
		link.href = plan.prior.url;
		result.append(link);
	}
	for (const edit of plan.edits) {
		const details = element('details');
		details.append(
			element('summary', edit.path),
			element('h4', 'Current'),
			element('pre', edit.before),
			element('h4', 'Proposed'),
			element('pre', edit.after),
		);
		result.append(details);
	}
	if (!plan.edits.length) result.append(element('p', 'No file changes needed.'));
	const apply = find(form, 'button[value="apply"]', HTMLButtonElement);
	if (apply) apply.disabled = !!plan.blockers.length || !plan.edits.length;
	const takeOver = find(form, 'button[value="takeover"]', HTMLButtonElement);
	if (takeOver) takeOver.hidden = !takeOverAllowed(plan);
	if (plan.branchConflict) {
		result.append(
			element('p', 'Taking over force-pushes this proposal and deletes the other commits on the setup branch.'),
		);
	}
}
function takeOverAllowed(plan: SetupPlan): boolean {
	return plan.branchConflict && plan.blockers.length === 1 && plan.edits.length > 0;
}
export function setup(form: HTMLFormElement, action: string) {
	return Effect.gen(function*() {
		const repository = form.dataset.repository;
		if (!repository) return yield* refuse('Repository missing');
		const session = sessions.get(form);
		if (!session) {
			const plan = yield* api(routes.setupPreview, { repository });
			editor(form, plan);
			const apply = find(form, 'button[value="apply"]', HTMLButtonElement);
			if (apply) apply.disabled = true;
			return;
		}
		const choices = encodeSync(setupChoicesReadableCodec, yield* Effect.fromResult(session.choices()));
		const identity = JSON.stringify(choices);
		if (action !== 'apply' && action !== 'takeover') {
			delete session.reviewed;
			const plan = yield* api(routes.setupPreview, { repository, choices });
			session.plan = plan;
			if (!plan.blockers.length) session.reviewed = identity;
			if (takeOverAllowed(plan)) session.takeOver = identity;
			review(form, plan);
			return;
		}
		const takingOver = action === 'takeover';
		if ((takingOver ? session.takeOver : session.reviewed) !== identity) {
			return yield* refuse('Preview these choices again before applying.');
		}
		const { planId, sourceSha, setupHead } = session.plan;
		const result = yield* api(routes.setupApply, {
			repository,
			choices,
			planId,
			sourceSha,
			setupHead,
			...(takingOver ? { takeOver: true } : {}),
		});
		delete session.reviewed;
		delete session.takeOver;
		const output = form.querySelector('.setup-result');
		if (output) {
			const link = element('a', 'Review setup pull request');
			link.href = result.url;
			output.replaceChildren(link);
		}
		show('Setup PR ready for review. Merge it yourself, then refresh inspection.', form);
	});
}

export function canApplySetup(form: HTMLFormElement): boolean {
	return !!sessions.get(form)?.reviewed;
}
