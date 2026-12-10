import { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { invalid } from '@/domain/problems/domain-error.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { re2Pattern } from '@/domain/version-files.ts';
import { safeDecode, schemaIssues } from '@/kernel/schema/structs.ts';

export function requireRe2VersionFilePatterns(choices: SetupChoices | undefined): Effect.Effect<void, DomainError> {
	for (const [streamIndex, stream] of (choices?.streams ?? []).entries()) {
		for (const [ruleIndex, rule] of (stream.versionFiles ?? []).entries()) {
			if (!('pattern' in rule)) continue;
			const parsed = safeDecode(re2Pattern, rule.pattern);
			if (parsed.success) continue;
			const path = ['choices', 'streams', streamIndex, 'versionFiles', ruleIndex, 'pattern'];
			const reason = schemaIssues(parsed.error)[0]?.message ?? parsed.error.message;
			return Effect.fail(invalid(`${path.join('.')}: ${reason}`, path));
		}
	}
	return Effect.void;
}
