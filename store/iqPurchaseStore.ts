import { create } from 'zustand';
import { buyIQTest, fetchIQProducts, refreshVerifiedIQEntitlements, restoreIQTests } from '../lib/iqPurchases';
import { withPurchaseOperation } from '../lib/purchaseOperation';
import { isIQTestId, type IQTestId, type IQStoreProduct, type VerifiedPurchaseEntitlements } from '../lib/iqPurchaseCatalog';
import { useUserStore } from './userStore';
import { observeAppleIQChanges, setAppleIQOwner } from '../lib/appleIQStore';
export type { IQTestId, IQStoreProduct } from '../lib/iqPurchaseCatalog';

type Result = { success: boolean; cancelled?: boolean; error?: string };
interface IQPurchaseState {
  ownerId: string | null;
  ownedTests: IQTestId[];
  purchasableTests: IQTestId[];
  products: Partial<Record<IQTestId, IQStoreProduct>>;
  isLoading: boolean;
  isPurchasing: boolean;
  isRestoring: boolean;
  error: string | null;
  loadProducts: () => Promise<void>;
  refreshEntitlements: () => Promise<void>;
  purchase: (testId: IQTestId) => Promise<Result>;
  restore: () => Promise<Result & { ownedTests: IQTestId[]; isPremium: boolean }>;
}
function owner(): string | null { const u = useUserStore.getState(); return !u.isGuest && u.userId ? u.userId : null; }
const errorText = (e: unknown) => e instanceof Error ? e.message : 'לא ניתן להשלים את הפעולה כרגע. נסה שוב.';
const changed = 'החשבון השתנה במהלך הפעולה. יש לבדוק את הרכישה בחשבון הנוכחי.';
const cancelled = (e: unknown) => typeof e === 'object' && e !== null && 'userCancelled' in e && e.userCancelled === true;
let refreshNumber = 0;
let refreshPending = false;

export const useIQPurchaseStore = create<IQPurchaseState>((set, get) => {
  function apply(info: VerifiedPurchaseEntitlements, expected: string) {
    if (owner() !== expected || info.userId !== expected) throw new Error(changed);
    set({ ownerId: expected, ownedTests: info.ownedTests, purchasableTests: info.purchasableTests, error: null });
    // The server's premium result includes only premium/manual grants; an
    // individual IQ test never changes this flag to true.
    if (info.premiumVerified !== false) useUserStore.getState().setPremium(info.isPremium);
  }
  return {
    ownerId: null, ownedTests: [], purchasableTests: [], products: {}, isLoading: false, isPurchasing: false, isRestoring: false, error: null,
    loadProducts: async () => {
      if (get().isLoading) return;
      set({ isLoading: true });
      try {
        const products = await fetchIQProducts();
        set({ products, error: Object.keys(products).length ? null : 'המבחנים עדיין אינם זמינים לרכישה בחנות.' });
      } catch (error) { set({ products: {}, error: errorText(error) }); }
      finally { set({ isLoading: false }); }
    },
    refreshEntitlements: async () => {
      if (get().isPurchasing || get().isRestoring) { refreshPending = true; return; }
      refreshPending = false;
      const expected = owner(), request = ++refreshNumber;
      if (!expected) { set({ ownerId: null, ownedTests: [], purchasableTests: [] }); return; }
      if (get().ownerId !== expected) set({ ownerId: expected, ownedTests: [], purchasableTests: [] });
      try {
        const info = await refreshVerifiedIQEntitlements(expected);
        if (request === refreshNumber && owner() === expected) apply(info, expected);
      } catch (error) { if (request === refreshNumber && owner() === expected) set({ ownedTests: [], purchasableTests: [], error: errorText(error) }); }
    },
    purchase: async (testId) => {
      const expected = owner();
      if (!expected) { const error = 'יש להתחבר לחשבון כדי לרכוש מבחן.'; set({ error }); return { success: false, error }; }
      if (!isIQTestId(testId)) return { success: false, error: 'המבחן לא נמצא.' };
      if (get().isPurchasing || get().isRestoring) return { success: false, error: 'פעולת רכישה או שחזור כבר בתהליך' };
      ++refreshNumber;
      set({ isPurchasing: true, error: null });
      try {
        return await withPurchaseOperation(async () => {
          const current = await refreshVerifiedIQEntitlements(expected);
          if (owner() !== expected) throw new Error(changed);
          apply(current, expected);
          if (useUserStore.getState().isPremium || current.isPremium || current.ownedTests.includes(testId)) return { success: true };
          if (current.blockedTests?.includes(testId)) throw new Error('הרכישה בחשבון Apple זה משויכת לחשבון אחר באפליקציה. יש להתחבר לחשבון שבו נרכשה.');
          if (!current.purchasableTests.includes(testId)) throw new Error('הרכישה עדיין אינה זמינה. לא בוצע חיוב.');
          const info = await buyIQTest(expected, testId);
          apply(info, expected);
          if (!info.isPremium && !info.ownedTests.includes(testId)) throw new Error('הרכישה ממתינה לאימות. אפשר לנסות שחזור רכישות; אין צורך לרכוש שוב.');
          return { success: true };
        });
      } catch (error) {
        if (cancelled(error)) return { success: false, cancelled: true };
        const message = owner() === expected ? errorText(error) : changed;
        if (owner() === expected) set({ error: message });
        return { success: false, error: message };
      } finally { set({ isPurchasing: false }); if (refreshPending) void get().refreshEntitlements(); }
    },
    restore: async () => {
      const expected = owner();
      if (!expected) { const error = 'יש להתחבר לחשבון כדי לשחזר רכישות.'; set({ error }); return { success: false, ownedTests: [], isPremium: false, error }; }
      if (get().isPurchasing || get().isRestoring) return { success: false, ownedTests: [], isPremium: false, error: 'פעולת רכישה או שחזור כבר בתהליך' };
      ++refreshNumber;
      set({ isRestoring: true, error: null });
      try {
        const info = await withPurchaseOperation(() => restoreIQTests(expected));
        apply(info, expected);
        return { success: true, ownedTests: info.ownedTests, isPremium: useUserStore.getState().isPremium };
      } catch (error) {
        if (cancelled(error)) return { success: false, cancelled: true, ownedTests: [], isPremium: useUserStore.getState().isPremium };
        const message = owner() === expected ? errorText(error) : changed;
        if (owner() === expected) set({ error: message });
        return { success: false, ownedTests: [], isPremium: false, error: message };
      } finally { set({ isRestoring: false }); if (refreshPending) void get().refreshEntitlements(); }
    },
  };
});
// No persisted ownership: clear it synchronously before an account switch can
// render another user's purchases, and reject old asynchronous completions.
useUserStore.subscribe((state, previous) => {
  if (state.userId !== previous.userId || state.isGuest !== previous.isGuest) {
    ++refreshNumber;
    useIQPurchaseStore.setState({ ownerId: null, ownedTests: [], purchasableTests: [], error: null });
    void setAppleIQOwner(owner()).catch(() => {});
  }
});
observeAppleIQChanges(() => { void useIQPurchaseStore.getState().refreshEntitlements(); });
