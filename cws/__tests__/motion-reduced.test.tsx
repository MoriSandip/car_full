import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {ActivityIndicator, Animated} from 'react-native';
import {AppShimmer} from '../app/components/mobile/ui';
import MotionAwareActivityIndicator from '../app/components/mobile/motion-aware-activity-indicator';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly'},
  getGenericPassword: jest.fn().mockResolvedValue(false),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
  setGenericPassword: jest.fn().mockResolvedValue(true),
}));

jest.mock('../app/components/mobile/motion', () => ({
  motion: {
    duration: {shimmer: 1250},
    easing: {linear: jest.fn()},
  },
  useReducedMotion: () => true,
}));

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {refresh: jest.fn()},
  useNetInfo: () => ({isConnected: true}),
}));

describe('reduced-motion rendering', () => {
  it('uses a static indicator and omits the shimmer highlight', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <>
          <MotionAwareActivityIndicator color="#E96C2C" />
          <AppShimmer />
        </>,
      );
    });

    expect(renderer?.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(
      renderer?.root.findByProps({
        accessibilityRole: 'progressbar',
        accessibilityLabel: 'Loading',
      }),
    ).toBeDefined();
    expect(renderer?.root.findAllByType(Animated.View)).toHaveLength(0);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });
});
