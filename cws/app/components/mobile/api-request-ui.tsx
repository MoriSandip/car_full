import React, { useEffect, useSyncExternalStore } from 'react';
import {
  Animated,
  Modal,
  TouchableOpacity,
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
import { useMobileSettings } from '../../settings/mobile-settings';
import { translateText } from '../../settings/translations';
import Feather from 'react-native-vector-icons/Feather';
import MotionAwareActivityIndicator from './motion-aware-activity-indicator';
import {motion, useReducedMotion} from './motion';
import {showGlobalError} from './ui';

const ApiRequestUi = () => {
  const {palette, language} = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const primaryActionColor = palette.isDark
    ? palette.primaryDark
    : palette.primary;
  const primaryActionTextColor = palette.isDark
    ? palette.canvas
    : palette.white;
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
  const loadingProgress = React.useRef(new Animated.Value(0)).current;
  const outcomeProgress = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!outcome) return;
    if (!outcome.success) {
      showGlobalError([outcome.title, outcome.message]);
      dismissApiOutcome();
      return;
    }
    const timer = setTimeout(dismissApiOutcome, 2000);
    return () => clearTimeout(timer);
  }, [outcome]);

  useEffect(() => {
    loadingProgress.stopAnimation();
    if (mode !== 'loading') {
      loadingProgress.setValue(0);
      return;
    }
    if (reduceMotion) {
      loadingProgress.setValue(1);
      return;
    }
    loadingProgress.setValue(0);
    const animation = Animated.timing(loadingProgress, {
      toValue: 1,
      duration: motion.duration.component,
      easing: motion.easing.enter,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [loadingProgress, mode, reduceMotion]);

  useEffect(() => {
    outcomeProgress.stopAnimation();
    if (mode !== 'outcome' || !outcome) {
      outcomeProgress.setValue(0);
      return;
    }
    if (reduceMotion) {
      outcomeProgress.setValue(1);
      return;
    }
    outcomeProgress.setValue(0);
    const animation = Animated.timing(outcomeProgress, {
      toValue: 1,
      duration: motion.duration.component,
      easing: motion.easing.enter,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [mode, outcome, outcomeProgress, reduceMotion]);

  if (mode === 'hidden') return null;
  if (mode === 'outcome' && outcome && !outcome.success) return null;

  if (mode === 'loading') {
    return (
      <Animated.View
        pointerEvents="auto"
        accessibilityViewIsModal
        style={[styles.loadingOverlay, {opacity: loadingProgress}]}
      >
        <View
          style={[
            styles.loaderCard,
            {backgroundColor: palette.surface},
          ]}
          accessibilityRole="progressbar"
          accessibilityLabel="Request in progress"
        >
          <View
            style={[
              styles.loaderIcon,
              {backgroundColor: palette.paleBlue},
            ]}
          >
            <Feather name="droplet" size={22} color={palette.primary} />
          </View>
          <MotionAwareActivityIndicator
            size="small"
            color={palette.primary}
            accessibilityLabel="Request in progress"
          />
          <View style={styles.loaderCopy}>
            <Text style={[styles.loaderTitle, {color: palette.ink}]}>
              CarWash
            </Text>
            <Text style={[styles.loaderText, {color: palette.muted}]}>
              {translateText(language, 'Please wait...')}
            </Text>
          </View>
        </View>
      </Animated.View>
    );
  }

  if (mode === 'outcome') {
    return (
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.outcomeOverlay,
          {
            opacity: outcomeProgress,
            transform: [
              {
                translateY: outcomeProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-8, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.outcomeToast,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              borderLeftColor: outcome?.success
                ? palette.success
                : palette.danger,
            },
            styles.highlighted,
            outcome?.success ? styles.successToast : styles.errorToast,
          ]}
        >
          <View style={styles.outcomeCopy}>
            <Text
              style={[
                styles.title,
                {color: outcome?.success ? palette.success : palette.danger},
                outcome?.success ? styles.successTitle : styles.errorTitle,
              ]}
            >
              {translateText(language, outcome?.title ?? '')}
            </Text>
            <Text
              style={[styles.message, {color: palette.muted}]}
            >
              {translateText(language, outcome?.message ?? '')}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Dismiss action result"
            onPress={dismissApiOutcome}
            style={[
              styles.dismissButton,
              {backgroundColor: palette.surfaceMuted},
            ]}
          >
            <Text
              style={[
                styles.dismissText,
                {color: palette.muted},
              ]}
            >
              {translateText(language, 'Dismiss')}
            </Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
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
            <Text style={[styles.title, {color: palette.ink}]}>
              {translateText(language, confirmation?.title ?? '')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close confirmation"
              onPress={() => {
                if (confirmation) {
                  resolveApiConfirmation(confirmation.id, false);
                }
              }}
              style={[
                styles.closeButton,
                {backgroundColor: palette.surfaceMuted},
              ]}
            >
              <Feather name="x" size={20} color={palette.muted} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.message, {color: palette.muted}]}>
            {translateText(language, confirmation?.message ?? '')}
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cancel confirmation"
              onPress={() => {
                if (confirmation) {
                  resolveApiConfirmation(confirmation.id, false);
                }
              }}
              activeOpacity={0.82}
              style={[
                styles.button,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.cancelText, {color: palette.ink}]}>
                {translateText(language, 'Cancel')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Confirm action"
              onPress={() => {
                if (confirmation) {
                  resolveApiConfirmation(confirmation.id, true);
                }
              }}
              activeOpacity={0.82}
              style={[
                styles.button,
                {
                  backgroundColor: primaryActionColor,
                  borderColor: primaryActionColor,
                },
              ]}
            >
              <Text
                style={[
                  styles.confirmText,
                  {color: primaryActionTextColor},
                ]}
              >
                {translateText(
                  language,
                  confirmation?.actionLabel ?? 'Confirm',
                )}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.24)',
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
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  highlighted: { borderLeftWidth: 4 },
  successToast: { borderColor: '#B7E2D3' },
  errorToast: { borderColor: '#F3C5C1' },
  outcomeCopy: { flex: 1, gap: 4 },
  dismissButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F1F4F6',
  },
  dismissText: { fontSize: 12, fontWeight: '700', color: '#34495A' },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(16, 35, 52, 0.45)',
  },
  dialog: {
    width: '100%',
    gap: 12,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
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
  title: { fontSize: 20, fontWeight: '800', color: '#102334' },
  message: { fontSize: 16, lineHeight: 22, color: '#607386' },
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
    borderWidth: 1,
    borderRadius: 8,
  },
  cancelText: { fontSize: 14, fontWeight: '700' },
  confirmText: { fontSize: 14, fontWeight: '700' },
  loaderCard: {
    width: '92%',
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  loaderIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  loaderCopy: { flex: 1, gap: 4 },
  loaderTitle: { fontSize: 16, fontWeight: '800', color: '#102334' },
  successTitle: { color: '#13795B' },
  errorTitle: { color: '#B42318' },
  loaderText: { fontSize: 14, fontWeight: '700', color: '#34495A' },
});

export default ApiRequestUi;
