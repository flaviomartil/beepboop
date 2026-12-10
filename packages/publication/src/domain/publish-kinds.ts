export const publishKinds = ['new', 'update'] as const;
export type PublishKind = (typeof publishKinds)[number];
