import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text, TouchableOpacity, Vibration} from 'react-native';
import type {FirebaseMessagingTypes} from '@react-native-firebase/messaging';
import ForegroundPushBanner from '../app/components/mobile/foreground-push-banner';

let mockForegroundListener:
  | ((message: FirebaseMessagingTypes.RemoteMessage) => void)
  | undefined;

jest.mock('../app/notifications/push-notifications', () => ({
  subscribeToForegroundPush: jest.fn(listener => {
    mockForegroundListener = listener;
    return jest.fn();
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 24, right: 0, bottom: 0, left: 0}),
}));

describe('ForegroundPushBanner', () => {
  it('clearly labels and displays a foreground notification', () => {
    const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation();
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<ForegroundPushBanner />);
    });

    ReactTestRenderer.act(() => {
      mockForegroundListener?.({
        notification: {
          title: 'Booking update',
          body: 'Your booking status has changed.',
        },
      } as FirebaseMessagingTypes.RemoteMessage);
    });

    const text = renderer?.root
      .findAllByType(Text)
      .map(node => node.props.children);
    expect(text).toContain('New notification');
    expect(text).toContain('Booking update');
    expect(text).toContain('Your booking status has changed.');
    expect(renderer?.root.findByType(TouchableOpacity).props.accessibilityLabel)
      .toContain('New notification');
    expect(vibrate).toHaveBeenCalledTimes(1);

    ReactTestRenderer.act(() => renderer?.unmount());
    vibrate.mockRestore();
  });
});
