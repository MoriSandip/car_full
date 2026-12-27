import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { BottomSheet } from '../app/components/bottomSheet/BottomSheet';
import {mobileDarkColors, mobileTheme} from '../app/theme/mobile-theme';
import {MobilePaletteContext} from '../app/theme/mobile-palette-context';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, right: 0, bottom: 0, left: 0}),
}));

describe('BottomSheet keyboard handling', () => {
  it('uses platform-aware keyboard avoidance without dismissing the keyboard', () => {
    const dismissKeyboard = jest.spyOn(Keyboard, 'dismiss');
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <BottomSheet visible setVisible={jest.fn()}>
          <View />
        </BottomSheet>,
      );
    });

    expect(renderer?.root.findByType(KeyboardAvoidingView).props.behavior).toBe(
      Platform.OS === 'ios' ? 'padding' : 'height',
    );
    const sheetStyles = renderer?.root
      .findAllByType(View)
      .map(node => StyleSheet.flatten(node.props.style ?? {}));
    expect(
      sheetStyles?.some(
        style =>
          style.flex === 1 && style.justifyContent === 'flex-end',
      ),
    ).toBe(true);
    expect(
      sheetStyles?.some(
        style =>
          style.borderTopLeftRadius === mobileTheme.radius.lg &&
          style.borderTopRightRadius === mobileTheme.radius.lg,
      ),
    ).toBe(true);
    const backdrop = renderer?.root.findByProps({
      accessibilityLabel: 'Close bottom sheet',
    });
    expect(StyleSheet.flatten(backdrop?.props.style).opacity).toBeDefined();
    expect(dismissKeyboard).not.toHaveBeenCalled();

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
    dismissKeyboard.mockRestore();
  });

  it('uses the active palette surface and shared radius in dark mode', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <MobilePaletteContext.Provider value={mobileDarkColors}>
          <BottomSheet visible setVisible={jest.fn()}>
            <View />
          </BottomSheet>
        </MobilePaletteContext.Provider>,
      );
    });

    const sheetStyles = renderer?.root
      .findAllByType(View)
      .map(node => StyleSheet.flatten(node.props.style ?? {}));
    expect(
      sheetStyles?.some(
        style =>
          style.backgroundColor === mobileDarkColors.surface &&
          style.borderTopLeftRadius === mobileTheme.radius.lg &&
          style.borderTopRightRadius === mobileTheme.radius.lg,
      ),
    ).toBe(true);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('runs the form reset callback when the sheet closes', () => {
    const onClose = jest.fn();
    const setVisible = jest.fn();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <BottomSheet
          visible
          setVisible={setVisible}
          onClose={onClose}>
          <View />
        </BottomSheet>,
      );
    });

    expect(onClose).not.toHaveBeenCalled();
    ReactTestRenderer.act(() => {
      renderer?.update(
        <BottomSheet
          visible={false}
          setVisible={setVisible}
          onClose={onClose}>
          <View />
        </BottomSheet>,
      );
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });
});
