import React, {useEffect, useState} from 'react';
import {TouchableOpacity, StyleSheet, Text, View} from 'react-native';
import type {FirebaseMessagingTypes} from '@react-native-firebase/messaging';
import {subscribeToForegroundPush} from '../../notifications/push-notifications';
import {mobileTheme} from '../../theme/mobile-theme';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

const ForegroundPushBanner = () => {
  const insets = useSafeAreaInsets();
  const [message, setMessage] =
    useState<FirebaseMessagingTypes.RemoteMessage | null>(null);

  useEffect(() => {
    let dismissTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeToForegroundPush(nextMessage => {
      setMessage(nextMessage);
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
        accessibilityLabel={`${message.notification.title || 'Notification'}. ${
          message.notification.body || ''
        }`}
        onPress={() => setMessage(null)}
        style={styles.banner}>
        <Text style={styles.title} numberOfLines={1}>
          {message.notification.title || 'Notification'}
        </Text>
        <Text style={styles.body} numberOfLines={2}>
          {message.notification.body || ''}
        </Text>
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
  },
  banner: {
    backgroundColor: mobileTheme.colors.surface,
    borderColor: mobileTheme.colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    elevation: 5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  title: {
    color: mobileTheme.colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  body: {
    color: mobileTheme.colors.muted,
    fontSize: 13,
    marginTop: 4,
  },
});

export default ForegroundPushBanner;
