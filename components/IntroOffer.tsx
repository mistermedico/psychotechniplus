import React, { useEffect, useState } from 'react';
import { Text } from './HebrewText';
import { getEligibleIntro } from '../lib/purchases';
import { trackGrowth } from '../lib/growth';

// Render only an offer returned by the store after eligibility confirmation.
// Ordinary renewal price and period remain visible on the plan card.
export function IntroOffer({ plan }: { plan: string }) {
  const [offer, setOffer] = useState<{ plan: string; text: string }>();
  useEffect(() => {
    let mounted = true;
    if (plan === 'weekly' || plan === 'monthly') {
      void getEligibleIntro(plan).then(text => {
        if (!mounted || !text) return;
        setOffer({ plan, text });
        trackGrowth(plan === 'weekly' ? 'intro_weekly' : 'intro_monthly');
      }).catch(() => {});
    }
    return () => { mounted = false; };
  }, [plan]);
  if (!offer || offer.plan !== plan) return null;
  return <Text style={{ textAlign: 'right', writingDirection: 'rtl', color: '#76E4C3', fontSize: 14, lineHeight: 21 }}>{offer.text}</Text>;
}
