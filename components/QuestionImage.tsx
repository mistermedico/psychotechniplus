import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from "./HebrewText";
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius } from '../constants/theme';
import { imageFrameHeight, svgIntrinsicSize, svgXmlFromUri, VisualLoadStatus, VisualSize } from '../utils/visualMedia';
import { VisualImage } from './VisualImage';
import { focusImageControl, ImageZoomModal } from './ImageZoomModal';
import { visualPreviewTextStyle } from '../utils/visualPreview';
import type { VisualPreviewTextScale } from '../utils/visualPreview';

export function ImageZoomButton({ uri, label, previewTextScale = 1 }: { uri: string; label: string; previewTextScale?: VisualPreviewTextScale }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<View>(null);
  useEffect(() => { setOpen(false); }, [uri]);
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => focusImageControl(trigger.current));
  };
  return (
    <>
      <Pressable ref={trigger} onPress={() => setOpen(true)} accessibilityRole="button"
        accessibilityLabel={`הגדלת ${label}`} accessibilityHint="פותח את האיור להגדלה ולגלילה, בלי לבחור תשובה"
        style={({ pressed }) => [styles.zoomButton, pressed && styles.pressed]}>
        <Text style={[styles.zoomText, visualPreviewTextStyle(FontSize.sm, 20, previewTextScale)]}>הגדלת האיור</Text>
      </Pressable>
      {open && <ImageZoomModal uri={uri} label={label} visible onClose={close} previewTextScale={previewTextScale} />}
    </>
  );
}

interface QuestionImageProps {
  uri: string;
  label: string;
  variant?: 'question' | 'option' | 'explanation';
  decorative?: boolean;
  onStatusChange?: (status: VisualLoadStatus) => void;
  previewTextScale?: VisualPreviewTextScale;
}

/** Illustration and its zoom control are siblings, never nested answer controls. */
export function QuestionImage({ uri, label, variant = 'question', decorative, onStatusChange, previewTextScale = 1 }: QuestionImageProps) {
  const initialSize = useMemo(() => svgIntrinsicSize(svgXmlFromUri(uri)), [uri]);
  const [intrinsic, setIntrinsic] = useState<VisualSize | null>(initialSize);
  const [width, setWidth] = useState(280);
  useEffect(() => { setIntrinsic(initialSize); }, [initialSize]);
  return (
    <View style={styles.container} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <VisualImage uri={uri} accessibilityLabel={label} decorative={decorative}
        style={[styles.image, { height: imageFrameHeight(width, intrinsic, variant) }]}
        resizeMode="contain" onIntrinsicSize={setIntrinsic} onStatusChange={onStatusChange} />
      <ImageZoomButton uri={uri} label={label} previewTextScale={previewTextScale} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', minWidth: 0, marginTop: 10 },
  image: { width: '100%', backgroundColor: '#FFFFFF' },
  zoomButton: { direction: 'ltr',  minHeight: 44, minWidth: 44, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, marginTop: 6, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.surfaceStrong },
  zoomText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.text, textAlign: 'center', writingDirection: 'rtl' },
  pressed: { opacity: 0.75 },
});
