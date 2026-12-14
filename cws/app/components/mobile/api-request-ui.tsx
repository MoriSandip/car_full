import React, { useEffect, useSyncExternalStore } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  dismissApiOutcome,
  getRequestUiSnapshot,
  resolveApiConfirmation,
  subscribeToRequestUi,
} from '../../store/request-ui';
<<<<<<< HEAD
import { useMobileSettings } from '../../settings/mobile-settings';
import { translateText } from '../../settings/translations';
import Feather from 'react-native-vector-icons/Feather';

const ApiRequestUi = () => {
  const { palette, language } = useMobileSettings();
=======
import {useMobilePalette} from '../../theme/mobile-theme';
import MotionAwareActivityIndicator from './motion-aware-activity-indicator';
import {useReducedMotion} from './motion';

const ApiRequestUi = () => {
  const theme = useMobilePalette();
  const reduceMotion = useReducedMotion();
>>>>>>> 85c1ddb (new_Changes)
  const { activeRequests, confirmation, outcome } = useSyncExternalStore(
    subscribeToRequestUi,
    getRequestUiSnapshot,
    getRequestUiSnapshot,
  );

  const mode = confirmation
    ? 'confirmation'
    : activeRequests > 0
    ? 'loading'
    : outcome
    ? 'outcome'
    : 'hidden';

  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(dismissApiOutcome, 2000);
    return () => clearTimeout(timer);
  }, [outcome]);

  if (mode === 'hidden') return null;

  if (mode === 'loading') {
    return (
      <Modal
        visible
        transparent
<<<<<<< HEAD
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.loadingOverlay}>
          <View
            style={[
              styles.loaderCard,
              { backgroundColor: palette.surface },
            ]}
            accessibilityRole="progressbar"
          >
            <View
              style={[
                styles.loaderIcon,
                { backgroundColor: palette.paleBlue },
              ]}
            >
              <Feather name="droplet" size={22} color={palette.primary} />
            </View>
            <ActivityIndicator size="small" color={palette.primary} />
            <View style={styles.loaderCopy}>
              <Text
                style={[styles.loaderTitle, { color: palette.ink }]}
              >
                CarWash
              </Text>
              <Text
                style={[styles.loaderText, { color: palette.muted }]}
              >
                {translateText(language, 'Please wait...')}
              </Text>
            </View>
=======
        animationType={reduceMotion ? 'none' : 'fade'}
        statusBarTranslucent
        onRequestClose={() => undefined}
      >
        <View
          accessibilityViewIsModal
          style={styles.loadingOverlay}
        >
          <View
            style={[styles.loaderCard, {backgroundColor: theme.surface}]}
            accessibilityRole="progressbar"
            accessibilityLabel="Request in progress"
          >
            <MotionAwareActivityIndicator
              size="small"
              color={theme.primary}
              accessibilityLabel="Request in progress"
            />
            <Text style={[styles.loaderText, {color: theme.ink}]}>
              Please wait...
            </Text>
>>>>>>> 85c1ddb (new_Changes)
          </View>
        </View>
      </Modal>
    );
  }

  if (mode === 'outcome') {
    return (
      <View pointerEvents="box-none" style={styles.outcomeOverlay}>
        <View
          style={[
            styles.outcomeToast,
<<<<<<< HEAD
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              borderLeftColor: outcome?.success
                ? palette.success
                : palette.danger,
            },
            styles.highlighted,
=======
            {backgroundColor: theme.surface, borderColor: theme.border},
>>>>>>> 85c1ddb (new_Changes)
            outcome?.success ? styles.successToast : styles.errorToast,
          ]}
        >
          <View style={styles.outcomeCopy}>
            <Text
              style={[
                styles.title,
                {color: outcome?.success ? theme.success : theme.danger},
                outcome?.success ? styles.successTitle : styles.errorTitle,
              ]}
            >
              {translateText(language, outcome?.title ?? '')}
            </Text>
            <Text
              style={[styles.message, { color: palette.muted }]}
            >
              {translateText(language, outcome?.message ?? '')}
            </Text>
<<<<<<< HEAD
=======
            <Text style={[styles.message, {color: theme.muted}]}>{outcome?.message}</Text>
>>>>>>> 85c1ddb (new_Changes)
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss action result"
            onPress={dismissApiOutcome}
<<<<<<< HEAD
            style={[
              styles.dismissButton,
              { backgroundColor: palette.surfaceMuted },
            ]}
          >
            <Text
              style={[
                styles.dismissText,
                { color: palette.muted },
              ]}
            >
              {translateText(language, 'Dismiss')}
            </Text>
=======
            style={[styles.dismissButton, {backgroundColor: theme.canvas}]}
          >
            <Text style={[styles.dismissText, {color: theme.ink}]}>Dismiss</Text>
>>>>>>> 85c1ddb (new_Changes)
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Modal
      visible
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      statusBarTranslucent
      onRequestClose={() => {
        if (confirmation) {
          resolveApiConfirmation(confirmation.id, false);
        }
      }}
    >
      <View style={styles.backdrop}>
<<<<<<< HEAD
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <View style={styles.dialogHeader}>
            <Text style={[styles.title, { color: palette.ink }]}>
              {translateText(language, confirmation?.title ?? '')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close confirmation"
              onPress={() => {
                if (confirmation) {
                  resolveApiConfirmation(confirmation.id, false);
                }
              }}
              style={[
                styles.closeButton,
                { backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Feather name="x" size={20} color={palette.muted} />
            </Pressable>
          </View>
          <Text style={[styles.message, { color: palette.muted }]}>
            {translateText(language, confirmation?.message ?? '')}
          </Text>
=======
        <View style={[styles.dialog, {backgroundColor: theme.surface}]}>
          <Text style={[styles.title, {color: theme.ink}]}>{confirmation?.title}</Text>
          <Text style={[styles.message, {color: theme.muted}]}>{confirmation?.message}</Text>
>>>>>>> 85c1ddb (new_Changes)
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel confirmation"
              onPress={() => {
                if (confirmation) {
                  resolveApiConfirmation(confirmation.id, false);
                }
              }}
<<<<<<< HEAD
              style={[
                styles.button,
                styles.cancelButton,
                { backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Text
                style={[styles.cancelText, { color: palette.ink }]}
              >
                {translateText(language, 'Cancel')}
              </Text>
=======
              style={[styles.button, styles.cancelButton, {backgroundColor: theme.canvas}]}
            >
              <Text style={[styles.cancelText, {color: theme.ink}]}>Cancel</Text>
>>>>>>> 85c1ddb (new_Changes)
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm action"
              onPress={() => {
                if (confirmation) {
                  resolveApiConfirmation(confirmation.id, true);
                }
              }}
<<<<<<< HEAD
              style={[
                styles.button,
                styles.confirmButton,
                { backgroundColor: palette.primary },
              ]}
=======
              style={[styles.button, styles.confirmButton, {backgroundColor: theme.primary}]}
>>>>>>> 85c1ddb (new_Changes)
            >
              <Text style={styles.confirmText}>
                {translateText(
                  language,
                  confirmation?.actionLabel ?? 'Confirm',
                )}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  loadingOverlay: {
<<<<<<< HEAD
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
=======
    flex: 1,
    alignItems: 'center',
    paddingTop: 56,
    backgroundColor: 'transparent',
>>>>>>> 85c1ddb (new_Changes)
  },
  outcomeOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1001,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 56,
  },
  outcomeToast: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  highlighted: { borderLeftWidth: 4 },
  successToast: { borderColor: '#B7E2D3' },
  errorToast: { borderColor: '#F3C5C1' },
  outcomeCopy: { flex: 1, gap: 4 },
  dismissButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F1F4F6',
  },
  dismissText: { fontSize: 11, fontWeight: '700', color: '#34495A' },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(16, 35, 52, 0.45)',
  },
  dialog: {
    gap: 12,
    borderRadius: 12,
    padding: 22,
    backgroundColor: '#FFFFFF',
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#F1F4F6',
  },
  title: { fontSize: 19, fontWeight: '800', color: '#102334' },
  message: { fontSize: 15, lineHeight: 22, color: '#607386' },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  cancelButton: { backgroundColor: '#F1F4F6' },
<<<<<<< HEAD
  confirmButton: {},
=======
  confirmButton: { backgroundColor: '#E96C2C' },
>>>>>>> 85c1ddb (new_Changes)
  cancelText: { fontSize: 14, fontWeight: '700', color: '#34495A' },
  confirmText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  loaderCard: {
    minWidth: 210,
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
<<<<<<< HEAD
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
=======
    gap: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 22,
    elevation: 5,
>>>>>>> 85c1ddb (new_Changes)
  },
  loaderIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  loaderCopy: { flex: 1, gap: 3 },
  loaderTitle: { fontSize: 15, fontWeight: '800', color: '#102334' },
  successTitle: { color: '#13795B' },
  errorTitle: { color: '#B42318' },
  loaderText: { fontSize: 13, fontWeight: '700', color: '#34495A' },
});

export default ApiRequestUi;
