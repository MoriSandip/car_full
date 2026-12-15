import React from 'react';
import {
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  TextStyle,
  View,
  ViewProps,
  ViewStyle,
} from 'react-native';
import { useMobileSettings } from '../../settings/mobile-settings';
import { translateText } from '../../settings/translations';

type Palette = ReturnType<typeof useMobileSettings>['palette'];

const colorMap = (palette: Palette, property: string, value: unknown) => {
  if (typeof value !== 'string') return value;
  const normalized = value.toLowerCase();
  const isText = property === 'color';
  if (isText && normalized === '#ffffff') return '#FFFFFF';
  if (normalized === '#fff5f4') return palette.dangerSoft;
  if (normalized === '#f2f4f6') return palette.canvas;
  if (normalized === '#e96c2c' || normalized === '#ff8f3a') {
    return palette.warning;
  }
  if (normalized === '#087f68' || normalized === '#066a74') {
    return palette.primary;
  }
  if (normalized === '#075f51') return palette.primaryDark;
  if (
    normalized === '#18312e' ||
    normalized === '#172b3a' ||
    normalized === '#173044' ||
    normalized === '#102334' ||
    normalized === '#26343b' ||
    normalized === '#34495a'
  ) {
    return palette.ink;
  }
  if (
    normalized === '#71817b' ||
    normalized === '#647887' ||
    normalized === '#8797a5' ||
    normalized === '#607386' ||
    normalized === '#667983' ||
    normalized === '#aab8c2' ||
    normalized === '#9aaab1'
  ) {
    return palette.muted;
  }
  if (
    normalized === '#dde7e3' ||
    normalized === '#e2eaf0' ||
    normalized === '#d7e6df' ||
    normalized === '#d8e7e1' ||
    normalized === '#e4ece8'
  ) {
    return palette.border;
  }
  if (
    normalized === '#f2f6f3' ||
    normalized === '#f3f6f9' ||
    normalized === '#f4f7fa' ||
    normalized === '#e8eef1'
  ) {
    return palette.canvas;
  }
  if (
    normalized === '#edf6f1' ||
    normalized === '#e6f3f4'
  ) {
    return palette.paleBlue;
  }
  if (normalized === '#b42318') return palette.danger;
  if (normalized === '#13795b') return palette.success;
  if (normalized === '#fdecea') return palette.dangerSoft;
  if (normalized === '#e8f5ee') return palette.successSoft;
  if (normalized === '#fff4de') return palette.warningSoft;
  if (normalized === '#ffffff') return palette.surface;
  if (normalized === '#fafcfb' || normalized === '#f1f4f6') {
    return palette.surfaceMuted;
  }
  return value;
};

const themeStyle = <T extends ViewStyle | TextStyle>(
  style: StyleProp<T>,
  palette: Palette,
  input = false,
): StyleProp<T> => {
  const flattened = StyleSheet.flatten(style);
  if (!flattened) return style;
  const themed = { ...flattened } as Record<string, unknown>;
  [
    'color',
    'backgroundColor',
    'borderColor',
    'borderTopColor',
    'borderBottomColor',
    'borderLeftColor',
    'borderRightColor',
  ].forEach(property => {
    if (property in themed) {
      themed[property] = colorMap(palette, property, themed[property]);
    }
  });
  if (typeof themed.borderRadius === 'number') {
    themed.borderRadius = input
      ? Math.min(8, themed.borderRadius)
      : Math.min(12, themed.borderRadius);
  }
  return themed as T;
};

const localizeChildren = (
  children: React.ReactNode,
  language: 'en' | 'hi',
): React.ReactNode => {
  if (typeof children === 'string') {
    return translateText(language, children);
  }
  if (Array.isArray(children)) {
    return children.map((child, index) =>
      React.isValidElement(child)
        ? child
        : <React.Fragment key={index}>{localizeChildren(child, language)}</React.Fragment>,
    );
  }
  return children;
};

export const ThemedText = React.forwardRef<
  React.ElementRef<typeof Text>,
  TextProps
>((props, ref) => {
  const { palette, language } = useMobileSettings();
  return (
    <Text
      {...props}
      ref={ref}
      style={themeStyle(props.style, palette)}
    >
      {localizeChildren(props.children, language)}
    </Text>
  );
});

export const ThemedView = React.forwardRef<
  React.ElementRef<typeof View>,
  ViewProps
>((props, ref) => {
  const { palette } = useMobileSettings();
  return (
    <View
      {...props}
      ref={ref}
      style={themeStyle(props.style, palette)}
    />
  );
});

export const ThemedPressable = React.forwardRef<
  React.ElementRef<typeof Pressable>,
  PressableProps
>((props, ref) => {
  const { palette } = useMobileSettings();
  const styleProp = props.style;
  const style =
    typeof styleProp === 'function'
      ? (state: {pressed: boolean}) =>
          themeStyle(
            (styleProp as (state: {pressed: boolean}) => StyleProp<ViewStyle>)(
              state,
            ),
            palette,
          )
      : themeStyle(styleProp, palette);
  return (
    <Pressable {...props} ref={ref} style={style as PressableProps['style']} />
  );
});

export const ThemedTextInput = React.forwardRef<
  React.ElementRef<typeof TextInput>,
  TextInputProps
>((props, ref) => {
  const { palette, language } = useMobileSettings();
  return (
    <TextInput
      {...props}
      ref={ref}
      placeholder={
        props.placeholder
          ? translateText(language, props.placeholder)
          : props.placeholder
      }
      placeholderTextColor={props.placeholderTextColor ?? palette.muted}
      style={themeStyle(props.style, palette, true)}
    />
  );
});
