import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {StyleSheet, Text} from 'react-native';
import Button from '../app/components/button/component';
import {colors} from '../app/theme/colors';

jest.mock('../app/components/mobile/motion', () => ({
  motion: {spring: {press: {}}},
  useReducedMotion: () => true,
}));

describe('action buttons', () => {
  it('keeps shared buttons black with white titles despite caller styles', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <Button
          text="Continue"
          buttonStyles={{backgroundColor: '#FFFFFF'}}
          textStyles={{color: '#000000'}}
        />,
      );
    });

    const button = renderer?.root.findByProps({
      accessibilityRole: 'button',
    });
    const buttonStyle = StyleSheet.flatten(button?.props.style);
    const textStyle = StyleSheet.flatten(
      renderer?.root.findByType(Text).props.style,
    );
    expect(buttonStyle.backgroundColor).toBe('#000000');
    expect(textStyle.color).toBe(colors.white);

    ReactTestRenderer.act(() => renderer?.unmount());
  });
});
