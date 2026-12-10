import { decodeEventV1, decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';

export const releaseRecordDecodersV1 = { decodeEvent: decodeEventV1, decodeExecution: decodeExecutionV1 };
