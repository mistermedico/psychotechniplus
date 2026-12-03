import { AppState, Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  InterstitialAd,
  RewardedAd,
  RewardedAdEventType,
} from 'react-native-google-mobile-ads';
import { logger } from '../utils/logger';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';

const TEST_BANNER_IDS = {
  ios: 'ca-app-pub-3940256099942544/2934735716',
  android: 'ca-app-pub-3940256099942544/6300978111',
};
const TEST_INTERSTITIAL_IDS = {
  ios: 'ca-app-pub-3940256099942544/4411468910',
  android: 'ca-app-pub-3940256099942544/1033173712',
};
const TEST_REWARDED_IDS = {
  ios: 'ca-app-pub-3940256099942544/1712485313',
  android: 'ca-app-pub-3940256099942544/5224354917',
};

const ADMOB_ENABLED = process.env.EXPO_PUBLIC_ADMOB_ENABLED !== 'false';
const ALLOW_TEST_ADS = __DEV__ || process.env.EXPO_PUBLIC_ADMOB_ALLOW_TEST_ADS === 'true';

export function isAdMobRuntimeSupported(): boolean {
  return ADMOB_ENABLED && (Platform.OS === 'ios' || Platform.OS === 'android');
}

export function canShowAdsForUser(isPremium: boolean, isAdmin = false): boolean {
  return !isPremium && !isAdmin && isAdMobRuntimeSupported();
}

export function getBannerAdUnitId(): string {
  if (__DEV__) return Platform.select(TEST_BANNER_IDS) || TEST_BANNER_IDS.ios;
  const configured = Platform.select({
    ios: process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER_AD_UNIT_ID,
    android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_AD_UNIT_ID,
  });
  if (configured) return configured;
  if (ALLOW_TEST_ADS) return Platform.select(TEST_BANNER_IDS) || TEST_BANNER_IDS.ios;
  return '';
}

export function getInterstitialAdUnitId(): string {
  if (__DEV__) return Platform.select(TEST_INTERSTITIAL_IDS) || TEST_INTERSTITIAL_IDS.ios;
  const configured = Platform.select({
    ios: process.env.EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL_AD_UNIT_ID,
    android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_INTERSTITIAL_AD_UNIT_ID,
  });
  if (configured) return configured;
  if (ALLOW_TEST_ADS) return Platform.select(TEST_INTERSTITIAL_IDS) || TEST_INTERSTITIAL_IDS.ios;
  return '';
}

export function getRewardedAdUnitId(): string {
  if (__DEV__) return Platform.select(TEST_REWARDED_IDS) || TEST_REWARDED_IDS.ios;
  const configured = Platform.select({
    ios: process.env.EXPO_PUBLIC_ADMOB_IOS_REWARDED_AD_UNIT_ID,
    android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_REWARDED_AD_UNIT_ID,
  });
  if (configured) return configured;
  if (ALLOW_TEST_ADS) return Platform.select(TEST_REWARDED_IDS) || TEST_REWARDED_IDS.ios;
  return '';
}

let initialized = false;
let initializing: Promise<void> | null = null;
let fullScreenShowing = false;
let lastFullScreenClosedAt: number | null = null;
const INTERSTITIAL_COOLDOWN_MS = 90_000;
let interstitial: InterstitialAd | null = null;
let interstitialLoaded = false;
let interstitialLoading = false;
let cleanupInterstitialListeners: (() => void) | null = null;
let rewarded: RewardedAd | null = null;
let rewardedLoaded = false;
let rewardedLoading = false;
let cleanupRewardedListeners: (() => void) | null = null;

function disposeAdListeners(listeners: Array<() => void>): void {
  for (const unsubscribe of listeners.splice(0)) {
    try { unsubscribe(); } catch (error: any) {
      logger.warn('ads', `Ad listener cleanup failed: ${error?.message ?? String(error)}`);
    }
  }
}

function prepareInterstitial(): void {
  if (!canShowAdsForUser(useUserStore.getState().isPremium, useAdminStore.getState().isAdmin)) return;
  const unitId = getInterstitialAdUnitId();
  if (!unitId || interstitialLoaded || interstitialLoading) return;

  cleanupInterstitialListeners?.();
  interstitialLoading = true;
  const listeners: Array<() => void> = [];
  const cleanup = () => {
    disposeAdListeners(listeners);
    if (cleanupInterstitialListeners === cleanup) cleanupInterstitialListeners = null;
  };
  cleanupInterstitialListeners = cleanup;
  try {
    const ad = InterstitialAd.createForAdRequest(unitId, { requestNonPersonalizedAdsOnly: true });
    interstitial = ad;
    listeners.push(ad.addAdEventListener(AdEventType.LOADED, () => {
      if (interstitial !== ad) return;
      interstitialLoaded = true;
      interstitialLoading = false;
    }));
    listeners.push(ad.addAdEventListener(AdEventType.CLOSED, () => {
      if (interstitial !== ad) return;
      interstitialLoaded = false;
      interstitialLoading = false;
      // The presentation's finish callback releases its lock before preloading.
    }));
    listeners.push(ad.addAdEventListener(AdEventType.ERROR, error => {
      if (interstitial !== ad) return;
      interstitialLoaded = false;
      interstitialLoading = false;
      logger.warn('ads', `Interstitial failed: ${error.message}`);
    }));
    ad.load();
  } catch (error: any) {
    cleanup();
    interstitial = null;
    interstitialLoaded = false;
    interstitialLoading = false;
    logger.warn('ads', `Interstitial preload failed: ${error?.message ?? String(error)}`);
  }
}

