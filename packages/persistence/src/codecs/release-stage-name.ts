import {
	previousObservedReleaseWorkflowName,
	previousOperationNames,
	previousReleaseStageName,
	renamedObservedReleaseWorkflow,
} from '@/domain/configuration/legacy-names.ts';
import {
	bindingWithRenamedReferences,
	configurationWithReleaseStageName,
	operationRenamesOfStream,
	publicationRenames,
	renamedPublicationNeeds,
	renamedReferences,
} from '@/domain/configuration/names.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { isRecord } from '@/kernel/collections/records.ts';

type Renames = Readonly<Record<string, string>>;

function renamedField(row: Record<string, unknown>, key: string, names: Renames): Record<string, unknown> {
	const field = row[key];
	return typeof field === 'string' && Object.hasOwn(names, field) ? { ...row, [key]: names[field] } : row;
}

function mapField(
	row: Record<string, unknown>,
	key: string,
	map: (value: unknown) => unknown,
): Record<string, unknown> {
	if (!Object.hasOwn(row, key)) return row;
	const mapped = map(row[key]);
	return mapped === row[key] ? row : { ...row, [key]: mapped };
}

function mapValues(value: unknown, map: (entry: unknown) => unknown): unknown {
	if (!isRecord(value)) return value;
	const changes = Object.entries(value).flatMap(([key, entry]) => {
		const mapped = map(entry);
		return mapped === entry ? [] : [[key, mapped]];
	});
	return changes.length ? { ...value, ...Object.fromEntries(changes) } : value;
}

function mapEntries(value: unknown, map: (entry: Record<string, unknown>) => unknown): unknown {
	return Array.isArray(value) ? value.map(entry => isRecord(entry) ? map(entry) : entry) : value;
}

function renamedPlan(value: unknown, operations: Renames): unknown {
	if (!isRecord(value)) return value;
	return mapField(value, 'operations', entries =>
		mapEntries(entries, entry => {
			const named = renamedField(entry, 'id', operations);
			const needed = mapField(named, 'needs', needs => renamedReferences(needs, operations));
			return mapField(
				needed,
				'inputs',
				inputs => mapEntries(inputs, input => renamedField(input, 'operation', operations)),
			);
		}));
}

function renamedExecution(execution: Record<string, unknown>, operations: Renames): Record<string, unknown> {
	const publications = publicationRenames(operations);
	const renamedPublications = (value: unknown) => mapEntries(value, entry => renamedField(entry, 'id', publications));
	const renamedOperation = renamedField(execution, 'operation', operations);
	return Object.fromEntries(
		Object.entries(renamedOperation).map(([field, value]) => {
			switch (field) {
				case 'workflow':
					return [field, bindingWithRenamedReferences(value, operations, publications)];
				case 'resolvedInputs':
					return [field, mapEntries(value, entry => renamedField(entry, 'operation', operations))];
				case 'publications':
					return [field, renamedPublications(value)];
				case 'discoveredPublicationIds':
					return [field, renamedReferences(value, publications)];
				case 'release':
					return [field, isRecord(value) ? mapField(value, 'publications', renamedPublications) : value];
				case 'releaseSet':
					return [
						field,
						isRecord(value)
							? mapField(
								mapField(value, 'required', ids => renamedReferences(ids, publications)),
								'mustPublish',
								ids => renamedReferences(ids, publications),
							)
							: value,
					];
				case 'managed':
				case 'preparation':
					return [field, isRecord(value) ? mapField(value, 'plan', plan => renamedPlan(plan, operations)) : value];
				case 'plan':
					return [field, renamedPlan(value, operations)];
				default:
					return [field, value];
			}
		}),
	);
}

