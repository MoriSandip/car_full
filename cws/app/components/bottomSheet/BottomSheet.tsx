import React from 'react';
import {
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Platform,
  TouchableOpacity,
  View,
} from 'react-native';
import { IBottomSheetProps } from './BottomSheet.props';
import styles from './BottomSheet.styles';
import {useReducedMotion} from '../mobile/motion';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

export const BottomSheet = ({
  visible,
  setVisible,
  children,
}: IBottomSheetProps) => {
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      presentationStyle="overFullScreen"
      animationType={reduceMotion ? 'none' : 'slide'}
      transparent={true}
      visible={visible}
      onRequestClose={() => {
        Keyboard.dismiss();
        setVisible(false);
      }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        style={styles.keyboardAvoiding}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close bottom sheet"
          onPress={() => {
            Keyboard.dismiss();
            setVisible(false);
          }}
          style={styles.dim}
        />
        <View
          style={[
            styles.modalOverlay,
            {paddingBottom: insets.bottom},
          ]}
        >
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
