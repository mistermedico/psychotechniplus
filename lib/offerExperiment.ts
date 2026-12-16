import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// One random allocation per installation. Never change a StoreKit price locally.
export type OfferVariant = 'control' | 'monthly_first';
const key = '@psychotechniplus/plan-order-v1';
let selected: OfferVariant | undefined;
let pending: Promise<OfferVariant> | undefined;
export function offerAssignment(): Promise<OfferVariant> {
  if (!pending) pending = (async (): Promise<OfferVariant> => {
    try {
      const saved = await AsyncStorage.getItem(key);
      if (saved === 'control' || saved === 'monthly_first') return saved;
      const variant = Math.random() < 0.5 ? 'control' : 'monthly_first';
      await AsyncStorage.setItem(key, variant);
      return variant;
    } catch { return 'control'; }
  })().then(value => { selected = value; return value; });
  return pending;
}

export function useOfferExperiment() {
  const [variant, setVariant] = useState<OfferVariant | undefined>(selected);
  useEffect(() => {
    let active = true;
    void offerAssignment().then(value => { if (active) setVariant(value); });
    return () => { active = false; };
  }, []);
  return { variant: variant ?? 'control', ready: variant !== undefined };
}
