import React from 'react';
import {
  TouchableOpacity,
  TouchableOpacityProps,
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
  if (
    normalized === '#087f68' ||
    normalized === '#066a74' ||
    normalized === '#087f8c' ||
    normalized === '#2c7894' ||
    normalized === '#216b85' ||
    normalized === '#28758f' ||
    normalized === '#246d87' ||
    normalized === '#1f5f79' ||
    normalized === '#1d607b' ||
    normalized === '#39728a' ||
    normalized === '#28768c'
  ) {
    return palette.primary;
  }
  if (normalized === '#075f51' || normalized === '#075b66') {
    return palette.primaryDark;
  }
  if (
    normalized === '#18312e' ||
    normalized === '#16333c' ||
    normalized === '#172b3a' ||
    normalized === '#172b43' ||
    normalized === '#173044' ||
    normalized === '#1b2f46' ||
    normalized === '#102334' ||
    normalized === '#26343b' ||
    normalized === '#34495a'
  ) {
    return palette.ink;
  }
  if (
    normalized === '#71817b' ||
    normalized === '#647887' ||
    normalized === '#8492a4' ||
    normalized === '#8797a5' ||
    normalized === '#78889a' ||
    normalized === '#8493a4' ||
    normalized === '#607386' ||
    normalized === '#536276' ||
    normalized === '#778699' ||
    normalized === '#667983' ||
    normalized === '#aab8c2' ||
    normalized === '#9aaab1' ||
    normalized === '#647c84' ||
    normalized === '#a5bac0'
  ) {
    return palette.muted;
  }
  if (
    normalized === '#dde7e3' ||
    normalized === '#e2eaf0' ||
    normalized === '#e1e7ef' ||
    normalized === '#d7e6df' ||
    normalized === '#d8e7e1' ||
    normalized === '#e4ece8' ||
    normalized === '#dce7ea' ||
    normalized === '#c6d9de'
  ) {
    return palette.border;
  }
  if (
    normalized === '#f2f6f3' ||
    normalized === '#f3f6f9' ||
    normalized === '#f4f7fa' ||
    normalized === '#e8edf3' ||
    normalized === '#e8eef1' ||
    normalized === '#f3f7f9' ||
    normalized === '#f8fbfc'
  ) {
    return palette.canvas;
  }
  if (
    normalized === '#edf6f1' ||
    normalized === '#e6f3f4' ||
    normalized === '#f1f8fa' ||
    normalized === '#ddeef2' ||
    normalized === '#eaf3f5' ||
    normalized === '#e8f1f5'
  ) {
    return palette.paleBlue;
  }
  if (normalized === '#176b8a' || normalized === '#7cc8e0') {
    return palette.info;
  }
  if (normalized === '#e8f4f8' || normalized === '#173641') {
    return palette.infoSoft;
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
  [
    'borderRadius',
    'borderTopLeftRadius',
    'borderTopRightRadius',
    'borderBottomLeftRadius',
    'borderBottomRightRadius',
  ].forEach(property => {
    const radius = themed[property];
    if (typeof radius === 'number') {
      themed[property] = Math.min(8, radius);
    }
  });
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

export const ThemedTouchableOpacity = React.forwardRef<
  React.ElementRef<typeof TouchableOpacity>,
  TouchableOpacityProps
>((props, ref) => {
  const { palette } = useMobileSettings();
  return (
    <TouchableOpacity
      {...props}
      ref={ref}
      style={themeStyle<ViewStyle>(
        props.style as StyleProp<ViewStyle>,
        palette,
      )}
    />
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
      style={themeStyle(props.style, palette)}
    />
  );
});
