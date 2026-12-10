export const publishActionsPurpose = 'publish-actions';
export const tokenPurposes = [publishActionsPurpose] as const;
export type TokenPurpose = (typeof tokenPurposes)[number];
