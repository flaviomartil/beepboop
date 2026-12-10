import { Result } from 'effect';
import type { Document, Node, ParsedNode } from 'yaml';
import { isScalar, parseDocument, visit } from 'yaml';
import { record } from '@/domain/parsing/schema-result.ts';
import { DomainError, precondition } from '@/domain/problems/domain-error.ts';

const githubActionsInsertDirectiveKeyPattern = /^\$\{\{\s*insert\s*\}\}$/;

export function isGithubActionsInsertDirectiveKeyText(keyText: string): boolean {
	return githubActionsInsertDirectiveKeyPattern.test(keyText);
}
function isGithubActionsInsertDirectiveKey(key: unknown): boolean {
	return isScalar(key) && typeof key.value === 'string' && isGithubActionsInsertDirectiveKeyText(key.value);
}
export function repeatsGithubActionsInsertDirectiveKeys(node: Node): boolean {
	let repeated = false;
	visit(node, {
		Map(_, map) {
			if (map.items.filter(pair => isGithubActionsInsertDirectiveKey(pair.key)).length < 2) return undefined;
			repeated = true;
			return visit.BREAK;
		},
	});
	return repeated;
}
export function githubActionsMappingKeysAreDuplicates(existingKey: ParsedNode, candidateKey: ParsedNode): boolean {
	if (isGithubActionsInsertDirectiveKey(existingKey) && isGithubActionsInsertDirectiveKey(candidateKey)) return false;
	return existingKey === candidateKey
		|| (isScalar(existingKey) && isScalar(candidateKey) && existingKey.value === candidateKey.value);
}
export function yamlDocument(source: string): Document.Parsed {
	return parseDocument(source, { uniqueKeys: true });
}
export function githubActionsYamlDocument(source: string): Document.Parsed {
	return parseDocument(source, { uniqueKeys: githubActionsMappingKeysAreDuplicates });
}
function validDocument(document: Document.Parsed, message: string): Result.Result<Document.Parsed, DomainError> {
	return document.errors.length ? Result.fail(precondition(message)) : Result.succeed(document);
}
export function validYaml(source: string, message: string): Result.Result<Document.Parsed, DomainError> {
	return validDocument(yamlDocument(source), message);
}
export function yamlData(document: Document): unknown {
	if (document.errors.length) throw precondition('Invalid YAML');
	try {
		return document.toJS({ maxAliasCount: 100 });
	} catch (error) {
		if (
			error instanceof ReferenceError && (
				error.message.startsWith('Unresolved alias (the anchor must be set before the alias): ')
				|| error.message === 'Excessive alias count indicates a resource exhaustion attack'
			)
		) throw precondition(`Invalid YAML: ${error.message}`);
		throw error;
	}
}
function documentRecord(
	document: Result.Result<Document.Parsed, DomainError>,
): Result.Result<Record<string, unknown>, DomainError> {
	return document.pipe(
		Result.flatMap(valid => Result.try({
			try: () => Result.getOrElse(record(yamlData(valid)), () => ({})),
			catch: error => {
				if (error instanceof DomainError) return error;
				throw error;
			},
		})),
	);
}
export function yaml(source: string): Result.Result<Record<string, unknown>, DomainError> {
	return documentRecord(validYaml(source, 'Invalid YAML'));
}
export function githubActionsYaml(source: string): Result.Result<Record<string, unknown>, DomainError> {
	return documentRecord(validDocument(githubActionsYamlDocument(source), 'Invalid YAML'));
}
