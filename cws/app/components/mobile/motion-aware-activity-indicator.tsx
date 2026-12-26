import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
} from 'react-native';
import {useReducedMotion} from './motion';

type Props = {
  color: string;
  size?: 'small' | 'large' | number;
  accessibilityLabel?: string;
};

const MotionAwareActivityIndicator = ({
  color,
  size = 'small',
  accessibilityLabel = 'Loading',
}: Props) => {
  const reduceMotion = useReducedMotion();
  const iconSize =
    typeof size === 'number' ? size : size === 'large' ? 28 : 18;
  const containerSize = Math.max(iconSize, size === 'large' ? 36 : 20);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={[styles.frame, {width: containerSize, height: containerSize}]}
    >
      {reduceMotion ? (
        <View
          accessible={false}
          style={[
            styles.staticIndicator,
            {
              width: iconSize * 0.72,
              height: iconSize * 0.72,
              borderColor: color,
            },
          ]}
        />
      ) : (
        <ActivityIndicator accessible={false} size={size} color={color} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  staticIndicator: {
    borderWidth: 2,
    borderRadius: 1000,
    opacity: 0.7,
  },
});

export default MotionAwareActivityIndicator;
