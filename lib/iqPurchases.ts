import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { initializePurchases, canSyncPremiumWithPurchases, withVerifiedPurchaseIdentity } from './purchases';
import { supabase } from './supabase';
import { hasAppleIQStore, setAppleIQOwner, fetchAppleIQProducts, refreshAppleIQEntitlements, purchaseAppleIQTest, restoreAppleIQTests } from './appleIQStore';
import { IQ_PRODUCT_IDS, IQ_TEST_IDS, isIQTestId, type IQTestId, type IQStoreProduct, type VerifiedPurchaseEntitlements } from './iqPurchaseCatalog';

function requireStore() {
  if (!canSyncPremiumWithPurchases()) throw new Error('הרכישה זמינה באפליקציה כאשר חנות הרכישות מחוברת.');
}
async function verifySession(userId: string): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user || session.user.id !== userId || session.user.is_anonymous) {
    throw new Error('יש להתחבר לחשבון כדי לרכוש או לשחזר מבחן.');
  }
}
export async function verifyPurchaseIdentity(userId: string): Promise<void> {
  await verifySession(userId);
  if (hasAppleIQStore()) {
    await setAppleIQOwner(userId);
    await verifySession(userId);
    return;
  }
  requireStore();
  await initializePurchases(userId);
  if (await Purchases.getAppUserID() !== userId) throw new Error('זהות חשבון הרכישות השתנתה. נסה שוב.');
}
export async function fetchIQProducts(): Promise<Partial<Record<IQTestId, IQStoreProduct>>> {
  if (hasAppleIQStore()) return fetchAppleIQProducts();
  requireStore();
  await initializePurchases();
  const products = await Purchases.getProducts(Object.values(IQ_PRODUCT_IDS), Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  const result: Partial<Record<IQTestId, IQStoreProduct>> = {};
  for (const testId of IQ_TEST_IDS) {
    const found = products.filter(product => product.identifier === IQ_PRODUCT_IDS[testId]);
    if (found.length !== 1) continue;
    const product = found[0];
    if (!Number.isFinite(product.price) || product.price <= 0 || !product.priceString || !product.currencyCode) continue;
    if (product.currencyCode === 'ILS' && product.price < 40) continue;
    result[testId] = { testId, productIdentifier: product.identifier, price: product.price, priceString: product.priceString, currencyCode: product.currencyCode };
  }
  return result;
}
export async function refreshVerifiedIQEntitlements(userId: string): Promise<VerifiedPurchaseEntitlements> {
  if (hasAppleIQStore()) {
    await verifyPurchaseIdentity(userId);
    const result = await refreshAppleIQEntitlements(userId);
    await verifySession(userId);
    return result;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user.id !== userId || session.user.is_anonymous) throw new Error('יש להתחבר לחשבון כדי לבדוק רכישות.');
  const { data, error } = await supabase.functions.invoke('iq-purchase-entitlements', { body: { platform: Platform.OS } });
  if (error || data?.error) throw new Error('לא ניתן לאמת את הרכישות כרגע. נסה שוב או שחזר רכישות.');
  if (data?.userId !== userId || data?.verified !== true || !Array.isArray(data.ownedTests) || data.ownedTests.some((id: unknown) => !isIQTestId(id))) {
    throw new Error('אימות הרכישה לא הושלם.');
  }
  const purchasableTests = Array.isArray(data.purchasableTests) && data.purchasableTests.every(isIQTestId) ? [...new Set<IQTestId>(data.purchasableTests)] : [];
  return { userId, isPremium: data.isPremium === true, ownedTests: [...new Set<IQTestId>(data.ownedTests)], purchasableTests };
}
export async function buyIQTest(userId: string, testId: IQTestId): Promise<VerifiedPurchaseEntitlements> {
  if (!isIQTestId(testId)) throw new Error('המבחן שנבחר אינו זמין לרכישה.');
  await verifyPurchaseIdentity(userId);
  const before = await refreshVerifiedIQEntitlements(userId);
  if (before.isPremium || before.ownedTests.includes(testId)) return before;
  if (before.blockedTests?.includes(testId)) throw new Error('הרכישה בחשבון Apple זה משויכת לחשבון אחר באפליקציה. יש להתחבר לחשבון שבו נרכשה.');
  if (!before.purchasableTests.includes(testId)) throw new Error('הרכישה עדיין אינה זמינה. לא בוצע חיוב.');
  if (hasAppleIQStore()) {
    await verifyPurchaseIdentity(userId);
    const result = await purchaseAppleIQTest(userId, testId);
    await verifySession(userId);
    return result;
  }
  // Re-fetch the exact native product immediately before handing it to StoreKit.
  const products = await Purchases.getProducts([IQ_PRODUCT_IDS[testId]], Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  const exact = products.filter(item => item.identifier === IQ_PRODUCT_IDS[testId]);
  const product = exact.length === 1 ? exact[0] : undefined;
  if (!product || !Number.isFinite(product.price) || product.price <= 0 || !product.priceString || !product.currencyCode || (product.currencyCode === 'ILS' && product.price < 40)) {
    throw new Error('המבחן אינו זמין כרגע בחנות. לא בוצע חיוב.');
  }
  await verifyPurchaseIdentity(userId);
  const purchase = await withVerifiedPurchaseIdentity(() => Purchases.purchaseStoreProduct(product), userId);
  // Never grant from allPurchasedProductIdentifiers or the purchase callback.
  // The authenticated backend must independently confirm current ownership.
  await verifyPurchaseIdentity(userId);
  const verified = await refreshVerifiedIQEntitlements(userId);
  const transactionId = purchase?.transaction?.transactionIdentifier;
  if (transactionId && verified.ownedTests.includes(testId)) verified.transactions = [{ productId: IQ_PRODUCT_IDS[testId], transactionId, provider: 'revenuecat' }];
  return verified;
}
export async function restoreIQTests(userId: string): Promise<VerifiedPurchaseEntitlements> {
  await verifyPurchaseIdentity(userId);
  if (hasAppleIQStore()) {
    const result = await restoreAppleIQTests(userId);
    await verifySession(userId);
    return result;
  }
  await withVerifiedPurchaseIdentity(() => Purchases.restorePurchases(), userId);
  await verifyPurchaseIdentity(userId);
  return refreshVerifiedIQEntitlements(userId);
}
