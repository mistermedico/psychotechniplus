import React, { useRef, useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Animated, useWindowDimensions } from 'react-native';
import { Text } from "./HebrewText";
import { Question } from '../data/types';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../constants/theme';
import { useSettingsStore, FontSizeOption } from '../store/settingsStore';
import { detectDir, textAlign, questionTextStyle, formatQuestionText } from '../utils/textDirection';
import { ensureSpatialVisualAssets, isSpatialQuestion } from '../utils/spatialVisualAssets';
import { VisualImage } from './VisualImage';
import { ImageZoomButton, QuestionImage } from './QuestionImage';
import { imageFrameHeight, VisualLoadStatus } from '../utils/visualMedia';
import { shuffleOptionsSafely } from '../utils/optionOrder';
import { shuffleArray } from '../utils/shuffle';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { visualOptionLayout, visualPreviewTextStyle } from '../utils/visualPreview';
import type { VisualPreviewTextScale } from '../utils/visualPreview';

interface Props {
  question: Question;
  selectedId: string | null;
  revealed: boolean;
  onSelect: (id: string) => void;
  stableOptions?: boolean;
  /** Admin previews use the same rendering at an explicit mobile viewport width. */
  viewportWidth?: number;
  /** Admin-only text-size simulation; does not change persisted preferences. */
  previewTextScale?: VisualPreviewTextScale;
  onImageStatusChange?: (key: string, status: VisualLoadStatus) => void;
}

const fontSizeMap: Record<FontSizeOption, number> = {
  small: FontSize.base,
  medium: FontSize.lg,
  large: FontSize.xl,
};

