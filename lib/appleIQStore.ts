import { AppState, Platform } from 'react-native';
import { IQ_PRODUCT_IDS, IQ_TEST_IDS, type IQStoreProduct, type IQTestId, type VerifiedPurchaseEntitlements } from './iqPurchaseCatalog';

type Snapshot = { ownerId: string; verified: boolean; ownedProductIds: string[]; blockedProductIds: string[]; canMakePayments: boolean; transactions?: { productId: string; transactionId: string; sandbox?: boolean }[] };
type NativeProduct = { id: string; price: number; priceString: string; currencyCode: string };
type PurchaseResult = { status: 'purchased' | 'alreadyOwned' | 'cancelled' | 'pending'; snapshot?: Snapshot };
interface AppleIQModule {
  setOwner(owner: string | null): Promise<void>;
  getProducts(): Promise<NativeProduct[]>;
  currentEntitlements(owner: string): Promise<Snapshot>;
  purchase(productId: string, owner: string): Promise<PurchaseResult>;
  restore(owner: string): Promise<Snapshot>;
  addListener(name: 'entitlementsChanged', listener: () => void): { remove(): void };
}
let moduleCache: AppleIQModule | null | undefined;
function nativeModule(): AppleIQModule | null {
  if (moduleCache !== undefined) return moduleCache;
  if (Platform.OS !== 'ios') return (moduleCache = null);
  // Optional for old binaries/Expo Go; their existing RevenueCat gate remains closed
  // until the exact IQ product/entitlement mappings have actually been configured.
  moduleCache = require('expo-modules-core').requireOptionalNativeModule('PsychotechniplusIQStore');
  return moduleCache ?? null;
}
export const hasAppleIQStore = (): boolean => nativeModule() !== null;
function required(): AppleIQModule {
  const module = nativeModule();
  if (!module) throw new Error('רכישת Apple אינה זמינה בגרסה זו.');
  return module;
}
function appleError(error: unknown): never {
  const text = error instanceof Error ? error.message : String(error);
  if (/IQ_USER_CANCELLED/.test(text)) throw { userCancelled: true };
  if (/IQ_OWNERSHIP_CONFLICT/.test(text)) throw new Error('הרכישה בחשבון Apple זה משויכת לחשבון אחר באפליקציה. יש להתחבר לחשבון שבו נרכשה.');
  if (/IQ_OWNER_(CHANGED|REQUIRED)/.test(text)) throw new Error('חשבון המשתמש השתנה. יש להתחבר שוב ולשחזר רכישות.');
  if (/IQ_BUSY/.test(text)) throw new Error('פעולת רכישה או שחזור כבר בתהליך.');
  if (/IQ_UNAVAILABLE/.test(text)) throw new Error('המבחן אינו זמין כרגע לרכישה בחנות.');
  throw new Error('לא ניתן לאמת את הרכישה עם Apple כרגע. אפשר לנסות שחזור רכישות; אין צורך לרכוש שוב.');
}
export async function setAppleIQOwner(owner: string | null): Promise<void> {
  const module = nativeModule();
  if (module) { try { await module.setOwner(owner); } catch (error) { appleError(error); } }
}
export async function fetchAppleIQProducts(): Promise<Partial<Record<IQTestId, IQStoreProduct>>> {
  let list: NativeProduct[];
  try { list = await required().getProducts(); } catch (error) { appleError(error); }
  if (!Array.isArray(list)) throw new Error('מחירי Apple לא התקבלו.');
  const result: Partial<Record<IQTestId, IQStoreProduct>> = {};
  for (const testId of IQ_TEST_IDS) {
    const matches = list.filter(item => item?.id === IQ_PRODUCT_IDS[testId]);
    const product = matches.length === 1 ? matches[0] : undefined;
    if (!product || !Number.isFinite(product.price) || product.price <= 0 || !product.priceString || !product.currencyCode || (product.currencyCode === 'ILS' && product.price < 40)) continue;
    result[testId] = { testId, productIdentifier: product.id, price: product.price, priceString: product.priceString, currencyCode: product.currencyCode };
  }
  return result;
}
function decode(snapshot: Snapshot, owner: string, products: Partial<Record<IQTestId, IQStoreProduct>>): VerifiedPurchaseEntitlements {
  const known = Object.values(IQ_PRODUCT_IDS);
  if (snapshot?.verified !== true || snapshot.ownerId !== owner.toLowerCase() ||
      !Array.isArray(snapshot.ownedProductIds) || !Array.isArray(snapshot.blockedProductIds) ||
      [...snapshot.ownedProductIds, ...snapshot.blockedProductIds].some(id => !known.includes(id))) {
    throw new Error('אימות הבעלות בחשבון Apple לא הושלם.');
  }
  const ownedTests = IQ_TEST_IDS.filter(id => snapshot.ownedProductIds.includes(IQ_PRODUCT_IDS[id]) && !snapshot.blockedProductIds.includes(IQ_PRODUCT_IDS[id]));
  const blockedTests = IQ_TEST_IDS.filter(id => snapshot.blockedProductIds.includes(IQ_PRODUCT_IDS[id]));
  const transactions = Array.isArray(snapshot.transactions) ? snapshot.transactions
    .filter(entry => entry && ownedTests.some(id => IQ_PRODUCT_IDS[id] === entry.productId) && typeof entry.transactionId === 'string' && /^\d{1,64}$/.test(entry.transactionId))
    .map(entry => ({ productId: entry.productId, transactionId: entry.transactionId, provider: 'apple_storekit2' as const, ...(typeof entry.sandbox === 'boolean' ? { sandbox: entry.sandbox } : {}) })) : [];
  return { userId: owner, isPremium: false, premiumVerified: false, ownedTests, blockedTests, transactions,
    purchasableTests: snapshot.canMakePayments === true ? IQ_TEST_IDS.filter(id => products[id] && !blockedTests.includes(id)) : [] };
}
async function withProducts(snapshot: Snapshot, owner: string): Promise<VerifiedPurchaseEntitlements> {
  // An App Store catalog outage must not erase already verified ownership.
  let products: Partial<Record<IQTestId, IQStoreProduct>> = {};
  try { products = await fetchAppleIQProducts(); } catch { /* purchasing remains disabled */ }
  return decode(snapshot, owner, products);
}
export async function refreshAppleIQEntitlements(owner: string): Promise<VerifiedPurchaseEntitlements> {
  let snapshot: Snapshot;
  try { snapshot = await required().currentEntitlements(owner); } catch (error) { appleError(error); }
  return withProducts(snapshot, owner);
}
export async function purchaseAppleIQTest(owner: string, testId: IQTestId): Promise<VerifiedPurchaseEntitlements> {
  let result: PurchaseResult;
  try { result = await required().purchase(IQ_PRODUCT_IDS[testId], owner); } catch (error) { appleError(error); }
  if (result.status === 'cancelled') throw { userCancelled: true };
  if (result.status === 'pending') throw Object.assign(new Error('הרכישה ממתינה לאישור Apple. הגישה תיפתח לאחר האישור; אין צורך לרכוש שוב.'), { purchasePending: true });
  if (!['purchased', 'alreadyOwned'].includes(result.status) || !result.snapshot) throw new Error('אימות הרכישה עם Apple לא הושלם.');
  // The callback alone never grants: obtain the current verified entitlement set again.
  return refreshAppleIQEntitlements(owner);
}
export async function restoreAppleIQTests(owner: string): Promise<VerifiedPurchaseEntitlements> {
  let snapshot: Snapshot;
  try { snapshot = await required().restore(owner); } catch (error) { appleError(error); }
  return withProducts(snapshot, owner);
}
export function observeAppleIQChanges(listener: () => void): () => void {
  const module = nativeModule();
  if (!module) return () => {};
  const native = module.addListener('entitlementsChanged', listener);
  const foreground = AppState.addEventListener('change', state => { if (state === 'active') listener(); });
  return () => { native.remove(); foreground.remove(); };
}
