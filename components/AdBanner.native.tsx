import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { Text } from "./HebrewText";
import { router, useFocusEffect } from 'expo-router';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { canShowAdsForUser, getBannerAdUnitId, initializeAds, isAdsReady } from '../lib/ads';
import { logger } from '../utils/logger';
import type { AdPlacement } from '../lib/adPlacements';

interface AdBannerProps {
  isPremium: boolean;
  isAdmin?: boolean;
  placement?: AdPlacement;
}

export function AdBanner({ isPremium, isAdmin = false, placement = 'practice' }: AdBannerProps) {
  const adUnitId = useMemo(() => getBannerAdUnitId(), []);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [ready, setReady] = useState(isAdsReady());
  const [failed, setFailed] = useState(false);
  const eligible = canShowAdsForUser(isPremium, isAdmin);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  useFocusEffect(useCallback(() => {
    let current = true;
    setFocused(true); setFailed(false);
    if (eligible) void initializeAds().then(() => { if (current) setReady(isAdsReady()); });
    return () => { current = false; setFocused(false); };
  }, [eligible]));

  if (!eligible || !focused || !active || !ready || failed) return null;

  if (!adUnitId) return null;

  return (
    <View
      style={[
        styles.container,
        placement === 'session' && styles.sessionContainer,
        placement === 'tabs' && styles.tabsContainer,
      ]}
    >
      <Text style={styles.label}>מודעה ממומנת</Text>
      <BannerAd
        unitId={adUnitId}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdFailedToLoad={(error) => {
          setFailed(true);
          logger.warn('ads', `Banner failed to load (${placement}): ${error.message}`);
        }}
      />
      <Pressable accessibilityRole="button" accessibilityLabel="דיווח על מודעה לא מתאימה" onPress={() => router.push({ pathname: '/support', params: { subject: 'דיווח על מודעה לא מתאימה' } })} style={styles.report}>
        <Text style={styles.reportText}>דיווח על מודעה</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: '#9BA8C0', fontSize: 10, textAlign: 'right', writingDirection: 'rtl', paddingBottom: 4, alignSelf: 'flex-end' },
  report: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignSelf: 'flex-end' },
  reportText: { color: '#B6C6DF', fontSize: 11, textAlign: 'right', writingDirection: 'rtl' },
  container: {
    direction: 'ltr',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginTop: 14,
    minHeight: 56,
    overflow: 'hidden',
  },
  sessionContainer: {
    marginTop: 10,
    marginBottom: 4,
  },
  tabsContainer: {
    marginHorizontal: 0,
    marginTop: 0,
    minHeight: 50,
    backgroundColor: 'rgba(8,10,18,0.96)',
  },
});
