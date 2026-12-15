import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from "../components/HebrewText";
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize } from '../constants/theme';
import { finishOAuthCallback, getCurrentOAuthCallbackUrl } from '../lib/oauth';
import { supabase } from '../lib/supabase';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';
import { usePurchaseStore } from '../store/purchaseStore';
import { takePurchaseReturn } from '../components/purchaseReturn';
import { trackPremiumFunnel } from '../lib/premiumFunnel';

export default function AuthCallbackScreen() {
  const [message, setMessage] = useState('מסיים התחברות...');
  const initialize = useUserStore(s => s.initialize);
  const setIsAdmin = useAdminStore(s => s.setIsAdmin);

  useEffect(() => {
    let mounted = true;
    let handled = false;
    let errorTimer: ReturnType<typeof setTimeout> | undefined;

    const run = async (callbackUrl?: string | null) => {
      if (handled) return;
      try {
        const url = callbackUrl ?? getCurrentOAuthCallbackUrl() ?? await Linking.getInitialURL();
        if (!url) throw new Error('לא התקבלה כתובת חזרה מההתחברות');
        handled = true;
        await finishOAuthCallback(url);
        const { data } = await supabase.auth.getSession();
        const user = data.session?.user;
        if (!user?.id) throw new Error('לא נמצא משתמש מחובר');
        await initialize(user.id);
        let adminAllowed = false;
        try {
          const adminResult = await supabase.rpc('is_app_admin');
          adminAllowed = !adminResult.error && adminResult.data === true;
        } catch {}
        setIsAdmin(adminAllowed);
        await usePurchaseStore.getState().initialize(user.id).catch(() => null);
        const { hasCompletedOnboarding } = useUserStore.getState();
        const intent = await takePurchaseReturn().catch(() => null);
        if (!mounted) return;
        const fallback = hasCompletedOnboarding ? '/(tabs)' : '/onboarding';
        if (intent) {
          if (intent.journey) trackPremiumFunnel(intent.journey, 'auth_success', intent.source, intent.plan);
          router.replace(fallback);
          router.push({ pathname: intent.redirect === 'iq' ? '/iq' : '/paywall', params: { ...intent, returned: '1' } });
        } else router.replace(fallback);
      } catch (err: any) {
        if (!mounted) return;
        setMessage(err?.message ?? 'לא ניתן להשלים התחברות');
        errorTimer = setTimeout(() => router.replace('/auth'), 1800);
      }
    };

    const subscription = Linking.addEventListener('url', ({ url }) => run(url));
    run();

    return () => {
      mounted = false;
      if (errorTimer) clearTimeout(errorTimer);
      subscription.remove();
    };
  }, [initialize, setIsAdmin]);

  return (
    <View style={styles.container}>
      <ActivityIndicator color={Colors.primary} size="large" />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    direction: 'ltr',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
    backgroundColor: Colors.background,
  },
  text: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
