export const outcomes = ['pending', 'succeeded', 'failed', 'cancelled', 'uncertain', 'skipped'] as const;
export type Outcome = (typeof outcomes)[number];
