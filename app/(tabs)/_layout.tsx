import React, { useRef, useEffect } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Platform, StyleSheet, View, Animated, useWindowDimensions } from 'react-native';
import { Text } from "../../components/HebrewText";
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from '../../utils/haptics';
import { FontFamily } from '../../constants/theme';
import { Colors } from '../../constants/colors';
import { useAdminStore } from '../../store/adminStore';
import { useUserStore } from '../../store/userStore';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface TabIconProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  focused: boolean;
}

function TabIcon({ icon, label, focused }: TabIconProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      scale.setValue(focused ? 1.06 : 1);
      opacity.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.spring(scale, {
        toValue: focused ? 1.04 : 1,
        friction: 6,
        tension: 120,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [focused, reducedMotion, scale, opacity]);

  return (
    <Animated.View
      style={[
        styles.tabItem,
        focused && styles.tabItemFocused,
        { transform: [{ scale }], opacity },
      ]}
    >
      {focused && (
        <View style={styles.activeGlow} />
      )}
      {focused && <View style={styles.activeDot} />}
      <Ionicons name={icon} size={22} color={focused ? "#C1BDFF" : "#A5B2CC"} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        style={[styles.tabLabel, focused && styles.tabLabelFocused]}>{label}</Text>
    </Animated.View>
  );
}

function AnnouncementBanner() {
  const announcementEnabled = useAdminStore(s => s.appConfig.announcementEnabled);
  const announcementText = useAdminStore(s => s.appConfig.announcementText);
  const announcementLevel = useAdminStore(s => s.appConfig.announcementLevel);

  if (!announcementEnabled || !announcementText) return null;

  const bgColor = announcementLevel === 'critical'
    ? 'rgba(239,68,68,0.20)'
    : announcementLevel === 'warning'
      ? 'rgba(245,158,11,0.20)'
      : 'rgba(124,111,247,0.20)';
  const borderColor = announcementLevel === 'critical'
    ? 'rgba(239,68,68,0.5)'
    : announcementLevel === 'warning'
      ? 'rgba(245,158,11,0.5)'
      : 'rgba(124,111,247,0.5)';
  const textColor = announcementLevel === 'critical'
    ? '#EF4444'
    : announcementLevel === 'warning'
      ? '#F59E0B'
      : '#9E99FA';
  const icon = announcementLevel === 'critical' ? '🚨 ' : announcementLevel === 'warning' ? '⚠️ ' : 'ℹ️ ';

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: bgColor,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: borderColor,
      }}
    >
      <Text
        numberOfLines={3}
        style={{
          fontFamily: FontFamily.medium,
          fontSize: 13,
          color: textColor,
          textAlign: 'right',
          lineHeight: 18,
        }}
      >
        {icon}{announcementText}
      </Text>
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const horizontalInset = Platform.OS === 'web' ? Math.max(0, (width - 760) / 2) : 0;
  const isUserLoaded = useUserStore(s => s.isLoaded);
  const isAuthenticated = useUserStore(s => s.isAuthenticated);
  const TAB_HEIGHT = 64;
  const BAR_HEIGHT = TAB_HEIGHT + Math.max(insets.bottom, 12);

  if (isUserLoaded && !isAuthenticated) return <Redirect href="/landing" />;

  return (
    <View style={{ flex: 1 }}>
      <AnnouncementBanner />
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarIconStyle: { width: '100%', height: 48 },
        tabBarBackground: () => (
          <View style={StyleSheet.absoluteFill}>
            {Platform.OS === 'ios' ? (
              <BlurView tint="dark" intensity={80} style={[StyleSheet.absoluteFill, styles.blurBase]} />
            ) : (
              <View style={[StyleSheet.absoluteFill, styles.androidBackground]} />
            )}
            <View style={styles.topBorder} />
          </View>
        ),
        tabBarStyle: {
          direction: 'rtl',
          position: 'absolute',
          left: horizontalInset,
          right: horizontalInset,
          borderTopWidth: 0,
          height: BAR_HEIGHT,
          paddingBottom: Math.max(insets.bottom, 12),
          paddingTop: 7,
          paddingHorizontal: 8,
          backgroundColor: 'transparent',
          elevation: 40,
          zIndex: 40,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -6 },
          shadowOpacity: 0.45,
          shadowRadius: 24,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          tabBarIcon: ({ focused }) => <TabIcon icon="home-outline" label="בית" focused={focused} />,
          tabBarAccessibilityLabel: 'בית',
        }}
        listeners={{ tabPress: () => Haptics.selectionAsync() }}
      />
      <Tabs.Screen
        name="targets"
        options={{
          tabBarIcon: ({ focused }) => <TabIcon icon="map-outline" label="מסלול" focused={focused} />,
          tabBarAccessibilityLabel: 'מסלול',
        }}
        listeners={{ tabPress: () => Haptics.selectionAsync() }}
      />
      <Tabs.Screen
        name="practice"
        options={{
          tabBarIcon: ({ focused }) => <TabIcon icon="create-outline" label="תרגול" focused={focused} />,
          tabBarAccessibilityLabel: 'תרגול',
        }}
        listeners={{ tabPress: () => Haptics.selectionAsync() }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          tabBarIcon: ({ focused }) => <TabIcon icon="stats-chart-outline" label="התקדמות" focused={focused} />,
          tabBarAccessibilityLabel: 'התקדמות',
        }}
        listeners={{ tabPress: () => Haptics.selectionAsync() }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          tabBarIcon: ({ focused }) => <TabIcon icon="person-circle-outline" label="פרופיל" focused={focused} />,
          tabBarAccessibilityLabel: 'פרופיל',
        }}
        listeners={{ tabPress: () => Haptics.selectionAsync() }}
      />
    </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  blurBase: {},
  androidBackground: {
    backgroundColor: 'rgba(9,13,26,0.96)',
  },
  topBorder: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: 1,
    backgroundColor: 'rgba(124,111,247,0.20)',
  },
  tabItem: {
    direction: 'ltr',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 2,
    width: '94%',
    maxWidth: 72,
    minWidth: 44,
    minHeight: 48,
    position: 'relative',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabItemFocused: {
    backgroundColor: 'rgba(124,111,247,0.24)',
    borderColor: 'rgba(158,153,250,0.68)',
  },
  activeGlow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    backgroundColor: 'rgba(124,111,247,0.08)',
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 0,
  },
  activeDot: {
    position: 'absolute',
    top: -5,
    width: 22,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#9E99FA',
  },
  tabIcon: {
    fontSize: 19,
    color: 'rgba(240,244,255,0.88)',
    fontFamily: FontFamily.regular,
  },
  tabIconFocused: {
    color: '#9E99FA',
    fontSize: 21,
  },
  tabLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(240,244,255,0.76)',
    letterSpacing: 0.2,
  },
  tabLabelFocused: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
    color: '#9E99FA',
    letterSpacing: 0.3,
  },
  globalAdSlot: {
    direction: 'ltr',
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(8,10,18,0.94)',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(124,111,247,0.14)',
    zIndex: 35,
    elevation: 35,
  },
});
