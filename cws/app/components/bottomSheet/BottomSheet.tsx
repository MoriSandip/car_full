
import React, {useEffect, useRef} from 'react';
import {
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Platform,
  TouchableOpacity,
  View,
} from 'react-native';

import {IBottomSheetProps} from './BottomSheet.props';
import styles from './BottomSheet.styles';
import {useReducedMotion} from '../mobile/motion';

export const BottomSheet = ({
  visible,
  setVisible,
  onClose,
  children,
}: IBottomSheetProps) => {
  const reduceMotion = useReducedMotion();
  const wasVisible = useRef(visible);

  useEffect(() => {
    if (wasVisible.current && !visible) {
      onClose?.();
    }
    wasVisible.current = visible;
  }, [onClose, visible]);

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
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close bottom sheet"
          onPress={closeSheet}
          style={styles.dim}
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
