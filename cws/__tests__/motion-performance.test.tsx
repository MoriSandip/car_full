import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated, StyleSheet, TouchableOpacity, View} from 'react-native';
import {
  AppShimmer,
  ListItemEntrance,
  SegmentedTabs,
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
  it.each([2, 3, 4])(
    'divides the full segmented tab width equally across %i items',
    count => {
      const tabs = Array.from({length: count}, (_, index) => ({
        value: `tab-${index}`,
        label: `Tab ${index + 1}`,
      }));
      let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

      ReactTestRenderer.act(() => {
        renderer = ReactTestRenderer.create(
          <SegmentedTabs tabs={tabs} active="tab-0" onChange={jest.fn()} />,
        );
      });

      const tabsContainer = renderer?.root.find(
        node => StyleSheet.flatten(node.props.style)?.maxHeight === 48,
      );
      const tabNodes = renderer?.root
        .findAllByType(TouchableOpacity)
        .filter(tab => tab.props.accessibilityRole === 'tab');
      expect(tabsContainer).toBeDefined();
      expect(StyleSheet.flatten(tabsContainer?.props.style)?.width).toBe('100%');
      expect(tabNodes).toHaveLength(count);
      expect(
        tabNodes?.map(tab => StyleSheet.flatten(tab.parent?.props.style)?.flex),
      ).toEqual(Array(count).fill(1));

      ReactTestRenderer.act(() => renderer?.unmount());
    },
  );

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

  it('uses native spring feedback when segmented tabs change', () => {
    const spring = jest.spyOn(Animated, 'spring');
    const onChange = jest.fn();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SegmentedTabs
          tabs={[
            {value: 'prepare', label: 'Prepare'},
            {value: 'work', label: 'Work'},
          ]}
          active="prepare"
          onChange={onChange}
        />,
      );
    });
    expect(spring).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({useNativeDriver: true}),
    );

    const workTab = renderer?.root.findAll(
      node =>
        node.props.accessibilityRole === 'tab' &&
        node.props.accessibilityState?.selected === false,
    )[0];
    ReactTestRenderer.act(() => {
      workTab?.props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith('work');

    const springCallsBeforeSelection = spring.mock.calls.length;
    ReactTestRenderer.act(() => {
      renderer?.update(
        <SegmentedTabs
          tabs={[
            {value: 'prepare', label: 'Prepare'},
            {value: 'work', label: 'Work'},
          ]}
          active="work"
          onChange={onChange}
        />,
      );
    });
    expect(spring.mock.calls.length).toBeGreaterThan(
      springCallsBeforeSelection,
    );

    ReactTestRenderer.act(() => renderer?.unmount());
    spring.mockRestore();
  });
});
