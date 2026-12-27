import React, {useEffect, useState} from 'react';
import {
  Platform,
  TouchableOpacity,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import type {FirebaseMessagingTypes} from '@react-native-firebase/messaging';
import {subscribeToForegroundPush} from '../../notifications/push-notifications';
import {useMobilePalette} from '../../theme/mobile-theme';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

const ForegroundPushBanner = () => {
  const insets = useSafeAreaInsets();
  const palette = useMobilePalette();
  const [message, setMessage] =
    useState<FirebaseMessagingTypes.RemoteMessage | null>(null);

  useEffect(() => {
    let dismissTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeToForegroundPush(nextMessage => {
      setMessage(nextMessage);
      if (nextMessage.notification) {
        Vibration.vibrate(
          Platform.OS === 'android' ? [0, 250, 100, 250] : 400,
        );
      }
      if (dismissTimer) clearTimeout(dismissTimer);
      dismissTimer = setTimeout(() => setMessage(null), 5000);
    });

    return () => {
      unsubscribe();
      if (dismissTimer) clearTimeout(dismissTimer);
    };
  }, []);

  if (!message?.notification) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, {top: Math.max(insets.top + 8, 8)}]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`New notification. ${
          message.notification.title || 'Notification'
        }. ${message.notification.body || ''}`}
        onPress={() => setMessage(null)}
        style={[
          styles.banner,
          {
            backgroundColor: palette.primarySoft,
            borderColor: palette.primary,
            shadowColor: palette.secondary,
          },
        ]}>
        <View style={[styles.accent, {backgroundColor: palette.primary}]} />
        <View style={styles.content}>
          <View style={styles.labelRow}>
            <View style={[styles.dot, {backgroundColor: palette.primary}]} />
            <Text style={[styles.label, {color: palette.primaryDark}]}>
              New notification
            </Text>
          </View>
          <Text style={[styles.title, {color: palette.ink}]} numberOfLines={1}>
            {message.notification.title || 'Notification'}
          </Text>
          <Text style={[styles.body, {color: palette.muted}]} numberOfLines={2}>
            {message.notification.body || ''}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 1000,
    elevation: 8,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  accent: {
    width: 6,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 7,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 3,
  },
});

export default ForegroundPushBanner;
