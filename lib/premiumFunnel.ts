import { Platform } from 'react-native';
import { supabase } from './supabase';
import { logger } from '../utils/logger';

export type FunnelStage = 'upgrade_click' | 'paywall_view' | 'plan_select' | 'auth_required' | 'checkout_start' | 'checkout_cancel' | 'checkout_error' | 'checkout_success' | 'paywall_close' | 'restore_start' | 'restore_success' | 'restore_error';

export function createFunnelJourney(): string {
  return `purchase_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

// Only known routes, never URLs or arbitrary text. Analytics never blocks payment.
function normalizeSource(source?: string): string {
  const allowed = ['/', '/practice', '/progress', '/profile', '/targets', '/results', '/practice-session', '/cognitive-lab', '/reasoning-tests', '/performance-plan', '/landing'];
  return source && allowed.includes(source) ? source : 'other';
}

export function trackPremiumFunnel(journeyId: string, stage: FunnelStage, source?: string, plan?: string): void {
  const platform = ['ios', 'android', 'web'].includes(Platform.OS) ? Platform.OS : 'other';
  const validPlan = plan && ['weekly', 'monthly', 'lifetime'].includes(plan) ? plan : '';
  void (async () => {
    try {
      const { error } = await supabase.from('premium_funnel_events').insert({
        journey_id: journeyId, stage, platform, source: normalizeSource(source), plan: validPlan,
      });
      if (error && error.code !== '23505') logger.warn('premium-funnel', `Event not saved: ${stage}`, error.code);
    } catch {
      // Network, permissions and telemetry errors never interrupt the checkout.
    }
  })();
}
