import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {useNavigation} from '@react-navigation/native';
import {useAppSelector} from '../app/store/hooks';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../app/store/notification.api';
import type {AppNotification} from '../app/store/notification.api';
import NotificationScreen from '../app/screens/notification/notification.screen';

jest.mock('@react-navigation/native', () => ({
  useNavigation: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {refresh: jest.fn()},
  useNetInfo: () => ({isConnected: true}),
}));

jest.mock('../app/store/hooks', () => ({
  useAppSelector: jest.fn(),
}));

jest.mock('../app/store/notification.api', () => ({
  useGetNotificationsQuery: jest.fn(),
  useMarkAllNotificationsReadMutation: jest.fn(),
  useMarkNotificationReadMutation: jest.fn(),
}));

jest.mock('../app/theme/mobile-theme', () => ({
  useMobilePalette: () => ({
    canvas: '#F2F6F3',
    surface: '#FFFFFF',
    surfaceMuted: '#FAFCFB',
    primary: '#087F68',
    primaryDark: '#075F51',
    primarySoft: '#EDF6F1',
    ink: '#18312E',
    muted: '#71817B',
    border: '#DDE7E3',
    borderStrong: '#CFE0D7',
  }),
}));
jest.mock('../app/components/mobile/ui', () => ({
  showGlobalError: jest.fn(),
}));

const mockNavigation = {
  canGoBack: jest.fn(),
  goBack: jest.fn(),
  reset: jest.fn(),
  navigate: jest.fn(),
};

const configureScreen = (
  role: string,
  notifications: AppNotification[] = [],
) => {
  (useNavigation as jest.Mock).mockReturnValue(mockNavigation);
  (useAppSelector as jest.Mock).mockImplementation(
    (selector: (state: unknown) => unknown) =>
      selector({auth: {user: {role}}}),
  );
  (useGetNotificationsQuery as jest.Mock).mockReturnValue({
    data: {
      data: {
        notifications,
        unreadCount: 0,
        meta: {page: 1, limit: 30, total: 0, totalPages: 1},
      },
    },
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: jest.fn(),
  });
  (useMarkAllNotificationsReadMutation as jest.Mock).mockReturnValue([
    jest.fn(),
    {isLoading: false},
  ]);
  (useMarkNotificationReadMutation as jest.Mock).mockReturnValue([jest.fn()]);
};

describe('NotificationScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses the safe area and returns to the previous route', () => {
    configureScreen('CUSTOMER');
    mockNavigation.canGoBack.mockReturnValue(true);
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<NotificationScreen />);
    });

    const safeArea = renderer?.root.findAll(node =>
      Array.isArray(node.props.edges),
    )[0];
    expect(safeArea?.props.edges).toEqual(['top', 'right', 'bottom', 'left']);

    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({accessibilityLabel: 'Go back'})
        .props.onPress();
    });
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    expect(mockNavigation.reset).not.toHaveBeenCalled();

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it.each([
    ['CUSTOMER', 'CustomerMain', 'CustomerDashboard'],
    ['WORKER', 'WorkerMain', 'WorkerDashboard'],
  ])('returns %s to its home when no previous route exists', (role, route, tab) => {
    configureScreen(role);
    mockNavigation.canGoBack.mockReturnValue(false);
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<NotificationScreen />);
    });

    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({accessibilityLabel: 'Go back'})
        .props.onPress();
    });
    expect(mockNavigation.reset).toHaveBeenCalledWith({
      index: 0,
      routes: [{name: route, params: {screen: tab}}],
    });

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('opens assigned worker bookings through the WorkerMain tab navigator', () => {
    configureScreen('WORKER', [
      {
        _id: 'booking-notification',
        type: 'booking',
        title: 'New booking assigned',
        body: 'A new booking has been assigned.',
        actorRole: 'ADMIN',
        recipientId: 'worker-id',
        recipientRole: 'WORKER',
        referenceType: 'booking',
        action: 'open',
        readAt: '2026-12-27T00:00:00.000Z',
        createdAt: '2026-12-27T00:00:00.000Z',
      },
    ]);
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<NotificationScreen />);
    });

    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({
          accessibilityLabel:
            'New booking assigned. A new booking has been assigned.',
        })
        .props.onPress();
    });

    expect(mockNavigation.navigate).toHaveBeenCalledWith('WorkerMain', {
      screen: 'WorkerJobs',
    });

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });
});
