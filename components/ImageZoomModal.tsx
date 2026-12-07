import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from "./HebrewText";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius } from '../constants/theme';
import { VisualImage } from './VisualImage';
import { visualPreviewTextStyle } from '../utils/visualPreview';
import type { VisualPreviewTextScale } from '../utils/visualPreview';
import {
  clampPan, containedVisualSize, svgIntrinsicSize, svgXmlFromUri, VisualSize, zoomAroundCenter,
} from '../utils/visualMedia';

export function focusImageControl(node: View | null) {
  if (!node) return;
  if (Platform.OS === 'web') {
    (node as unknown as { focus?: () => void }).focus?.();
  } else {
    const handle = findNodeHandle(node);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }
}

interface Props {
  uri: string;
  label: string;
  visible: boolean;
  onClose: () => void;
  previewTextScale?: VisualPreviewTextScale;
}

/** Scrollable real-sized content, not a transform that leaves the edges unreachable. */
export function ImageZoomModal({ uri, label, visible, onClose, previewTextScale = 1 }: Props) {
  const insets = useSafeAreaInsets();
  const initialSize = useMemo(() => svgIntrinsicSize(svgXmlFromUri(uri)), [uri]);
  const [intrinsic, setIntrinsic] = useState<VisualSize | null>(initialSize);
  const [viewport, setViewport] = useState<VisualSize>({ width: 280, height: 280 });
  const [zoom, setZoom] = useState(1);
  const horizontal = useRef<ScrollView>(null);
  const vertical = useRef<ScrollView>(null);
  const closeButton = useRef<View>(null);
  const zoomInButton = useRef<View>(null);
  const zoomOutButton = useRef<View>(null);
  const resetButton = useRef<View>(null);
  const pan = useRef({ x: 0, y: 0 });
  const pendingPan = useRef<{ x: number; y: number } | null>(null);
  const fitted = containedVisualSize(intrinsic ?? { width: 1, height: 1 }, viewport);
  const imageSize = { width: fitted.width * zoom, height: fitted.height * zoom };
  const canvas = {
    width: Math.max(viewport.width, imageSize.width),
    height: Math.max(viewport.height, imageSize.height),
  };
  const scaledText = (fontSize: number, lineHeight: number) => visualPreviewTextStyle(fontSize, lineHeight, previewTextScale);

  useEffect(() => {
    setIntrinsic(initialSize);
    setZoom(1);
    pan.current = { x: 0, y: 0 };
    pendingPan.current = { x: 0, y: 0 };
  }, [uri, visible, initialSize]);

  const scrollTo = (x: number, y: number) => {
    const position = {
      x: clampPan(x, canvas.width, viewport.width),
      y: clampPan(y, canvas.height, viewport.height),
    };
    pan.current = position;
    horizontal.current?.scrollTo({ x: position.x, y: 0, animated: false });
    vertical.current?.scrollTo({ x: 0, y: position.y, animated: false });
  };

  const changeZoom = (nextZoom: number) => {
    const next = Math.max(1, Math.min(4, nextZoom));
    if (next === zoom) return;
    const nextCanvas = {
      width: Math.max(viewport.width, fitted.width * next),
      height: Math.max(viewport.height, fitted.height * next),
    };
    pendingPan.current = {
      x: zoomAroundCenter(pan.current.x, canvas.width, nextCanvas.width, viewport.width),
      y: zoomAroundCenter(pan.current.y, canvas.height, nextCanvas.height, viewport.height),
    };
    const disablingControl = next === 4 ? zoomInButton.current : next === 1 ? zoomOutButton.current : null;
    const needsFocusRecovery = Platform.OS === 'web' && typeof document !== 'undefined'
      && disablingControl !== null && document.activeElement === (disablingControl as unknown);
    setZoom(next);
    // A native disabled button loses DOM focus. Keep keyboard users in the
    // modal at a useful enabled control when they reach a zoom limit.
    if (needsFocusRecovery) requestAnimationFrame(() => focusImageControl(resetButton.current));
  };

  const reset = () => {
    pendingPan.current = { x: 0, y: 0 };
    setZoom(1);
    scrollTo(0, 0);
  };

  useEffect(() => {
    const requested = pendingPan.current ?? pan.current;
    const frame = requestAnimationFrame(() => scrollTo(requested.x, requested.y));
    pendingPan.current = null;
    return () => cancelAnimationFrame(frame);
  }, [canvas.width, canvas.height, viewport.width, viewport.height, visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '+' || event.key === '=') changeZoom(zoom + 1);
      else if (event.key === '-') changeZoom(zoom - 1);
      else if (event.key === '0') reset();
      else if (event.key === 'ArrowLeft') scrollTo(pan.current.x - 64, pan.current.y);
      else if (event.key === 'ArrowRight') scrollTo(pan.current.x + 64, pan.current.y);
      else if (event.key === 'ArrowUp') scrollTo(pan.current.x, pan.current.y - 64);
      else if (event.key === 'ArrowDown') scrollTo(pan.current.x, pan.current.y + 64);
      else return; // Modal supplies Escape, focus trapping, and focus restoration on web.
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, zoom, canvas.width, canvas.height, viewport.width, viewport.height]);

  return (
    <Modal
      visible={visible} animationType="none" onRequestClose={onClose}
      onShow={() => focusImageControl(closeButton.current)}
      supportedOrientations={['portrait', 'landscape']} presentationStyle="fullScreen"
    >
      <View
        accessibilityViewIsModal onAccessibilityEscape={onClose}
        style={[styles.modal, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, scaledText(FontSize.base, 22)]}>{label}</Text>
          <Pressable ref={closeButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="סגירת האיור המוגדל" style={styles.button}>
            <Text style={[styles.buttonText, scaledText(FontSize.sm, 20)]}>סגירה</Text>
          </Pressable>
        </View>
        <View style={styles.toolbar}>
          <Pressable ref={zoomInButton} onPress={() => changeZoom(zoom + 1)} disabled={zoom === 4} accessibilityRole="button" accessibilityLabel="הגדלת האיור" accessibilityState={{ disabled: zoom === 4 }} style={[styles.button, zoom === 4 && styles.disabled]}>
            <Text style={[styles.buttonText, scaledText(FontSize.sm, 20)]}>הגדלה +</Text>
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={[styles.zoomLabel, scaledText(FontSize.sm, 20)]}>{Math.round(zoom * 100)}%</Text>
          <Pressable ref={zoomOutButton} onPress={() => changeZoom(zoom - 1)} disabled={zoom === 1} accessibilityRole="button" accessibilityLabel="הקטנת האיור" accessibilityState={{ disabled: zoom === 1 }} style={[styles.button, zoom === 1 && styles.disabled]}>
            <Text style={[styles.buttonText, scaledText(FontSize.sm, 20)]}>הקטנה −</Text>
          </Pressable>
          <Pressable ref={resetButton} onPress={reset} accessibilityRole="button" accessibilityLabel="איפוס ההגדלה והצגת האיור המלא" style={styles.button}>
            <Text style={[styles.buttonText, scaledText(FontSize.sm, 20)]}>איפוס</Text>
          </Pressable>
        </View>
        <Text style={[styles.hint, scaledText(FontSize.sm, 20)]}>אפשר להגדיל ולגלול באיור. ההגדלה אינה בוחרת תשובה.</Text>
        <View style={styles.viewport} onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          if (width > 0 && height > 0) setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
        }}>
          <ScrollView
            ref={horizontal} horizontal nestedScrollEnabled style={styles.scroll}
            contentContainerStyle={{ width: canvas.width, height: viewport.height }}
            showsHorizontalScrollIndicator scrollEventThrottle={16}
            onScroll={event => { pan.current.x = event.nativeEvent.contentOffset.x; }}
          >
            <ScrollView
              ref={vertical} nestedScrollEnabled
              style={{ width: canvas.width, height: viewport.height, direction: 'ltr' }}
              contentContainerStyle={{ direction: 'ltr',  width: canvas.width, height: canvas.height, alignItems: 'center', justifyContent: 'center' }}
              showsVerticalScrollIndicator scrollEventThrottle={16}
              onScroll={event => { pan.current.y = event.nativeEvent.contentOffset.y; }}
            >
              <VisualImage uri={uri} accessibilityLabel={label} style={imageSize} resizeMode="contain" onIntrinsicSize={setIntrinsic} />
            </ScrollView>
          </ScrollView>
        </View>
        <View style={styles.panControls}>
          {([
            ['ימינה', 80, 0], ['שמאלה', -80, 0], ['למעלה', 0, -80], ['למטה', 0, 80],
          ] as const).map(([name, dx, dy]) => (
            <Pressable key={name} onPress={() => scrollTo(pan.current.x + dx, pan.current.y + dy)} disabled={zoom === 1}
              accessibilityRole="button" accessibilityLabel={`הזזת התצוגה ${name}`} accessibilityState={{ disabled: zoom === 1 }}
              style={[styles.panButton, zoom === 1 && styles.disabled]}>
              <Text style={[styles.buttonText, scaledText(FontSize.sm, 20)]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: 12 },
  header: { direction: 'ltr',  flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 8 },
  title: { flex: 1, minWidth: 0, fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right', writingDirection: 'rtl' },
  toolbar: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6 },
  button: { direction: 'ltr',  minHeight: 44, minWidth: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: Radius.md, backgroundColor: Colors.primaryLighter, borderWidth: 1, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.text, textAlign: 'center', writingDirection: 'rtl' },
  zoomLabel: { minWidth: 48, fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'center', writingDirection: 'ltr' },
  hint: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 20, color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl', marginVertical: 8 },
  viewport: { flex: 1, minHeight: 80, backgroundColor: '#FFFFFF', overflow: 'hidden', direction: 'ltr' },
  scroll: { flex: 1, direction: 'ltr' },
  panControls: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 },
  panButton: { direction: 'ltr',  minHeight: 44, minWidth: 58, paddingHorizontal: 10, paddingVertical: 10, borderRadius: Radius.md, backgroundColor: Colors.surfaceStrong, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
