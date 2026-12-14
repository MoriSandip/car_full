import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated, View} from 'react-native';
import {
  AppShimmer,
  ListItemEntrance,
} from '../app/components/mobile/ui';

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

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {refresh: jest.fn()},
  useNetInfo: () => ({isConnected: true}),
}));

describe('shared motion performance', () => {
  it('uses one shimmer loop for all mounted placeholders and stops it on cleanup', () => {
    const loop = jest.spyOn(Animated, 'loop');
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <View>
          <AppShimmer />
          <AppShimmer />
          <AppShimmer />
        </View>,
      );
    });

    expect(loop).toHaveBeenCalledTimes(1);
    const animation = loop.mock.results[0]?.value;
    expect(animation).toBeDefined();
    const stop = jest.spyOn(animation!, 'stop');

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });

    expect(stop).toHaveBeenCalled();
    loop.mockRestore();
  });

  it('animates only the first six list rows and does not restart on a stable rerender', () => {
    const timing = jest.spyOn(Animated, 'timing');
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;
    const rows = () => (
      <View>
        <ListItemEntrance key="first" index={0}>
          <View />
        </ListItemEntrance>
        <ListItemEntrance key="sixth" index={5}>
          <View />
        </ListItemEntrance>
        <ListItemEntrance key="seventh" index={6}>
          <View />
        </ListItemEntrance>
      </View>
    );

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(rows());
    });
    expect(timing).toHaveBeenCalledTimes(2);

    ReactTestRenderer.act(() => {
      renderer?.update(rows());
    });
    expect(timing).toHaveBeenCalledTimes(2);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
    timing.mockRestore();
  });
});
