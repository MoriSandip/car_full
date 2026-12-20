
import React, {useEffect, useRef} from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Platform,
  TouchableOpacity,
  View,
} from 'react-native';

import {IBottomSheetProps} from './BottomSheet.props';
import styles from './BottomSheet.styles';
import {motion, useReducedMotion} from '../mobile/motion';

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

export const BottomSheet = ({
  visible,
  setVisible,
  onClose,
  children,
}: IBottomSheetProps) => {
  const reduceMotion = useReducedMotion();
  const wasVisible = useRef(visible);
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (wasVisible.current && !visible) {
      onClose?.();
    }
    wasVisible.current = visible;
  }, [onClose, visible]);

  useEffect(() => {
    backdropOpacity.stopAnimation();
    if (reduceMotion) {
      backdropOpacity.setValue(visible ? 1 : 0);
      return;
    }
    const animation = Animated.timing(backdropOpacity, {
      toValue: visible ? 1 : 0,
      duration: visible
        ? motion.duration.component
        : motion.duration.dismissal,
      easing: visible ? motion.easing.enter : motion.easing.exit,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [backdropOpacity, reduceMotion, visible]);

  const closeSheet = () => {
    Keyboard.dismiss();
    setVisible(false);
  };

  return (
    <Modal
      presentationStyle="overFullScreen"
      animationType={reduceMotion ? 'none' : 'slide'}
      transparent
      visible={visible}
      onRequestClose={closeSheet}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoiding}>
        <AnimatedTouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close bottom sheet"
          onPress={closeSheet}
          style={[styles.dim, {opacity: backdropOpacity}]}
        />

        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            {children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
