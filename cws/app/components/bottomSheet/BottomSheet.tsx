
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
import {useMobilePalette} from '../../theme/mobile-theme';

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

export const BottomSheet = ({
  visible,
  setVisible,
  onClose,
  children,
}: IBottomSheetProps) => {
  const reduceMotion = useReducedMotion();
  const palette = useMobilePalette();
  const wasVisible = useRef(visible);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    if (wasVisible.current && !visible) {
      onClose?.();
    }
    wasVisible.current = visible;
  }, [onClose, visible]);

  useEffect(() => {
    backdropOpacity.stopAnimation();
    sheetTranslateY.stopAnimation();
    if (reduceMotion) {
      backdropOpacity.setValue(visible ? 1 : 0);
      sheetTranslateY.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: visible ? 1 : 0,
        duration: visible
          ? motion.duration.component
          : motion.duration.dismissal,
        easing: visible ? motion.easing.enter : motion.easing.exit,
        useNativeDriver: true,
      }),
      Animated.spring(sheetTranslateY, {
        toValue: visible ? 0 : 24,
        stiffness: 320,
        damping: 28,
        mass: 0.8,
        useNativeDriver: true,
      }),
    ]).start();
    return () => {
      backdropOpacity.stopAnimation();
      sheetTranslateY.stopAnimation();
    };
  }, [backdropOpacity, reduceMotion, sheetTranslateY, visible]);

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
          <Animated.View
            style={[
              styles.sheet,
              {
                backgroundColor: palette.surface,
                transform: [{translateY: sheetTranslateY}],
              },
            ]}
          >
            {children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