function renamedSetupStream(stream: Record<string, unknown>): Record<string, unknown> {
	const workflows = [stream.observe, stream.operations].flatMap(list => Array.isArray(list) ? list : []);
	const names = new Set(
		workflows.flatMap(entry => isRecord(entry) && typeof entry.name === 'string' ? [entry.name] : []),
	);
	const operations = {
		...(names.has(previousReleaseStageName) ? {} : { [previousReleaseStageName]: releaseOperation }),
		...(names.has(previousObservedReleaseWorkflowName)
			? { [previousObservedReleaseWorkflowName]: renamedObservedReleaseWorkflow(name => names.has(name)) }
			: {}),
	};
	const publications = publicationRenames(operations);
	return Object.fromEntries(
		Object.entries(stream).map(([field, value]) => {
			if (field === previousReleaseStageName) return [releaseOperation, value];
			if (field === 'observe' || field === 'operations') {
				return [
					field,
					mapEntries(
						value,
						entry => bindingWithRenamedReferences(renamedField(entry, 'name', operations), operations, publications),
					),
				];
			}
			if (field === 'required' || field === 'mustPublish') return [field, renamedReferences(value, publications)];
			if (field === 'publicationNeeds' || field === 'needs') {
				return [field, renamedPublicationNeeds(value, publications)];
			}
			return [field, value];
		}),
	);
}

export function storedWithPreviousReleaseStageName(execution: unknown): boolean {
	const configuration = isRecord(execution) ? execution.configuration : undefined;
	const streams = isRecord(configuration) ? configuration.streams : undefined;
	return isRecord(streams)
		&& Object.values(streams).some(stream => isRecord(stream) && Object.hasOwn(stream, previousReleaseStageName));
}

export function storedDocumentWithReleaseStageName(document: unknown): unknown {
	if (!isRecord(document)) return document;
	if (isRecord(document.execution)) {
		return { ...document, execution: storedDocumentWithReleaseStageName(document.execution) };
	}
	if (isRecord(document.choices) && Array.isArray(document.choices.streams)) {
		const setup = {
			...document,
			choices: mapField(document.choices, 'streams', streams => mapEntries(streams, renamedSetupStream)),
		};
		return mapField(
			setup,
			'options',
			options =>
				mapEntries(
					options,
					entry => renamedField(entry, 'operation', { [previousReleaseStageName]: releaseOperation }),
				),
		);
	}
	const { configuration } = document;
	if (!isRecord(configuration) || !isRecord(configuration.streams)) return document;
	const streams = configuration.streams;
	const stream = typeof document.stream === 'string' && Object.hasOwn(streams, document.stream)
		? streams[document.stream]
		: undefined;
	const converted = isRecord(stream) ? renamedExecution(document, operationRenamesOfStream(stream)) : document;
	return { ...converted, configuration: configurationWithReleaseStageName(configuration, streams, undefined, true) };
}

function needsJobsKeysLeftBehindByReleaseStageRename(binding: Record<string, unknown>): boolean {
	const { needs, needsJobs } = binding;
	if (!Array.isArray(needs) || !isRecord(needsJobs)) return false;
	return Object.keys(needsJobs).some(needed => {
		const renamedOperation = previousOperationNames.get(needed);
		return renamedOperation !== undefined && !needs.includes(needed) && needs.includes(renamedOperation);
	});
}

function repairedNeedsJobs(binding: unknown): unknown {
	if (!isRecord(binding)) return binding;
	const { needsJobs } = binding;
	return isRecord(needsJobs) && needsJobsKeysLeftBehindByReleaseStageRename(binding)
		? {
			...binding,
			needsJobs: Object.fromEntries(
				Object.entries(needsJobs).map(([needed, jobs]) => [previousOperationNames.get(needed) ?? needed, jobs]),
			),
		}
		: binding;
}

function repairedRole(value: unknown): unknown {
	return isRecord(value) ? mapField(value, 'workflow', repairedNeedsJobs) : value;
}

function repairedStream(value: unknown): unknown {
	if (!isRecord(value)) return value;
	const withRoles = mapField(mapField(value, 'prepare', repairedRole), 'release', repairedRole);
	return mapField(withRoles, 'workflows', workflows => mapValues(workflows, repairedNeedsJobs));
}

export function storedDocumentWithNeedsJobsKeysRepairedAfterReleaseStageRename(value: unknown): unknown {
	if (!isRecord(value)) return value;
	const execution = mapField(value, 'workflow', repairedNeedsJobs);
	return mapField(execution, 'configuration', configuration =>
		isRecord(configuration)
			? mapField(configuration, 'streams', streams => mapValues(streams, repairedStream))
			: configuration);
}
