import React from 'react';
import { Pressable, StyleSheet, View, StyleProp, ViewStyle } from 'react-native';
import { Text } from "./HebrewText";
import { router } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { FontFamily, Radius, Shadow } from '../constants/theme';
import { Colors } from '../constants/colors';

interface BackButtonProps {
  onPress?: () => void;
  toHome?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
  color?: string;
}

export function BackButton({ onPress, toHome = false, label, style, color = '#fff' }: BackButtonProps) {
  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onPress) {
      onPress();
    } else if (toHome) {
      router.replace('/(tabs)');
    } else {
      router.back();
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [styles.btn, style, pressed && { opacity: 0.65 }]}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel={label ?? (toHome ? 'חזור לדף הבית' : 'חזור')}
      accessibilityHint={toHome ? 'מעביר למסך הבית' : 'חוזר למסך הקודם'}
    >
      <View style={[styles.inner, { borderColor: Colors.borderStrong }]}>
        <Text style={[styles.arrow, { color }]}>{toHome ? '🏠' : '→'}</Text>
        {label ? <Text style={[styles.label, { color }]}>{label}</Text> : null}
      </View>
    </Pressable>
  );
}

export function HomeButton({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.replace('/(tabs)');
      }}
      style={({ pressed }) => [styles.btn, style, pressed && { opacity: 0.65 }]}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel="חזור לדף הבית"
      accessibilityHint="מעביר למסך הבית"
    >
      <View style={[styles.inner, { borderColor: Colors.borderStrong }]}>
        <Text style={styles.arrow}>🏠</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {},
  inner: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceStrong,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: 13,
    paddingVertical: 8,
    ...Shadow.sm,
    minHeight: 44,
    minWidth: 44,
  },
  arrow: {
    fontSize: 16,
    color: '#fff',
  },
  label: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    color: '#fff',
  },
});