function prepareRewarded(): void {
  if (!canShowAdsForUser(useUserStore.getState().isPremium, useAdminStore.getState().isAdmin)) return;
  const unitId = getRewardedAdUnitId();
  if (!unitId || rewardedLoaded || rewardedLoading) return;

  cleanupRewardedListeners?.();
  rewardedLoading = true;
  const listeners: Array<() => void> = [];
  const cleanup = () => {
    disposeAdListeners(listeners);
    if (cleanupRewardedListeners === cleanup) cleanupRewardedListeners = null;
  };
  cleanupRewardedListeners = cleanup;
  try {
    const ad = RewardedAd.createForAdRequest(unitId, { requestNonPersonalizedAdsOnly: true });
    rewarded = ad;
    listeners.push(ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      if (rewarded !== ad) return;
      rewardedLoaded = true;
      rewardedLoading = false;
    }));
    listeners.push(ad.addAdEventListener(AdEventType.CLOSED, () => {
      if (rewarded !== ad) return;
      rewardedLoaded = false;
      rewardedLoading = false;
    }));
    listeners.push(ad.addAdEventListener(AdEventType.ERROR, error => {
      if (rewarded !== ad) return;
      rewardedLoaded = false;
      rewardedLoading = false;
      logger.warn('ads', `Rewarded failed: ${error.message}`);
    }));
    ad.load();
  } catch (error: any) {
    cleanup();
    rewarded = null;
    rewardedLoaded = false;
    rewardedLoading = false;
    logger.warn('ads', `Rewarded preload failed: ${error?.message ?? String(error)}`);
  }
}

export function isAdsReady(): boolean { return initialized; }

function present(ad: InterstitialAd | RewardedAd, onError: (error: any) => void): void {
  // The SDK may reject its promise or throw synchronously when native state changed.
  try { void ad.show().catch(onError); } catch (error) { onError(error); }
}

export async function initializeAds(): Promise<void> {
  if (!canShowAdsForUser(useUserStore.getState().isPremium, useAdminStore.getState().isAdmin) || initialized) return;
  if (initializing) return initializing;
  initializing = (async () => {
    try {
      await mobileAds().initialize();
      initialized = true;
      prepareInterstitial();
      prepareRewarded();
    } catch (error: any) {
      logger.warn('ads', `AdMob initialization failed: ${error?.message ?? String(error)}`);
    }
  })();
  try { await initializing; } finally { initializing = null; }
}

export async function showInterstitialAfterSession(): Promise<boolean> {
  if (!canShowAdsForUser(useUserStore.getState().isPremium, useAdminStore.getState().isAdmin)
    || AppState.currentState !== 'active' || fullScreenShowing) return false;
  if (lastFullScreenClosedAt !== null && Date.now() - lastFullScreenClosedAt < INTERSTITIAL_COOLDOWN_MS) return false;
  // Never wait for a load at a transition: a late ad could cover the next test.
  if (!initialized) { void initializeAds(); return false; }
  if (!interstitialLoaded || !interstitial) {
    prepareInterstitial();
    return false;
  }

  const ad = interstitial;
  interstitialLoaded = false;
  fullScreenShowing = true;
  return new Promise(resolve => {
    let settled = false;
    const listeners: Array<() => void> = [];
    const finish = (shown: boolean) => {
      if (settled) return;
      settled = true;
      disposeAdListeners(listeners);
      fullScreenShowing = false;
      if (shown) lastFullScreenClosedAt = Date.now();
      resolve(shown);
      prepareInterstitial();
    };
    try {
      listeners.push(ad.addAdEventListener(AdEventType.CLOSED, () => finish(true)));
      listeners.push(ad.addAdEventListener(AdEventType.ERROR, error => {
        logger.warn('ads', `Interstitial show failed: ${error.message}`);
        finish(false);
      }));
      present(ad, error => {
        logger.warn('ads', `Interstitial show failed: ${error?.message ?? String(error)}`);
        finish(false);
      });
    } catch (error: any) {
      logger.warn('ads', `Interstitial show failed: ${error?.message ?? String(error)}`);
      finish(false);
    }
  });
}

export async function showRewardedAdForBonus(): Promise<boolean> {
  if (!canShowAdsForUser(useUserStore.getState().isPremium, useAdminStore.getState().isAdmin)
    || AppState.currentState !== 'active' || fullScreenShowing) return false;
  if (!initialized) { void initializeAds(); return false; }
  if (!rewardedLoaded || !rewarded) {
    prepareRewarded();
    return false;
  }

  const ad = rewarded;
  rewardedLoaded = false;
  fullScreenShowing = true;
  return new Promise(resolve => {
    let earned = false;
    let settled = false;
    const listeners: Array<() => void> = [];
    const finish = (completed: boolean) => {
      if (settled) return;
      settled = true;
      disposeAdListeners(listeners);
      fullScreenShowing = false;
      lastFullScreenClosedAt = Date.now();
      resolve(completed);
      prepareRewarded();
    };
    try {
      listeners.push(ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { earned = true; }));
      listeners.push(ad.addAdEventListener(AdEventType.ERROR, error => {
        logger.warn('ads', `Rewarded show failed: ${error.message}`);
        finish(false);
      }));
      listeners.push(ad.addAdEventListener(AdEventType.CLOSED, () => { finish(earned); }));
      present(ad, error => {
        logger.warn('ads', `Rewarded show failed: ${error?.message ?? String(error)}`);
        finish(false);
      });
    } catch (error: any) {
      logger.warn('ads', `Rewarded show failed: ${error?.message ?? String(error)}`);
      finish(false);
    }
  });
}
