import { createFunnelJourney, trackPremiumFunnel } from './premiumFunnel';

export type GrowthStage = 'guest_entered' | 'starter_view' | 'starter_start' | 'starter_result'
  | 'day_plan_view' | 'day_plan_start' | 'day_goal_met' | 'first_answer' | 'starter_error'
  | 'intro_weekly' | 'intro_monthly';

// Different user_ids remain distinct even if the account changes during a run.
let session: string | undefined;
export function trackGrowth(stage: GrowthStage): void {
  if (!session || stage === 'guest_entered') session = createFunnelJourney();
  const source = stage.startsWith('day_') ? '/' : stage.startsWith('intro_') ? '/paywall'
    : stage === 'starter_result' ? '/results' : stage === 'first_answer' ? '/practice-session' : '/landing';
  trackPremiumFunnel(session, stage, source);
}
