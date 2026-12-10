import { Schema } from 'effect';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { decodeSync, looseStruct } from '@/kernel/schema/structs.ts';

const hostEnvironmentSchema = looseStruct({
	GITHUB_OUTPUT: Schema.optional(Schema.String),
	GITHUB_ACTIONS: Schema.optional(Schema.String),
});
export type HostEnvironment = Decoded<typeof hostEnvironmentSchema>;

export function hostEnvironment(
	environment: Readonly<Record<string, string | undefined>> = process.env,
): HostEnvironment {
	return decodeSync(hostEnvironmentSchema, environment);
}
export function inGitHubActions(environment: HostEnvironment = hostEnvironment()): boolean {
	return environment.GITHUB_ACTIONS === 'true';
}
