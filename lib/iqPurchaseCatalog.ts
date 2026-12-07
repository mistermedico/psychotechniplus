export const IQ_TEST_IDS = ['logic', 'sequences', 'spatial'] as const;
export type IQTestId = typeof IQ_TEST_IDS[number];

export const IQ_PRODUCT_IDS: Record<IQTestId, string> = {
  logic: 'com.psychotechniplus.iq.logic',
  sequences: 'com.psychotechniplus.iq.sequences',
  spatial: 'com.psychotechniplus.iq.spatial',
};
export const IQ_ENTITLEMENT_IDS: Record<IQTestId, string> = {
  logic: 'iq_logic', sequences: 'iq_sequences', spatial: 'iq_spatial',
};
export interface IQStoreProduct {
  testId: IQTestId;
  productIdentifier: string;
  price: number;
  priceString: string;
  currencyCode: string;
}
export interface VerifiedPurchaseEntitlements {
  userId: string;
  isPremium: boolean;
  // Native IQ verification has no authority to overwrite legacy/manual premium.
  premiumVerified?: boolean;
  ownedTests: IQTestId[];
  purchasableTests: IQTestId[];
  blockedTests?: IQTestId[];
}
export function isIQTestId(value: unknown): value is IQTestId {
  return typeof value === 'string' && (IQ_TEST_IDS as readonly string[]).includes(value);
}
