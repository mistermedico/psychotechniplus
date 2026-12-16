import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { offerAssignment } from './offerExperiment';
import { supabase } from './supabase';
import { logger } from '../utils/logger';
import type { GrowthStage } from './growth';

export type FunnelStage = 'upgrade_click' | 'paywall_view' | 'plan_select' | 'auth_required' | 'checkout_start' | 'checkout_cancel'
  | 'checkout_error' | 'checkout_success' | 'paywall_close' | 'restore_start' | 'restore_success' | 'restore_error'
  | 'prices_ready' | 'prices_failed' | 'auth_start' | 'auth_success' | 'auth_error' | 'auth_return' | 'iq_view' | GrowthStage;

export function createFunnelJourney(): string {
  return `purchase_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

function normalizeSource(source?: string): string {
  const allowed = ['/', '/practice', '/progress', '/profile', '/targets', '/results', '/practice-session', '/cognitive-lab', '/reasoning-tests', '/performance-plan', '/landing', '/iq', '/paywall'];
  return source && allowed.includes(source) ? source : 'other';
}
const platform = () => ['ios', 'android', 'web'].includes(Platform.OS) ? Platform.OS : 'other';
const version = () => Constants.expoConfig?.version ?? '1.3.0';

export function trackPremiumFunnel(journeyId: string, stage: FunnelStage, source?: string, plan?: string): void {
  const validPlan = plan && ['weekly', 'monthly', 'lifetime', 'logic', 'sequences', 'spatial'].includes(plan) ? plan : '';
  if (!/^purchase_[a-z0-9_]{6,90}$/.test(journeyId)) return;
  void (async () => {
    try {
      const {data} = await supabase.auth.getSession();
      const user_id = data.session?.user.id;
      if (!user_id) return;
      const { error } = await supabase.from('premium_funnel_events').insert({
        user_id, journey_id: journeyId, stage, platform: platform(), source: normalizeSource(source), plan: validPlan,
        app_version: version(), variant: await offerAssignment(),
      });
      if (error && error.code !== '23505') logger.warn('premium-funnel', 'Event not saved: ' + stage, error.code);
    } catch {
      // No tracking request blocks access or checkout.
    }
  })();
}

export type PurchaseOutcome = {
  kind: 'premium' | 'iq'; action: 'purchase' | 'restore';
  outcome: 'success' | 'cancelled' | 'error' | 'pending';
  productId?: string; operationId: string; expectedUserId: string; errorCode?: string;
  evidence?: { provider: 'revenuecat' | 'apple_storekit2'; transactionId?: string; sandbox?: boolean };
};

const prefix = '@psychotechniplus/outcomes-v1/';
async function send(item: PurchaseOutcome, key: string) {
  const { data } = await supabase.auth.getSession();
  if (!item.expectedUserId || data.session?.user.id !== item.expectedUserId) return;
  // Explicit row ownership *and* RLS prevent an auth change from reassigning queued events.
  const tx = item.evidence?.transactionId ?? '';
  const { error } = await supabase.from('store_outcomes').insert({
    user_id: item.expectedUserId, operation_id: item.operationId, platform: platform(),
    action: item.action, kind: item.kind, outcome: item.outcome, product_id: item.productId || null,
    provider: item.evidence?.provider ?? 'revenuecat',
    transaction_id: /^[A-Za-z0-9._:-]{1,150}$/.test(tx) ? tx : null,
    sandbox: item.evidence?.sandbox ?? null, app_version: version(), variant: await offerAssignment(),
    error_code: item.errorCode && /^[a-z0-9_]{1,60}$/.test(item.errorCode) ? item.errorCode : null,
  });
  if (!error || error.code === '23505') await AsyncStorage.removeItem(key);
  else logger.warn('store-outcome', 'Retry scheduled', error.code);
}

// Separate keys prevent concurrent completions from overwriting each other.
// SDK receipts, names, email addresses and arbitrary exception messages are never persisted.
export async function reportPurchaseOutcome(item: PurchaseOutcome): Promise<void> {
  if (!item.expectedUserId || !/^purchase_[a-z0-9_]{6,90}$/.test(item.operationId)) return;
  const key = prefix + item.expectedUserId + '/' + item.operationId + '/' + item.outcome;
  try {
    const { kind, action, outcome, productId, operationId, expectedUserId, evidence } = item;
    const safe: PurchaseOutcome = {
      kind, action, outcome, productId, operationId, expectedUserId,
      errorCode: item.errorCode && /^[a-z0-9_]{1,60}$/.test(item.errorCode) ? item.errorCode : undefined,
      evidence: evidence && { provider: evidence.provider, transactionId: evidence.transactionId, sandbox: evidence.sandbox },
    };
    await AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), item: safe })).catch(() => {});
    await send(safe, key);
  } catch { /* retried on next foreground */ }
}

export async function retryPurchaseOutcomes(userId: string): Promise<void> {
  if (!userId) return;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefix));
    for (const key of keys) {
      const raw = await AsyncStorage.getItem(key);
      if (!raw) continue;
      let value: { at: number; item: PurchaseOutcome };
      try { value = JSON.parse(raw); } catch { await AsyncStorage.removeItem(key); continue; }
      if (!value?.at || !value.item || Date.now() - value.at > 30 * 86400000) {
        await AsyncStorage.removeItem(key);
      } else if (value.item.expectedUserId === userId && key.startsWith(prefix + userId + '/')) {
        await send(value.item, key).catch(() => {});
      }
    }
  } catch { /* storage offline */ }
}
