import { Schema } from 'effect';
import { reportableManagerNames } from '@/domain/catalog.ts';
import { outcomes } from '@/domain/publication-outcomes.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';
import { timestamp } from '@/kernel/schema/timestamp.ts';

const nonEmpty = Schema.String.check(Schema.isMinLength(1));
const positiveInteger = Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThan(0));
const reportedPublicationFields = {
	id: nonEmpty,
	manager: Schema.Literals(reportableManagerNames).annotate({ message: 'Invalid publication' }),
	name: nonEmpty,
	version: nonEmpty,
	required: Schema.optional(Schema.Boolean),
	digest: Schema.optional(nonEmpty),
	url: Schema.optional(nonEmpty),
	distTag: Schema.optional(nonEmpty),
	channel: Schema.optional(nonEmpty),
};

export const reportedPublicationSchema = Schema.Union([
	mutableStruct({
		...reportedPublicationFields,
		outcome: Schema.Literals(outcomes).annotate({ message: 'Invalid publication' }),
	}),
	mutableStruct({ ...reportedPublicationFields, outcome: Schema.Literal('rate-limited'), retryAfter: timestamp }),
]);
export type ReportedPublication = Decoded<typeof reportedPublicationSchema>;

export const reportedArtifactSchema = mutableStruct({
	id: positiveInteger,
	runId: positiveInteger,
	name: nonEmpty,
	digest: nonEmpty,
	expiresAt: nonEmpty,
});
