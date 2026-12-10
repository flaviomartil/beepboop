import { flag } from '@kjanat/dreamcli';
import { Schema } from 'effect';
import { streamNameSchema } from '@/domain/stream-name.ts';

export const streamNameFlag = flag.custom(Schema.toStandardSchemaV1(streamNameSchema));
