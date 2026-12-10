import { env } from 'cloudflare:workers';
import { Data, Effect, Result, Schema } from 'effect';
import type { AutomationBindings, ParsedAutomationBindings } from '@/automation/service.ts';
import { ownerIdBinding } from '@/automation/service.ts';
import { describeVaultKeyringProblem, parseVaultKeyring } from '@/credentials/vault-keyring.ts';
import { mutableStruct, safeDecode, schemaIssues } from '@/kernel/schema/structs.ts';

export class ConfigurationError extends Data.TaggedError('ConfigurationError')<{ readonly message: string }> {}

const required = mutableStruct({
	OWNER_ID: ownerIdBinding,
	ADMIN_SUBJECT: Schema.String.check(Schema.isMinLength(1)),
	APPLICATION_ORIGIN: Schema.String.check(Schema.makeFilter(value => URL.canParse(value))),
	OPENAUTH_ISSUER: Schema.String.check(Schema.makeFilter(value => URL.canParse(value))),
	VAULT_ACTIVE_KEY: Schema.String.check(Schema.isMinLength(1)),
	VAULT_KEYS: Schema.String,
});

export function parseBindings<T extends AutomationBindings>(
	source: T,
): Effect.Effect<T & ParsedAutomationBindings, ConfigurationError> {
	const result = safeDecode(required, source);
	if (!result.success) {
		return Effect.fail(
			new ConfigurationError({
				message: `Worker configuration invalid: ${
					schemaIssues(result.error).map(issue => issue.path.join('.')).join(', ')
				}`,
			}),
		);
	}
	const vaultKeyring = parseVaultKeyring(source);
	return Result.isSuccess(vaultKeyring)
		? Effect.succeed({ ...source, vaultKeyring: vaultKeyring.success, ownerId: result.data.OWNER_ID })
		: Effect.fail(
			new ConfigurationError({
				message: `Worker configuration invalid: ${describeVaultKeyringProblem(vaultKeyring.failure)}`,
			}),
		);
}

/** Local sign-in must return to the local application, never production. */
export const bindings: Effect.Effect<ParsedAutomationBindings, ConfigurationError> = Effect.suspend(() =>
	parseBindings(env)
)
	.pipe(
		Effect.map(parsed =>
			import.meta.env.MODE === 'development' ? { ...parsed, APPLICATION_ORIGIN: 'http://localhost:4321' } : parsed
		),
	);
