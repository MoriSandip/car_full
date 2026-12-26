import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Animated, Text } from 'react-native';
import OnboardingScreen from '../app/screens/mobile/onboarding.screen';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('../app/components/mobile/motion', () => ({
  motion: {
    duration: {screen: 300},
    easing: {enter: jest.fn()},
  },
  useReducedMotion: () => true,
}));

describe('mobile onboarding', () => {
  it('moves through the premium welcome flow', () => {
    const onComplete = jest.fn();
    const timing = jest.spyOn(Animated, 'timing');
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <OnboardingScreen onComplete={onComplete} />,
      );
    });
    expect(timing).not.toHaveBeenCalled();

    expect(
      renderer?.root.findAllByType(Text).some(node =>
        node.props.children?.includes('Car care, without the chaos'),
      ),
    ).toBe(true);

    const actions = renderer?.root.findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        typeof node.props.onPress === 'function',
    );
    ReactTestRenderer.act(() => {
      actions?.[actions.length - 1].props.onPress();
    });
    expect(
      renderer?.root.findAllByType(Text).some(node =>
        node.props.children?.includes('Everything stays on schedule'),
      ),
    ).toBe(true);

    ReactTestRenderer.act(() => {
      renderer?.root
        .findAll(
          node =>
            node.props.accessibilityRole === 'button' &&
            typeof node.props.onPress === 'function',
        )
        .at(-1)?.props.onPress();
    });
    ReactTestRenderer.act(() => {
      renderer?.root
        .findAll(
          node =>
            node.props.accessibilityRole === 'button' &&
            typeof node.props.onPress === 'function',
        )
        .at(-1)?.props.onPress();
    });
    expect(onComplete).toHaveBeenCalledTimes(1);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
    timing.mockRestore();
  });
});
