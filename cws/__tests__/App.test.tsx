import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import type {ViewProps} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import App from '../App';

jest.mock('react-native-gesture-handler', () => {
  const ReactRuntime = require('react');
  const ReactNative = require('react-native');
  return {
    GestureHandlerRootView: ({children, ...props}: ViewProps) =>
      ReactRuntime.createElement(ReactNative.View, props, children),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactRuntime = require('react');
  const ReactNative = require('react-native');
  return {
    SafeAreaProvider: ({children}: {children: React.ReactNode}) =>
      ReactRuntime.createElement(ReactNative.View, null, children),
  };
});

jest.mock('../app/notifications/push-notifications', () => ({
  startPushNotifications: jest.fn(),
}));

jest.mock('../app/navigators/app-navigator', () => ({
  AppNavigator: () => null,
}));

jest.mock('../app/components/mobile/foreground-push-banner', () => () => null);

describe('App', () => {
  it('renders the mobile application root', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<App />);
    });

    expect(renderer).toBeDefined();
    expect(renderer?.root.findByType(GestureHandlerRootView)).toBeDefined();
    ReactTestRenderer.act(() => renderer?.unmount());
  });
});
