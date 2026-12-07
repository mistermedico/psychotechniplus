import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from "./HebrewText";
import { SvgXml } from 'react-native-svg';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius } from '../constants/theme';
import {
  isSvgDataUri, svgIntrinsicSize, svgXmlFromUri, validVisualSize,
  VisualLoadStatus, VisualSize, withoutEmbeddedSvgAccessibility, normalizeSvgViewport,
} from '../utils/visualMedia';

export interface VisualImageProps {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'repeat' | 'center';
  fallbackLabel?: string;
  accessibilityLabel?: string;
  /** Use when the containing answer control already provides the accessible name. */
  decorative?: boolean;
  onIntrinsicSize?: (size: VisualSize) => void;
  onStatusChange?: (status: VisualLoadStatus) => void;
}

export function VisualImage(props: VisualImageProps) {
  return <VisualImageSource key={props.uri ?? 'missing'} {...props} />;
}

function VisualImageSource({
  uri, style, resizeMode = 'contain', fallbackLabel = 'לא ניתן לטעון את האיור',
  accessibilityLabel = 'איור', decorative = false, onIntrinsicSize, onStatusChange,
}: VisualImageProps) {
  const xml = useMemo(() => svgXmlFromUri(uri), [uri]);
  const safeXml = useMemo(() => xml ? normalizeSvgViewport(withoutEmbeddedSvgAccessibility(xml)) : null, [xml]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const callbacks = useRef({ onIntrinsicSize, onStatusChange });
  callbacks.current = { onIntrinsicSize, onStatusChange };
  const status: VisualLoadStatus = !uri || failed || (isSvgDataUri(uri) && !xml)
    ? 'error' : xml || loaded ? 'loaded' : 'loading';

  useEffect(() => { callbacks.current.onStatusChange?.(status); }, [status]);
  useEffect(() => {
    const size = svgIntrinsicSize(xml);
    if (size) callbacks.current.onIntrinsicSize?.(size);
  }, [xml]);

  return (
    <View
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={status === 'error' ? `${accessibilityLabel}. ${fallbackLabel}` : accessibilityLabel}
      accessibilityState={{ busy: status === 'loading' }}
      aria-busy={status === 'loading'}
      accessibilityElementsHidden={decorative}
      aria-hidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      style={[styles.frame, style]}
    >
      {/* The explicit image name replaces all embedded SVG metadata and text for AT. */}
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
        {status === 'error' ? (
          <View style={[StyleSheet.absoluteFill, styles.missingBox]}>
            <Text style={styles.missingText}>{fallbackLabel}</Text>
          </View>
        ) : safeXml ? (
          <SvgXml
            xml={safeXml} width="100%" height="100%" preserveAspectRatio="xMidYMid meet"
            accessible={false}
            onError={() => { Promise.resolve().then(() => setFailed(true)); }}
          />
        ) : (
          <Image
            source={{ uri: uri! }} style={StyleSheet.absoluteFill} resizeMode={resizeMode} accessible={false}
            onLoad={event => {
              const size = event.nativeEvent.source;
              if (validVisualSize(size)) callbacks.current.onIntrinsicSize?.(size);
              setLoaded(true);
            }}
            onError={() => setFailed(true)}
          />
        )}
        {status === 'loading' && (
          <View style={[StyleSheet.absoluteFill, styles.loadingBox]}>
            <Text style={styles.missingText}>טוען איור…</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export function isVisualSvg(uri?: string | null): boolean { return isSvgDataUri(uri); }

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', direction: 'ltr' },
  missingBox: {
    direction: 'ltr',
    borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.background2, alignItems: 'center', justifyContent: 'center', padding: 12,
  },
  loadingBox: { direction: 'ltr', backgroundColor: Colors.background2, alignItems: 'center', justifyContent: 'center', padding: 12 },
  missingText: { alignSelf: 'stretch',  fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
});
