import React, { useState } from 'react';
import {
  Image,
  type ImageProps,
  StyleSheet,
  type ViewStyle,
  View,
} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { colors } from '../../theme/colors';
import { resolveMobileImageUri } from '../../utils/mobile-image';

const RemoteImage = ({ source, style, onError, ...props }: ImageProps) => {
  const hasUriSource =
    source &&
    typeof source === 'object' &&
    !Array.isArray(source) &&
    'uri' in source;
  const uri =
    hasUriSource && typeof source.uri === 'string' ? source.uri : '';
  const resolvedUri = uri ? resolveMobileImageUri(uri) : '';
  const [failedSource, setFailedSource] = useState('');
  const imageStyle = StyleSheet.flatten(style);
  const capRadius = (radius: number | string | undefined) =>
    typeof radius === 'number' ? Math.min(radius, 8) : radius;
  const cappedStyle = imageStyle
    ? {
        ...imageStyle,
        borderRadius: capRadius(imageStyle.borderRadius),
        borderTopLeftRadius: capRadius(imageStyle.borderTopLeftRadius),
        borderTopRightRadius: capRadius(imageStyle.borderTopRightRadius),
        borderBottomLeftRadius: capRadius(imageStyle.borderBottomLeftRadius),
        borderBottomRightRadius: capRadius(imageStyle.borderBottomRightRadius),
      }
    : style;

  if (hasUriSource && (!resolvedUri || failedSource === resolvedUri)) {
    const fallbackImageStyle = StyleSheet.flatten(cappedStyle);
    const fallbackStyle: ViewStyle = {
      width: fallbackImageStyle?.width,
      height: fallbackImageStyle?.height,
      aspectRatio: fallbackImageStyle?.aspectRatio,
      borderRadius: fallbackImageStyle?.borderRadius,
      borderTopLeftRadius: fallbackImageStyle?.borderTopLeftRadius,
      borderTopRightRadius: fallbackImageStyle?.borderTopRightRadius,
      borderBottomLeftRadius: fallbackImageStyle?.borderBottomLeftRadius,
      borderBottomRightRadius: fallbackImageStyle?.borderBottomRightRadius,
      margin: fallbackImageStyle?.margin,
      alignSelf: fallbackImageStyle?.alignSelf,
    };
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={props.accessibilityLabel || 'Image unavailable'}
        style={[
          styles.fallback,
          { backgroundColor: colors.background },
          fallbackStyle,
        ]}
      >
        <Feather name="image" size={18} color={colors.icon} />
      </View>
    );
  }

  const resolvedSource =
    hasUriSource && typeof source === 'object' && !Array.isArray(source)
      ? { ...source, uri: resolvedUri }
      : source;

  return (
    <Image
      {...props}
      source={resolvedSource}
      style={cappedStyle}
      onError={event => {
        if (resolvedUri) setFailedSource(resolvedUri);
        onError?.(event);
      }}
    />
  );
};

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default RemoteImage;
