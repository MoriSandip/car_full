import type {FirebaseMessagingTypes} from '@react-native-firebase/messaging';

const mockOnMessage = jest.fn();

jest.mock('@react-native-firebase/messaging', () => ({
  __esModule: true,
  default: jest.fn(() => ({
    onMessage: mockOnMessage,
    onTokenRefresh: jest.fn(),
    onNotificationOpenedApp: jest.fn(),
    getInitialNotification: jest.fn().mockResolvedValue(null),
  })),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {getItem: jest.fn(), setItem: jest.fn()},
}));

jest.mock('../app/store/store', () => ({
  store: {
    getState: () => ({auth: {hydrated: false}}),
    subscribe: jest.fn(),
    dispatch: jest.fn(),
  },
}));

jest.mock('../app/store/notification.api', () => ({
  notificationApi: {util: {invalidateTags: jest.fn()}},
}));

import {
  startPushNotifications,
  subscribeToForegroundPush,
} from '../app/notifications/push-notifications';

describe('foreground push notifications', () => {
  it('delivers a foreground message received before the banner subscribes', () => {
    startPushNotifications();
    const message = {
      notification: {title: 'New announcement', body: 'Please check the app'},
    } as FirebaseMessagingTypes.RemoteMessage;
    const onMessage = mockOnMessage.mock.calls[0][0] as (
      nextMessage: FirebaseMessagingTypes.RemoteMessage,
    ) => void;

    onMessage(message);

    const listener = jest.fn();
    subscribeToForegroundPush(listener);

    expect(listener).toHaveBeenCalledWith(message);
  });
});
