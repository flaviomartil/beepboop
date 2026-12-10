import { Schema } from 'effect';
import { versionLandingSchema } from '@/domain/setup-terms.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { looseStruct, mutableArray, mutableRecord, mutableStruct } from '@/kernel/schema/structs.ts';

export const preparationRouteKinds = ['workflow', 'manifests', 'files'] as const;
export const streamRelease = Schema.Union([
	mutableStruct({ kind: Schema.Literals(['observes', 'unpublishable', 'releases']), summary: Schema.String }),
	mutableStruct({
		kind: Schema.Literal('prepares'),
		summary: Schema.String,
		lands: versionLandingSchema,
		through: Schema.Literals(preparationRouteKinds),
	}),
]);
export type StreamRelease = Decoded<typeof streamRelease>;
const startableReleaseKinds: readonly StreamRelease['kind'][] = ['releases', 'prepares'];
export function startsReleases(release: StreamRelease | undefined): boolean {
	return startableReleaseKinds.some(kind => kind === release?.kind);
}

export const repositoryView = looseStruct({
	id: Schema.Finite,
	name: Schema.String,
	defaultBranch: Schema.String,
	sha: Schema.String,
	suspended: Schema.optional(Schema.Boolean),
	diagnostics: mutableArray(Schema.String),
	findings: Schema.optional(mutableArray(looseStruct({ severity: Schema.String, message: Schema.String }))),
	configuration: Schema.optional(looseStruct({ streams: mutableRecord(streamNameSchema, Schema.Unknown) })),
	releases: mutableRecord(streamNameSchema, streamRelease),
});
export type RepositoryView = Decoded<typeof repositoryView>;