export function QuestionCard({ question, selectedId, revealed, onSelect, stableOptions = false, viewportWidth, previewTextScale = 1, onImageStatusChange }: Props) {
  const { width, height } = useWindowDimensions();
  const compact = (viewportWidth ?? width) < 390 || (!viewportWidth && height < 680);
  const [cardWidth, setCardWidth] = useState(Math.max(240, (viewportWidth ?? width) - 32));
  const [failedAssets, setFailedAssets] = useState<string[]>([]);
  const reducedMotion = useReducedMotion();
  const displayQuestion = isSpatialQuestion(question) ? ensureSpatialVisualAssets(question) : question;
  const isSpatial = isSpatialQuestion(displayQuestion);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  const {
    showDifficultyBadge,
    showEloOnQuestion,
    shuffleOptions,
    collapseReadingPassage,
    questionFontSize,
  } = useSettingsStore();

  // Stable shuffled options order — computed once per question.id
  const shuffledOptionsRef = useRef<typeof displayQuestion.options | null>(null);
  const lastQuestionIdRef = useRef<string | null>(null);

  if (lastQuestionIdRef.current !== displayQuestion.id) {
    lastQuestionIdRef.current = displayQuestion.id;
    shuffledOptionsRef.current = shuffleOptions && !stableOptions
      ? shuffleOptionsSafely(displayQuestion.options, shuffleArray, displayQuestion.explanation)
      : displayQuestion.options;
  }
  // Keep shuffled IDs stable while taking the current text/images after an admin edit.
  const orderedOptions = shuffledOptionsRef.current ?? displayQuestion.options;
  const displayOptions = orderedOptions
    .map(option => displayQuestion.options.find(current => current.id === option.id))
    .filter((option): option is Question['options'][number] => !!option);
  displayQuestion.options.forEach(option => {
    if (!displayOptions.some(current => current.id === option.id)) displayOptions.push(option);
  });

  const [passageExpanded, setPassageExpanded] = useState(!collapseReadingPassage);
  const recordImageStatus = useCallback((key: string, status: VisualLoadStatus) => {
    const scopedKey = `${question.id}:${key}`;
    setFailedAssets(previous => {
      const hadError = previous.includes(scopedKey);
      if (hadError === (status === 'error')) return previous;
      return status === 'error' ? [...previous, scopedKey] : previous.filter(item => item !== scopedKey);
    });
    onImageStatusChange?.(key, status);
  }, [question.id, onImageStatusChange]);

  // Reset passage expansion when question changes
  useEffect(() => {
    setPassageExpanded(!collapseReadingPassage);
  }, [displayQuestion.id, collapseReadingPassage]);

  useEffect(() => {
    if (reducedMotion) {
      fadeAnim.setValue(1);
      slideAnim.setValue(0);
      return;
    }
    fadeAnim.setValue(0);
    slideAnim.setValue(20);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, friction: 8, useNativeDriver: true }),
    ]).start();
  }, [displayQuestion.id, reducedMotion]);

  const getOptionStyle = (optId: string) => {
    if (!revealed) {
      return selectedId === optId ? styles.optionSelected : styles.optionDefault;
    }
    const opt = displayQuestion.options.find(o => o.id === optId);
    if (opt?.isCorrect) return styles.optionCorrect;
    if (selectedId === optId && !opt?.isCorrect) return styles.optionWrong;
    return styles.optionDefault;
  };

  const getOptionTextStyle = (optId: string) => {
    if (!revealed) {
      return selectedId === optId ? styles.optionTextSelected : styles.optionText;
    }
    const opt = displayQuestion.options.find(o => o.id === optId);
    if (opt?.isCorrect) return styles.optionTextCorrect;
    if (selectedId === optId && !opt?.isCorrect) return styles.optionTextWrong;
    return styles.optionText;
  };

  const getOptionIcon = (optId: string) => {
    if (!revealed) return '○';
    const opt = displayQuestion.options.find(o => o.id === optId);
    if (opt?.isCorrect) return '✓';
    if (selectedId === optId) return '✗';
    return '○';
  };

  const getOptionA11yLabel = (optId: string, baseLabel: string) => {
    if (failedAssets.includes(`${question.id}:option:${optId}`)) baseLabel += '. האיור לא נטען';
    if (!revealed) return baseLabel;
    const opt = displayQuestion.options.find(o => o.id === optId);
    if (opt?.isCorrect) return `${baseLabel} (תשובה נכונה)`;
    if (selectedId === optId) return `${baseLabel} (התשובה שלך — שגויה)`;
    return baseLabel;
  };

  const questionFontSize_ = fontSizeMap[questionFontSize];
  const scaledText = (fontSize: number, lineHeight: number) => visualPreviewTextStyle(fontSize, lineHeight, previewTextScale);
  const questionDir = detectDir(displayQuestion.questionText);
  const passageDir = displayQuestion.readingPassage ? detectDir(displayQuestion.readingPassage) : 'rtl';

  return (
    <Animated.View
      onLayout={event => setCardWidth(event.nativeEvent.layout.width)}
      style={[
        styles.container,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {/* Reading passage */}
      {displayQuestion.readingPassage && !isSpatial && (
        <View style={styles.passageBox}>
          <View style={styles.passageHeaderRow}>
            <Text style={[styles.passageLabel, scaledText(FontSize.sm, 20)]}>📖 קטע לקריאה</Text>
            {collapseReadingPassage && (
              <Pressable
                onPress={() => setPassageExpanded(v => !v)}
                accessibilityRole="button"
                accessibilityLabel={passageExpanded ? 'הסתר קטע קריאה' : 'הצג קטע קריאה'}
                accessibilityState={{ expanded: passageExpanded }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={({ pressed }) => [
                  styles.passageToggleBtn,
                  pressed && { opacity: 0.78 },
                ]}
              >
                <Text style={[styles.passageToggleText, scaledText(FontSize.xs, 16)]}>
                  {passageExpanded ? 'הסתר קטע' : 'הצג קטע'}
                </Text>
              </Pressable>
            )}
          </View>
          {passageExpanded && (
            <ScrollView style={styles.passageScroll} nestedScrollEnabled>
              <Text style={[styles.passageText, scaledText(FontSize.sm, 22), { textAlign: textAlign(displayQuestion.readingPassage ?? ''), writingDirection: passageDir }]}>
                {formatQuestionText(displayQuestion.readingPassage)}
              </Text>
            </ScrollView>
          )}
        </View>
      )}

      {/* Question text */}
      <View style={styles.questionBox}>
        {/* Badge row: difficulty + ELO */}
        {(showDifficultyBadge || showEloOnQuestion) && (
          <View style={styles.badgeRow}>
            {showDifficultyBadge && (
              <View style={styles.difficultyBadge}>
              <Text style={[styles.difficultyText, scaledText(FontSize.xs, 16)]}>רמה {displayQuestion.difficulty}</Text>
              </View>
            )}
            {showEloOnQuestion && (
              <View style={styles.eloBadge}>
                <Text style={[styles.eloText, scaledText(FontSize.xs, 16)]}>ELO {displayQuestion.psychometricStats.elo}</Text>
              </View>
            )}
          </View>
        )}
        {/* Instructions remain readable and scalable even when a copy is drawn in the SVG. */}
        <Text style={[styles.questionText, { fontSize: questionFontSize_, textAlign: textAlign(displayQuestion.questionText), writingDirection: questionDir }, scaledText(questionFontSize_, 28)]}>
          {formatQuestionText(displayQuestion.questionText)}
        </Text>
        {/* Question image */}
        {displayQuestion.mediaUrl && displayQuestion.mediaType === 'image' && (
          <QuestionImage
            uri={displayQuestion.mediaUrl}
            label={isSpatial ? 'איור לתרגיל חשיבה חזותית' : 'איור מלווה לשאלה'}
            previewTextScale={previewTextScale}
            onStatusChange={status => recordImageStatus('question', status)}
          />
        )}
        {isSpatial && <Text style={[styles.visualHint, scaledText(FontSize.sm, 20)]}>זהו תרגיל חזותי. אפשר להגדיל את האיור ואת כל החלופות.</Text>}
      </View>

      {/* Options */}
      {(() => {
        const allOptionsHaveImages = displayOptions.length > 0 && displayOptions.every(o => !!o.imageUrl);
        if (allOptionsHaveImages) {
          // A single column on narrow screens preserves detail. Geometric content is
          // never mirrored; only the surrounding controls follow the Hebrew order.
          return (
            <View style={styles.optionsGrid} accessibilityRole="radiogroup" accessibilityLabel="אפשרויות תשובה">
              {displayOptions.map((opt, index) => {
                const { singleColumn, cellWidth } = visualOptionLayout(cardWidth, compact);
                const optionLabel = opt.text?.trim() || `אפשרות ${index + 1}`;
                return (
                  <View
                    key={opt.id}
                    style={[
                      styles.optionGridCell,
                      { width: singleColumn ? '100%' : cellWidth },
                      getOptionStyle(opt.id),
                    ]}
                  >
                    <Pressable
                      onPress={() => !revealed && onSelect(opt.id)} disabled={revealed}
                      accessibilityRole="radio" accessibilityState={{ checked: selectedId === opt.id, disabled: revealed }}
                      aria-checked={selectedId === opt.id}
                      accessibilityLabel={getOptionA11yLabel(opt.id, optionLabel)}
                      style={({ pressed }) => [styles.imageAnswer, pressed && !revealed && { opacity: 0.85 }]}
                    >
                      <VisualImage
                        uri={opt.imageUrl} decorative accessibilityLabel={`איור באפשרות ${index + 1}`}
                        style={[styles.optionGridImage, { height: imageFrameHeight(cellWidth - 20, null, 'option') }]}
                        resizeMode="contain" onStatusChange={status => recordImageStatus(`option:${opt.id}`, status)}
                      />
                      <Text style={[styles.optionGridText, getOptionTextStyle(opt.id), scaledText(FontSize.sm, 20), questionTextStyle(optionLabel)]}>
                        {formatQuestionText(optionLabel)}
                      </Text>
                      <Text style={[styles.optionGridIcon, getOptionTextStyle(opt.id), scaledText(FontSize.sm, 20)]}>
                        {getOptionIcon(opt.id)}
                      </Text>
                    </Pressable>
                    <ImageZoomButton uri={opt.imageUrl!} label={`האיור באפשרות ${index + 1}`} previewTextScale={previewTextScale} />
                  </View>
                );
              })}
            </View>
          );
        }

        // Normal list layout (with optional thumbnail)
        return (
          <View style={styles.optionsContainer} accessibilityRole="radiogroup" accessibilityLabel="אפשרויות תשובה">
            {displayOptions.map((opt, index) => {
              const optDir = detectDir(opt.text);
              // Position answer controls on the prompt's reading edge. The
              // direction inside a number or expression stays mathematical.
              const rightEdge = questionDir === 'rtl' || optDir === 'rtl';
              return (
                <View key={opt.id}>
                <Pressable
                  onPress={() => !revealed && onSelect(opt.id)}
                  disabled={revealed}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedId === opt.id, disabled: revealed }}
                  aria-checked={selectedId === opt.id}
                  accessibilityLabel={getOptionA11yLabel(opt.id, opt.text?.trim() || `אפשרות ${index + 1}`)}
                  style={({ pressed }) => [
                    styles.optionBase,
                    getOptionStyle(opt.id),
                    { direction: 'ltr', flexDirection: rightEdge ? 'row-reverse' : 'row' },
                    pressed && !revealed && { transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <View style={[styles.optionIconBox, getOptionStyle(opt.id)]}>
                    <Text style={[getOptionTextStyle(opt.id), scaledText(FontSize.base, 22)]}>{getOptionIcon(opt.id)}</Text>
                  </View>
                  <Text style={[styles.optionTextBase, getOptionTextStyle(opt.id), scaledText(FontSize.base, 22), { textAlign: rightEdge ? 'right' : 'left', writingDirection: optDir }]}>
                    {formatQuestionText(opt.text)}
                  </Text>
                  {opt.imageUrl && (
                    <VisualImage
                      uri={opt.imageUrl}
                      style={styles.optionThumbnail}
                      decorative accessibilityLabel={`איור באפשרות ${index + 1}`}
                      resizeMode="contain" onStatusChange={status => recordImageStatus(`option:${opt.id}`, status)}
                    />
                  )}
                </Pressable>
                {opt.imageUrl && <ImageZoomButton uri={opt.imageUrl} label={`האיור באפשרות ${index + 1}`} previewTextScale={previewTextScale} />}
                </View>
              );
            })}
          </View>
        );
      })()}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0, maxWidth: '100%' },

  passageBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 14,
    marginBottom: 14,
    borderRightWidth: 3,
    borderRightColor: Colors.primary,
  },
  passageHeaderRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  passageLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.primary,
    textAlign: 'right',
  },
  passageToggleBtn: {
    backgroundColor: Colors.primaryLighter,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  passageToggleText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.primary,
  },
  passageScroll: { maxHeight: 120 },
  passageText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.text,
    lineHeight: 22,
  },

  questionBox: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: 16,
    marginBottom: 16,
    ...Shadow.md,
  },
  badgeRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    gap: 6,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  difficultyBadge: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.primaryLighter,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  difficultyText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.primary,
  },
  eloBadge: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  eloText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.warning,
  },
  questionText: {
    fontFamily: FontFamily.semiBold,
    color: Colors.text,
    lineHeight: 28,
  },

  visualHint: { marginTop: 8, fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 20, textAlign: 'right', writingDirection: 'rtl' },

  optionsContainer: { gap: 10, minWidth: 0, maxWidth: '100%' },

  // Two columns only when both illustration cards have enough usable width.
  optionsGrid: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionGridCell: {
    direction: 'ltr',
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    padding: 8,
    alignItems: 'center',
    minHeight: 44,
  },
  imageAnswer: { direction: 'ltr', alignSelf: 'stretch', alignItems: 'center', minHeight: 44, minWidth: 0 },
  optionGridImage: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    marginBottom: 4,
  },
  optionGridText: {
    alignSelf: 'stretch',
    maxWidth: '100%',
    flexShrink: 1,
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    marginTop: 2,
  },
  optionGridIcon: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    marginTop: 4,
  },

  optionThumbnail: {
    width: 80,
    height: 80,
    backgroundColor: '#FFFFFF',
  },

  optionBase: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderRadius: Radius.lg,
    padding: 14,
    borderWidth: 1.5,
    gap: 12,
    minHeight: 56,
  },
  optionDefault: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  optionSelected: {
    backgroundColor: Colors.primaryLighter,
    borderColor: Colors.primary,
  },
  optionCorrect: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.success,
  },
  optionWrong: {
    backgroundColor: Colors.dangerLight,
    borderColor: Colors.danger,
  },

  optionIconBox: {
    direction: 'ltr',
    minWidth: 28,
    minHeight: 28,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
    backgroundColor: 'transparent',
  },

  optionTextBase: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
  },
  optionText: { color: Colors.text },
  optionTextSelected: { color: Colors.primary },
  optionTextCorrect: { color: Colors.success },
  optionTextWrong: { color: Colors.danger },
});
