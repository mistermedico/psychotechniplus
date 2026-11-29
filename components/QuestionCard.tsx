import React, { useRef, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Animated, useWindowDimensions,
} from 'react-native';
import { Question } from '../data/types';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius, Shadow, Spacing } from '../constants/theme';
import { useSettingsStore, FontSizeOption } from '../store/settingsStore';
import { detectDir, textAlign } from '../utils/textDirection';
import { ensureSpatialVisualAssets, isSpatialQuestion } from '../utils/spatialVisualAssets';
import { imageShowsQuestionText } from '../utils/svgTitle';
import { VisualImage } from './VisualImage';
import { shuffleOptionsSafely } from '../utils/optionOrder';
import { shuffleArray } from '../utils/shuffle';
import { useReducedMotion } from '../hooks/useReducedMotion';

interface Props {
  question: Question;
  selectedId: string | null;
  revealed: boolean;
  onSelect: (id: string) => void;
  stableOptions?: boolean;
}

const fontSizeMap: Record<FontSizeOption, number> = {
  small: FontSize.base,
  medium: FontSize.lg,
  large: FontSize.xl,
};

export function QuestionCard({ question, selectedId, revealed, onSelect, stableOptions = false }: Props) {
  const { width, height } = useWindowDimensions();
  const compact = width < 390 || height < 680;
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
      ? shuffleOptionsSafely(displayQuestion.options, shuffleArray)
      : displayQuestion.options;
  }
  const displayOptions = shuffledOptionsRef.current ?? displayQuestion.options;

  const [passageExpanded, setPassageExpanded] = useState(!collapseReadingPassage);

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
    if (!revealed) return baseLabel;
    const opt = displayQuestion.options.find(o => o.id === optId);
    if (opt?.isCorrect) return `${baseLabel} (תשובה נכונה)`;
    if (selectedId === optId) return `${baseLabel} (התשובה שלך — שגויה)`;
    return baseLabel;
  };

  const questionFontSize_ = fontSizeMap[questionFontSize];
  const questionDir = detectDir(displayQuestion.questionText);
  const passageDir = displayQuestion.readingPassage ? detectDir(displayQuestion.readingPassage) : 'rtl';

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {/* Reading passage */}
      {displayQuestion.readingPassage && !isSpatial && (
        <View style={styles.passageBox}>
          <View style={styles.passageHeaderRow}>
            <Text style={styles.passageLabel}>📖 קטע לקריאה</Text>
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
                <Text style={styles.passageToggleText}>
                  {passageExpanded ? 'הסתר קטע' : 'הצג קטע'}
                </Text>
              </Pressable>
            )}
          </View>
          {passageExpanded && (
            <ScrollView style={styles.passageScroll} nestedScrollEnabled>
              <Text style={[styles.passageText, { textAlign: textAlign(displayQuestion.readingPassage ?? ''), writingDirection: passageDir }]}>
                {displayQuestion.readingPassage}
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
              <Text style={styles.difficultyText}>רמה {displayQuestion.difficulty}</Text>
              </View>
            )}
            {showEloOnQuestion && (
              <View style={styles.eloBadge}>
                <Text style={styles.eloText}>ELO {displayQuestion.psychometricStats.elo}</Text>
              </View>
            )}
          </View>
        )}
        {/* Spatial questions used to hide their text entirely, which hid the instructions of
            image-only questions (e.g. "rotate 90°, mirror, then rotate 180°"). Show the text
            unless the image itself already draws exactly the same question. */}
        {!(isSpatial && imageShowsQuestionText(displayQuestion.questionText, displayQuestion.mediaUrl)) && (
          <Text style={[styles.questionText, { fontSize: questionFontSize_, textAlign: textAlign(displayQuestion.questionText), writingDirection: questionDir }]}>
            {displayQuestion.questionText}
          </Text>
        )}
        {/* Question image */}
        {displayQuestion.mediaUrl && displayQuestion.mediaType === 'image' && (
          <VisualImage
            uri={displayQuestion.mediaUrl}
            style={[
              styles.questionImage,
              compact && styles.questionImageCompact,
              isSpatial && styles.spatialQuestionImage,
              isSpatial && compact && styles.spatialQuestionImageCompact,
            ]}
            resizeMode="contain"
          />
        )}
      </View>

      {/* Options */}
      {(() => {
        const allOptionsHaveImages = displayOptions.length > 0 && displayOptions.every(o => !!o.imageUrl);
        if (allOptionsHaveImages) {
          // 2×2 grid layout
          return (
            <View style={styles.optionsGrid}>
              {displayOptions.map((opt, index) => {
                const isTextEmpty = !opt.text || !opt.text.trim();
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => !revealed && onSelect(opt.id)}
                    disabled={revealed}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selectedId === opt.id, disabled: revealed }}
                    accessibilityLabel={getOptionA11yLabel(opt.id, opt.text?.trim() || `אפשרות ${index + 1}`)}
                    style={({ pressed }) => [
                      styles.optionGridCell,
                      compact && styles.optionGridCellCompact,
                      getOptionStyle(opt.id),
                      pressed && !revealed && { opacity: 0.85 },
                    ]}
                  >
                    <VisualImage
                      uri={opt.imageUrl}
                      style={styles.optionGridImage}
                      resizeMode="contain"
                    />
                    {!isTextEmpty && (
                      <Text style={[styles.optionGridText, getOptionTextStyle(opt.id)]}>
                        {opt.text}
                      </Text>
                    )}
                    <Text style={[styles.optionGridIcon, getOptionTextStyle(opt.id)]}>
                      {getOptionIcon(opt.id)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          );
        }

        // Normal list layout (with optional thumbnail)
        return (
          <View style={styles.optionsContainer}>
            {displayOptions.map((opt, index) => {
              const optDir = detectDir(opt.text);
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => !revealed && onSelect(opt.id)}
                  disabled={revealed}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedId === opt.id, disabled: revealed }}
                  accessibilityLabel={getOptionA11yLabel(opt.id, opt.text?.trim() || `אפשרות ${index + 1}`)}
                  style={({ pressed }) => [
                    styles.optionBase,
                    getOptionStyle(opt.id),
                    { flexDirection: optDir === 'rtl' ? 'row-reverse' : 'row' },
                    pressed && !revealed && { transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <View style={[styles.optionIconBox, getOptionStyle(opt.id)]}>
                    <Text style={getOptionTextStyle(opt.id)}>{getOptionIcon(opt.id)}</Text>
                  </View>
                  <Text style={[styles.optionTextBase, getOptionTextStyle(opt.id), { textAlign: textAlign(opt.text), writingDirection: optDir }]}>
                    {opt.text}
                  </Text>
                  {opt.imageUrl && (
                    <VisualImage
                      uri={opt.imageUrl}
                      style={styles.optionThumbnail}
                      resizeMode="cover"
                    />
                  )}
                </Pressable>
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

  questionImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginTop: 8,
  },
  questionImageCompact: { height: 170 },
  spatialQuestionImage: {
    height: 260,
    marginTop: 0,
  },
  spatialQuestionImageCompact: { height: 210 },

  optionsContainer: { gap: 10, minWidth: 0, maxWidth: '100%' },

  // 2×2 grid for image options
  optionsGrid: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionGridCell: {
    width: '48%',
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    padding: 8,
    alignItems: 'center',
    minHeight: 44,
  },
  optionGridCellCompact: {
    width: '100%',
  },
  optionGridImage: {
    width: '100%',
    height: 110,
    borderRadius: Radius.md,
    marginBottom: 4,
  },
  optionGridText: {
    maxWidth: '100%',
    flexShrink: 1,
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    textAlign: 'center',
    marginTop: 2,
  },
  optionGridIcon: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    marginTop: 4,
  },

  optionThumbnail: {
    width: 60,
    height: 60,
    borderRadius: Radius.sm,
  },

  optionBase: {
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
    width: 28,
    height: 28,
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
