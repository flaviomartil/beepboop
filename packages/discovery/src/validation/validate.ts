import { Result } from 'effect';
import { backfillRefusal, backfillRefusalMessage } from '@/domain/configuration/backfill.ts';
import type { Configuration, Stream } from '@/domain/configuration/schema.ts';
import { operationNamed, operations as operationsOf } from '@/domain/configuration/schema.ts';
import type { Inventory, Snapshot } from '@/domain/inventory.ts';
import { matchesPackage, parseIdentityUpgradingLegacyTypes, publishablePackages } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { Diagnostic, DiagnosticSubject } from '@/domain/problems/diagnostics.ts';
import { parseOperation, prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { streamEntries } from '@/domain/stream-name.ts';
import { tagPrefix } from '@/domain/version-tags.ts';
import { executionIdInput } from '@/domain/workflow-inputs.ts';
import { workflowPath } from '@/domain/workflow-path.ts';

function versioned(reference: string): boolean {
	if (!reference.startsWith('pkg:')) return false;
	const identity = parseIdentityUpgradingLegacyTypes(reference);
	return Result.isSuccess(identity) && identity.success.version !== undefined;
}

function releaseDispatches(stream: Stream): Set<string> {
	const operations = operationsOf(stream);
	const dispatched = new Set<string>();
	const visit = (name: string): void => {
		if (dispatched.has(name)) return;
		const binding = operationNamed(operations, name);
		if (!binding) return;
		dispatched.add(name);
		for (const dependency of binding.needs ?? []) visit(dependency);
	};
	visit(prepareOperation);
	visit(releaseOperation);
	for (const [name, binding] of operations) if (binding.each === 'package') visit(name);
	return dispatched;
}

export function validateAgainst(
	configuration: Configuration,
	inventory: Inventory,
	snapshot: Pick<Snapshot, 'paths'> & Partial<Pick<Snapshot, 'repository'>>,
): Diagnostic[] {
	const diagnostics: Diagnostic[] = [];
	const report = (
		severity: Diagnostic['severity'],
		code: Diagnostic['code'],
		subject: DiagnosticSubject,
		message: string,
	): void => {
		diagnostics.push({ code, severity, subject, message });
	};
	const paths = new Set(snapshot.paths);
	for (const [name, stream] of streamEntries(configuration.streams)) {
		const subject: DiagnosticSubject = { kind: 'stream', name };
		if (stream.prepare.strategy === 'workflow' && !stream.prepare.workflow) {
			report(
				'warning',
				'binding-missing',
				subject,
				`Stream ${name} uses the workflow preparation strategy without prepare.workflow`,
			);
		}
		const operations = [...operationsOf(stream)];
		const dispatched = releaseDispatches(stream);
		const references: [string, string][] = [
			...(stream.packages ?? []).map((reference): [string, string] => ['packages', reference]),
			...stream.mustPublish.map((reference): [string, string] => ['mustPublish', reference]),
			...operations.flatMap(([operation, binding]) =>
				(binding.publications ?? []).map((reference): [string, string] => [`${operation} publications`, reference])
			),
		];
		for (const [field, reference] of references) {
			if (versioned(reference)) {
				report(
					'warning',
					'versioned-reference',
					subject,
					`Stream ${name} ${field} names ${reference} with a version; package references are versionless`,
				);
			}
		}
		for (const reference of stream.packages ?? []) {
			if (!inventory.packages.some(pkg => matchesPackage(reference, pkg))) {
				report(
					'blocking',
					'unknown-reference',
					subject,
					`Stream ${name} packages names ${reference}, which discovery did not find`,
				);
			}
		}
		for (const reference of stream.companionModules ?? []) {
			const matches = inventory.packages.filter(pkg => matchesPackage(reference, pkg));
			if (!matches.length) {
				report(
					'blocking',
					'unknown-reference',
					subject,
					`Stream ${name} companionModules names ${reference}, which discovery did not find`,
				);
			} else if (!matches.some(pkg => pkg.manager === 'go' && tagPrefix(pkg.versionSource) !== undefined)) {
				report(
					'warning',
					'companion-module',
					subject,
					`Stream ${name} companionModules names ${reference}, which is not a Go module versioned by tags; no tag is pushed for it`,
				);
			} else if (matches.some(pkg => stream.packages?.some(entry => matchesPackage(entry, pkg)))) {
				report(
					'warning',
					'companion-module',
					subject,
					`Stream ${name} lists ${reference} in packages and companionModules; packages already pushes its tag`,
				);
			}
		}
		for (const reference of stream.packageTags ?? []) {
			const matched = inventory.packages.filter(pkg => matchesPackage(reference, pkg));
			if (!matched.length) {
				report(
					'blocking',
					'unknown-reference',
					subject,
					`Stream ${name} packageTags names ${reference}, which discovery did not find`,
				);
			} else if (!matched.some(publishable)) {
				report(
					'blocking',
					'package-tag',
					subject,
					`Stream ${name} packageTags names ${reference}, which does not publish to its public registry`,
				);
			} else if (
				stream.packages !== undefined
				&& !matched.some(pkg => stream.packages?.some(entry => matchesPackage(entry, pkg)))
			) {
				report(
					'blocking',
					'package-tag',
					subject,
					`Stream ${name} packageTags names ${reference}, which is not one of its packages`,
				);
			}
		}
		if (stream.packageTags?.length && stream.release.workflow?.refs?.phase !== 'version') {
			report(
				'warning',
				'package-tag',
				subject,
				`Stream ${name} pushes no version tag, so Beepboop creates no package tags for it`,
			);
		}
		for (const [operation, binding] of operations) {
			const at: DiagnosticSubject = { kind: 'binding', stream: name, operation };
			const severity = binding.backfill || dispatched.has(operation) ? 'blocking' : 'warning';
			if (!paths.has(workflowPath(binding.file))) {
				report(
					severity,
					'binding-missing',
					at,
					`Stream ${name} ${operation} uses ${workflowPath(binding.file)}, which does not exist`,
				);
				continue;
			}
			const typed = parseOperation(operation);
			const refusal = binding.backfill && typed !== undefined
				&& backfillRefusal(typed, binding, snapshot.repository?.defaultBranch);
			if (refusal) {
				report(
					'blocking',
					'binding-not-dispatchable',
					at,
					`Stream ${name} ${operation}: ${backfillRefusalMessage(refusal)}`,
				);
			}
			if (binding.mode === 'observe') continue;
			const workflow = inventory.workflows.find(candidate => candidate.file === binding.file);
			if (
				workflow
				&& (!workflow.events.includes('workflow_dispatch')
					|| !workflow.dispatchInputs.includes(executionIdInput))
			) {
				report(
					severity,
					'binding-not-dispatchable',
					at,
					`Stream ${name} ${operation}: ${binding.file} needs a workflow_dispatch trigger with a ${executionIdInput} input`,
				);
			}
			if (binding.ref?.includes('*')) {
				report(
					severity,
					'wildcard-ref',
					at,
					`Stream ${name} ${operation} dispatches ${binding.ref}; dispatch needs an exact ref`,
				);
			}
			if (workflow && binding.each === 'package' && !workflow.dispatchInputs.includes('package')) {
				report(
					'blocking',
					'each-package-input',
					at,
					`Stream ${name} ${operation} runs once per package; ${binding.file} needs a package input`,
				);
			}
		}
		for (const rule of stream.versionFiles ?? []) {
			if (!paths.has(rule.path)) {
				report(
					'blocking',
					'version-file-missing',
					{ kind: 'file', path: rule.path },
					`Stream ${name} edits ${rule.path}, which does not exist`,
				);
			}
		}
		const selected = publishablePackages(inventory.packages, stream.packages);
		const declared = operations.flatMap(([operation, binding]) => [
			...(binding.publications ?? []),
			...(binding.refs ? [`refs:${operation}`] : []),
		]);
		const implicit = operations.some(([operation, binding]) => operation === releaseOperation && !binding.publications);
		const same = (left: string, right: string): boolean =>
			left === right
			|| inventory.packages.some(pkg => matchesPackage(left, pkg) && matchesPackage(right, pkg));
		for (const reference of stream.mustPublish) {
			const grouped = stream.versionScope === 'per-package' && selected.some(pkg => matchesPackage(reference, pkg));
			if (!implicit && !grouped && !declared.some(entry => same(entry, reference))) {
				report(
					'warning',
					'required-uncovered',
					subject,
					`Stream ${name} requires ${reference}; no operation lists it under publications`,
				);
			}
		}
	}
	return diagnostics;
}
