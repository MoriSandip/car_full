import React, {useEffect, useRef} from 'react';
import {Animated, TouchableOpacity, Text} from 'react-native';
import {createStyles} from './button.styles';
import {IButtonProps} from './IButton.props';
import {motion, useReducedMotion} from '../mobile/motion';
import MotionAwareActivityIndicator from '../mobile/motion-aware-activity-indicator';
import {useLoadingPress} from '../mobile/use-loading-press';

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

const Button = ({
  text,
  textStyles,
  buttonStyles,
  onPress,
  component,
  loading = false,
  disabled = false,
}: IButtonProps) => {
  const styles = createStyles();
  const reduceMotion = useReducedMotion();
  const action = useLoadingPress(onPress, loading, disabled);
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => () => scale.stopAnimation(), [scale]);
  const animateScale = (toValue: number) => {
    if (reduceMotion) return;
    scale.stopAnimation();
    Animated.spring(scale, {
      toValue,
      ...motion.spring.press,
      useNativeDriver: true,
    }).start();
  };
  return (
    <AnimatedTouchableOpacity
      accessibilityRole="button"
      accessibilityState={{
        disabled: action.isDisabled,
        busy: action.isLoading,
      }}
      onPress={action.onPress}
      disabled={action.isDisabled}
      activeOpacity={1}
      onPressIn={() => animateScale(0.98)}
      onPressOut={() => animateScale(1)}
      style={[
        styles.container,
        {transform: [{scale}]},
        buttonStyles,
        styles.containerBlack,
      ]}
    >
      {action.isLoading ? (
        <MotionAwareActivityIndicator color="#FFFFFF" />
      ) : (
        component
      )}
      <Text style={[styles.text, textStyles, styles.textWhite]}>{text}</Text>
    </AnimatedTouchableOpacity>
  );
};

export default Button;
