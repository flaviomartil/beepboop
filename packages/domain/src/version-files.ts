import { Result, Schema } from 'effect';
import { RE2JS, RE2JSSyntaxException } from 're2js';
import { maximumTextVersionPatternLength, versionFileRulesWithPattern } from '@/domain/version-file-rules.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';

function compiledTextVersionPattern(pattern: string) {
	return Result.try({
		try: () => {
			if (pattern.length > maximumTextVersionPatternLength) {
				throw new SyntaxError(`Text version pattern exceeds ${maximumTextVersionPatternLength} characters`);
			}
			return RE2JS.compile(RE2JS.translateRegExp(pattern), RE2JS.MULTILINE);
		},
		catch: error => {
			if (error instanceof SyntaxError || error instanceof RE2JSSyntaxException) return error;
			throw error;
		},
	});
}

export const re2Pattern = Schema.String.check(Schema.isMinLength(1)).check(
	Schema.makeFilter<string>(pattern =>
		Result.match(compiledTextVersionPattern(pattern), {
			onSuccess: () => true,
			onFailure: error => `Expected an RE2-compatible regular expression: ${error.message}`,
		})
	),
).pipe(Schema.brand('Re2Pattern'));
export type Re2Pattern = typeof re2Pattern.Type;

export function textVersionPattern(pattern: Re2Pattern) {
	return compiledTextVersionPattern(pattern);
}

export const versionFileSchema = versionFileRulesWithPattern(re2Pattern);
export type VersionFile = Decoded<typeof versionFileSchema>;
