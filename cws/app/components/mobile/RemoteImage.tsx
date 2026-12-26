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

  if (hasUriSource && (!resolvedUri || failedSource === resolvedUri)) {
    const imageStyle = StyleSheet.flatten(style);
    const fallbackStyle: ViewStyle = {
      width: imageStyle?.width,
      height: imageStyle?.height,
      aspectRatio: imageStyle?.aspectRatio,
      borderRadius: imageStyle?.borderRadius,
      margin: imageStyle?.margin,
      alignSelf: imageStyle?.alignSelf,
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
      style={style}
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
