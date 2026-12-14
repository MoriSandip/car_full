import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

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
    ReactTestRenderer.act(() => renderer?.unmount());
  });
});
