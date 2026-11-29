import { create } from 'zustand';
import {
  initializePurchases,
  getOfferings,
  purchasePackage as rcPurchase,
  restorePurchases,
  checkPremiumStatus,
  getCustomerInfo,
  logOutPurchases,
  presentRevenueCatPaywall,
  presentCustomerCenter,
  type CustomerInfo,
  type PurchasePackage,
} from '../lib/purchases';
import { logger } from '../utils/logger';
import { useUserStore } from './userStore';
import { notifyPurchase } from '../lib/adminEmail';

interface PurchaseState {
  isInitialized: boolean;
  packages: PurchasePackage[];
  isPurchasing: boolean;
  isRestoring: boolean;
  loadError: string | null;
  customerInfo: CustomerInfo | null;

  initialize: (userId?: string) => Promise<void>;
  fetchOfferings: () => Promise<void>;
  purchase: (pkg: PurchasePackage) => Promise<{ success: boolean; cancelled?: boolean; error?: string }>;
  restore: () => Promise<{ isPremium: boolean; error?: string }>;
  checkStatus: () => Promise<boolean>;
  refreshCustomerInfo: () => Promise<CustomerInfo | null>;
  showRevenueCatPaywall: () => Promise<{ purchased: boolean; restored: boolean; error?: string }>;
  showCustomerCenter: () => Promise<{ success: boolean; error?: string }>;
  logOut: () => Promise<void>;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function purchaseOwner() {
  const { userId, isGuest } = useUserStore.getState();
  return `${userId ?? ''}:${isGuest ? 'guest' : 'account'}`;
}
const accountChanged = () => 'החשבון השתנה במהלך הפעולה. יש לבדוק את מצב הרכישה בחשבון הנוכחי.';

function syncUserPremium(isPremium: boolean) {
  useUserStore.getState().setPremium(isPremium);
}

export const usePurchaseStore = create<PurchaseState>((set, get) => ({
  isInitialized: false,
  packages: [],
  isPurchasing: false,
  isRestoring: false,
  loadError: null,
  customerInfo: null,

  initialize: async (userId) => {
    const owner = purchaseOwner();
    try {
      await initializePurchases(userId);
      const customerInfo = await getCustomerInfo();
      if (purchaseOwner() !== owner) return;
      set({ isInitialized: true, customerInfo, loadError: null });
      logger.info('purchaseStore:initialize', 'RevenueCat initialized');

      const isPremium = await checkPremiumStatus();
      if (purchaseOwner() !== owner) return;
      syncUserPremium(isPremium);
      if (isPremium) {
        logger.info('purchaseStore:initialize', 'Active entitlement found');
      }

      get().fetchOfferings();
    } catch (error: unknown) {
      const msg = messageFrom(error);
      logger.error('purchaseStore:initialize', 'RevenueCat initialization failed', msg);
      if (purchaseOwner() === owner) set({ loadError: msg });
    }
  },

  fetchOfferings: async () => {
    try {
      const packages = await getOfferings();
      set({ packages, loadError: null });
    } catch (error: unknown) {
      const msg = messageFrom(error);
      logger.error('purchaseStore:fetchOfferings', 'Failed loading RevenueCat offerings', msg);
      set({ packages: [], loadError: msg });
    }
  },

  purchase: async (pkg) => {
    if (get().isPurchasing || get().isRestoring) return { success: false, error: 'פעולת רכישה או שחזור כבר בתהליך' };
    const owner = purchaseOwner();
    set({ isPurchasing: true });
    try {
      const result = await rcPurchase(pkg);
      if (purchaseOwner() !== owner) return { success: false, error: accountChanged() };
      if (result.success) {
        syncUserPremium(true);
        set({ customerInfo: result.customerInfo ?? null });
        const user = useUserStore.getState();
        notifyPurchase({
          userId: user.userId,
          email: user.email,
          name: user.name,
          packageId: pkg.identifier,
          productIdentifier: pkg.productIdentifier,
          price: pkg.price,
          priceString: pkg.priceString,
          isSubscription: pkg.isSubscription,
          source: 'direct_package_purchase',
          customerInfo: result.customerInfo,
        });
        logger.success('purchaseStore:purchase', `Purchase completed: ${pkg.identifier}`);
      }
      return result;
    } catch (error: unknown) {
      const msg = messageFrom(error);
      logger.error('purchaseStore:purchase', 'Purchase failed', msg);
      return { success: false, error: msg };
    } finally {
      set({ isPurchasing: false });
    }
  },

  restore: async () => {
    if (get().isRestoring || get().isPurchasing) return { isPremium: false, error: 'פעולת רכישה או שחזור כבר בתהליך' };
    const owner = purchaseOwner();
    set({ isRestoring: true });
    try {
      const result = await restorePurchases();
      if (purchaseOwner() !== owner) return { isPremium: false, error: accountChanged() };
      // Transport/store errors must not revoke a previously known entitlement.
      if (result.error) return result;
      const customerInfo = await getCustomerInfo();
      if (purchaseOwner() !== owner) return { isPremium: false, error: accountChanged() };
      set({ customerInfo });
      syncUserPremium(result.isPremium);
      if (result.isPremium) {
        logger.info('purchaseStore:restore', 'Purchase restored');
      }
      return result;
    } catch (error: unknown) {
      const msg = messageFrom(error);
      logger.error('purchaseStore:restore', 'Restore failed', msg);
      return { isPremium: false, error: msg };
    } finally {
      set({ isRestoring: false });
    }
  },

  checkStatus: async () => {
    const owner = purchaseOwner();
    try {
      const isPremium = await checkPremiumStatus();
      const customerInfo = await getCustomerInfo();
      if (purchaseOwner() !== owner) return false;
      set({ customerInfo });
      syncUserPremium(isPremium);
      return isPremium;
    } catch {
      return false;
    }
  },

  refreshCustomerInfo: async () => {
    const owner = purchaseOwner();
    try {
      const customerInfo = await getCustomerInfo();
      const isPremium = await checkPremiumStatus();
      if (purchaseOwner() !== owner) return null;
      syncUserPremium(isPremium);
      set({ customerInfo, loadError: null });
      return customerInfo;
    } catch (error: unknown) {
      const msg = messageFrom(error);
      if (purchaseOwner() === owner) set({ loadError: msg });
      return null;
    }
  },

  showRevenueCatPaywall: async () => {
    const owner = purchaseOwner();
    const result = await presentRevenueCatPaywall();
    if (purchaseOwner() !== owner) return { purchased: false, restored: false, error: accountChanged() };
    if (result.purchased || result.restored) {
      await get().checkStatus();
      if (purchaseOwner() !== owner) return { purchased: false, restored: false, error: accountChanged() };
      if (result.purchased) {
        const user = useUserStore.getState();
        notifyPurchase({
          userId: user.userId,
          email: user.email,
          name: user.name,
          source: 'revenuecat_paywall',
          customerInfo: get().customerInfo,
        });
      }
    }
    return result;
  },

  showCustomerCenter: async () => {
    const owner = purchaseOwner();
    const result = await presentCustomerCenter();
    if (purchaseOwner() !== owner) return { success: false, error: accountChanged() };
    await get().refreshCustomerInfo();
    return result;
  },

  logOut: async () => {
    await logOutPurchases();
    set({ isInitialized: false, packages: [], customerInfo: null });
  },
}));
