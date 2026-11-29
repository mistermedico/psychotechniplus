import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSettingsStore } from '../store/settingsStore';

export { ImpactFeedbackStyle, NotificationFeedbackType } from 'expo-haptics';

const isNative = Platform.OS === 'ios' || Platform.OS === 'android';
const enabled = () => useSettingsStore.getState().hapticsEnabled;

export const impactAsync = (style: Haptics.ImpactFeedbackStyle): void => {
  if (!isNative || !enabled()) return;
  try { void Haptics.impactAsync(style).catch(() => undefined); } catch {}
};

export const notificationAsync = (type: Haptics.NotificationFeedbackType): void => {
  if (!isNative || !enabled()) return;
  try { void Haptics.notificationAsync(type).catch(() => undefined); } catch {}
};

export const selectionAsync = (): void => {
  if (!isNative || !enabled()) return;
  try { void Haptics.selectionAsync().catch(() => undefined); } catch {}
};
