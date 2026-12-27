import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {ActivityIndicator, Animated, Modal, StyleSheet, Text} from 'react-native';
import {
  ActionButton,
  AppShimmer,
  GlobalAlertBottomSheet,
  IconActionButton,
  showGlobalAlert,
} from '../app/components/mobile/ui';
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
  it('shows a branded alert and preserves the selected action callback', () => {
    const onPress = jest.fn();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<GlobalAlertBottomSheet />);
    });
    ReactTestRenderer.act(() => {
      showGlobalAlert('Profile photo', 'Choose a photo source.', [
        {text: 'Take photo', onPress},
        {text: 'Cancel', style: 'cancel'},
      ]);
    });

    const takePhotoButton = renderer?.root
      .findAllByProps({accessibilityRole: 'button'})
      .find(button =>
        button
          .findAllByType(Text)
          .some(text => text.props.children === 'Take photo'),
      );
    expect(takePhotoButton).toBeDefined();

    ReactTestRenderer.act(() => {
      takePhotoButton?.props.onPress();
    });

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(renderer?.root.findByType(Modal).props.visible).toBe(false);
    ReactTestRenderer.act(() => renderer?.unmount());
  });

  it.each([
    ['primary', '#087F8C', '#FFFFFF'],
    ['secondary', '#FFFFFF', '#17313B'],
    ['danger', '#B42318', '#FFFFFF'],
  ] as const)(
    'keeps the %s action button legible and variant-colored',
    (variant, backgroundColor, textColor) => {
      let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

      ReactTestRenderer.act(() => {
        renderer = ReactTestRenderer.create(
          <ActionButton
            title="Continue"
            variant={variant}
            onPress={jest.fn()}
          />,
        );
      });

      const button = renderer?.root.findByProps({
        accessibilityRole: 'button',
      });
      expect(StyleSheet.flatten(button?.props.style)?.backgroundColor).toBe(
        backgroundColor,
      );
      expect(
        StyleSheet.flatten(renderer?.root.findByType(Text).props.style)?.color,
      ).toBe(textColor);

      ReactTestRenderer.act(() => renderer?.unmount());
    },
  );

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

  it('shows loading and prevents repeat presses while an action button is pending', async () => {
    let finishAction: (() => void) | undefined;
    const pendingAction = new Promise<void>(resolve => {
      finishAction = resolve;
    });
    const onPress = jest.fn(() => pendingAction);
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <ActionButton title="Save" onPress={onPress} />,
      );
    });

    const button = renderer?.root.findByProps({
      accessibilityRole: 'button',
    });
    ReactTestRenderer.act(() => {
      button?.props.onPress({});
    });

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(button?.props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    expect(
      renderer?.root.findByProps({
        accessibilityRole: 'progressbar',
        accessibilityLabel: 'Loading',
      }),
    ).toBeDefined();

    ReactTestRenderer.act(() => {
      button?.props.onPress({});
    });
    expect(onPress).toHaveBeenCalledTimes(1);

    await ReactTestRenderer.act(async () => {
      finishAction?.();
      await pendingAction;
      await Promise.resolve();
    });
    expect(button?.props.accessibilityState).toEqual({
      disabled: false,
      busy: false,
    });

    ReactTestRenderer.act(() => renderer?.unmount());
  });

  it('shows a loading indicator and disables a busy icon action', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <IconActionButton
          accessibilityLabel="Delete item"
          icon="trash-2"
          loading
          onPress={() => undefined}
        />,
      );
    });

    expect(
      renderer?.root.findByProps({
        accessibilityRole: 'button',
      }).props.accessibilityState,
    ).toEqual({disabled: true, busy: true});
    expect(
      renderer?.root.findByProps({
        accessibilityRole: 'progressbar',
        accessibilityLabel: 'Loading',
      }),
    ).toBeDefined();

    ReactTestRenderer.act(() => renderer?.unmount());
  });
});
