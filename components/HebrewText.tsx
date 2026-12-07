import React, { forwardRef } from 'react';
import {
  Text as NativeText, TextInput as NativeTextInput, Platform, StyleSheet,
  type TextProps, type TextInputProps, type TextStyle,
} from 'react-native';
import { detectDir, formatQuestionText } from '../utils/textDirection';

type Direction = 'rtl' | 'ltr';
type DirectionProp = { direction?: Direction | 'auto' };
export type Text = NativeText;
export type TextInput = NativeTextInput;

function childText(children: React.ReactNode): string {
  return React.Children.toArray(children).map(child => {
    if (typeof child === 'string' || typeof child === 'number') return String(child);
    return React.isValidElement<{children?: React.ReactNode}>(child) ? childText(child.props.children) : '';
  }).join('');
}

function displayChildren(children: React.ReactNode, direction: Direction): React.ReactNode {
  const parts: React.ReactNode[] = [];
  for (const child of React.Children.toArray(children)) {
    const previous = parts[parts.length - 1];
    if ((typeof child === 'string' || typeof child === 'number') && typeof previous === 'string') {
      parts[parts.length - 1] = previous + String(child);
    } else {
      parts.push(typeof child === 'number' ? String(child) : child);
    }
  }
  // React splits interpolation into adjacent nodes. Format their complete run
  // together: isolating `5` and `/10` separately reverses those two RTL chunks.
  return parts.map(child => {
    if (direction !== 'rtl' || (typeof child !== 'string' && typeof child !== 'number')) return child;
    const value = String(child);
    // Isolate Latin/numeric fragments in Hebrew prose, without changing input
    // values or the order of standalone arithmetic, sequences and symbols.
    if (detectDir(value) === 'rtl') return formatQuestionText(value);
    if (/[A-Za-z0-9]/.test(value) && !/[\u2066-\u2069]/.test(value)) return '\u2066' + value + '\u2069';
    return child;
  });
}

export function resolvedTextStyle(value: string, style: TextStyle = {}, requested?: Direction | 'auto'): TextStyle {
  const direction = requested && requested !== 'auto' ? requested
    : style.writingDirection && style.writingDirection !== 'auto' ? style.writingDirection
    : detectDir(value);
  // Deliberate centered controls/metrics remain centered; prose aligns to its
  // reading edge even when a legacy style or the device language says otherwise.
  const textAlign = style.textAlign === 'center' || style.textAlign === 'justify'
    ? style.textAlign : direction === 'rtl' ? 'right' : style.textAlign === 'right' ? 'right' : 'left';
  return { writingDirection: direction, textAlign };
}

export const Text = forwardRef<NativeText, TextProps & DirectionProp>(function Text(
  { children, style, direction, ...props }, ref,
) {
  const resolved = resolvedTextStyle(childText(children), StyleSheet.flatten(style), direction);
  // iOS RN 0.76 swaps left/right textAlign when Yoga's layout direction is
  // RTL. Keep physical alignment stable, independently of paragraph bidi.
  return <NativeText {...props} ref={ref}
    {...(Platform.OS === 'web' ? { dir: resolved.writingDirection } : {})}
    style={[style, resolved, Platform.OS !== 'web' && { direction: 'ltr' }]}>{displayChildren(children, resolved.writingDirection as Direction)}</NativeText>;
});

export function inputDirection(props: TextInputProps & DirectionProp): Direction {
  if (props.direction && props.direction !== 'auto') return props.direction;
  const explicit = StyleSheet.flatten(props.style)?.writingDirection;
  if (explicit && explicit !== 'auto') return explicit;
  const keyboard = props.keyboardType ?? '';
  const content = props.textContentType ?? '';
  const mode = props.inputMode ?? '';
  if (props.secureTextEntry || ['email-address','url','numeric','number-pad','decimal-pad','phone-pad','ascii-capable','numbers-and-punctuation'].includes(keyboard)
    || ['email','url','numeric','decimal','tel'].includes(mode)
    || ['emailAddress','URL','telephoneNumber','username','password','newPassword','oneTimeCode','creditCardNumber'].includes(content)) return 'ltr';
  return detectDir(props.value || props.defaultValue || props.placeholder || '');
}

export const TextInput = forwardRef<NativeTextInput, TextInputProps & DirectionProp>(function TextInput(
  { style, direction, ...props }, ref,
) {
  const dir = inputDirection({ ...props, style, direction });
  const alignment = StyleSheet.flatten(style)?.textAlign;
  return <NativeTextInput {...props} ref={ref}
    {...(Platform.OS === 'web' ? { dir } : {})}
    style={[style, { writingDirection: dir, textAlign: alignment === 'center' ? 'center' : dir === 'rtl' ? 'right' : 'left' }, Platform.OS !== 'web' && { direction: 'ltr' }]} />;
});
