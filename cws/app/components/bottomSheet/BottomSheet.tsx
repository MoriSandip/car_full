import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  View,
} from 'react-native';
import { IBottomSheetProps } from './BottomSheet.props';
import styles from './BottomSheet.styles';
import {useReducedMotion} from '../mobile/motion';

export const BottomSheet = ({
  visible,
  setVisible,
  children,
}: IBottomSheetProps) => {
  const reduceMotion = useReducedMotion();

  return (
    <Modal
      presentationStyle="overFullScreen"
      animationType={reduceMotion ? 'none' : 'slide'}
      transparent={true}
      visible={visible}
      onRequestClose={() => setVisible(false)}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        style={styles.keyboardAvoiding}
      >
        <Pressable onPress={() => setVisible(false)} style={styles.dim} />
        <View style={styles.modalOverlay}>{children}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
