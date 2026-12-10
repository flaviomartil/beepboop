import { Schema } from 'effect';
import { actorSchema, formatActor, parseActor } from '@/domain/audit.ts';
import { mapped } from '@/kernel/schema/structs.ts';

export const actorText = mapped(Schema.String, actorSchema, value => parseActor(value), formatActor);

export const storedActor = Schema.Union([actorSchema, actorText]);
