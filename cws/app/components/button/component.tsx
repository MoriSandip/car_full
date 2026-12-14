import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, Text} from 'react-native';
import {createStyles} from './button.styles';
import {IButtonProps} from './IButton.props';
import {motion, useReducedMotion} from '../mobile/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const Button = ({
  text,
  textStyles,
  buttonStyles,
  onPress,
  component,
}: IButtonProps) => {
  const styles = createStyles();
  const reduceMotion = useReducedMotion();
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
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => animateScale(0.98)}
      onPressOut={() => animateScale(1)}
      style={[
        styles.container,
        {transform: [{scale}]},
        buttonStyles,
      ]}
    >
      {component}
      <Text style={[styles.text, textStyles]}>{text}</Text>
    </AnimatedPressable>
  );
};

export default Button;
