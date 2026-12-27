import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {useGetNotificationsQuery} from '../app/store/notification.api';
import {IconActionButton} from '../app/components/mobile/ui';
import {NotificationBellButton} from '../app/components/mobile/notification-bell-button';

jest.mock('../app/store/notification.api', () => ({
  useGetNotificationsQuery: jest.fn(),
}));

jest.mock('../app/components/mobile/ui', () => ({
  IconActionButton: jest.fn(() => null),
}));

describe('NotificationBellButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    [1, true],
    [0, false],
  ])('shows a badge when unreadCount is %i', (unreadCount, badgeVisible) => {
    (useGetNotificationsQuery as jest.Mock).mockReturnValue({
      data: {data: {unreadCount}},
      refetch: jest.fn(),
    });

    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <NotificationBellButton onPress={jest.fn()} />,
      );
    });

    const buttonProps = (IconActionButton as jest.Mock).mock.calls[0][0];
    expect(buttonProps.badge).toBe(badgeVisible);
    expect(buttonProps.icon).toBe('bell');

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });
});
