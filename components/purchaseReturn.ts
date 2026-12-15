import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@psychotechniplus/purchaseReturn';
const SOURCES = ['/', '/practice', '/progress', '/profile', '/targets', '/results', '/practice-session', '/cognitive-lab', '/reasoning-tests', '/performance-plan', '/landing', '/iq'];
const TOPICS = ['topic_quantitative', 'topic_verbal', 'topic_logic', 'topic_spatial'];
export type PurchaseReturn = { redirect: 'paywall' | 'iq'; plan: string; journey: string; source: string; topicId: string; reason: string };
export function normalizePurchaseReturn(value: Record<string, unknown>): PurchaseReturn | null {
  if (value.redirect !== 'paywall' && value.redirect !== 'iq') return null;
  const plans = value.redirect === 'iq' ? ['logic', 'sequences', 'spatial'] : ['weekly', 'monthly', 'lifetime'];
  return { redirect: value.redirect,
    plan: typeof value.plan === 'string' && plans.includes(value.plan) ? value.plan : '',
    journey: typeof value.journey === 'string' && /^purchase_[a-z0-9_]{6,90}$/.test(value.journey) ? value.journey : '',
    source: typeof value.source === 'string' && SOURCES.includes(value.source) ? value.source : 'other',
    topicId: typeof value.topicId === 'string' && TOPICS.includes(value.topicId) ? value.topicId : '',
    reason: value.reason === 'starter_result' ? 'starter_result' : '',
  };
}
// Stores navigation only, never credentials or permission to charge. Confirmation
// links can reopen the app after the original auth screen has been unmounted.
export async function savePurchaseReturn(value: Record<string, unknown>): Promise<void> {
  const intent = normalizePurchaseReturn(value);
  if (intent) await AsyncStorage.setItem(KEY, JSON.stringify({ intent, at: Date.now() }));
  else await AsyncStorage.removeItem(KEY);
}
export async function takePurchaseReturn(): Promise<PurchaseReturn | null> {
  const raw = await AsyncStorage.getItem(KEY);
  await AsyncStorage.removeItem(KEY);
  if (!raw) return null;
  try { const saved = JSON.parse(raw); return Number.isFinite(saved.at) && Date.now() >= saved.at && Date.now() - saved.at <= 24 * 60 * 60 * 1000 ? normalizePurchaseReturn(saved.intent) : null; }
  catch { return null; }
}
