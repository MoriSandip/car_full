import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';
import CustomerBookingScreen from '../app/screens/mobile/customer-booking.screen';
import {
  useCreateCustomerBookingMutation,
  useGetAvailableSlotsQuery,
  useGetMyBookingsQuery,
  useGetMyCarsQuery,
  useGetMyMembershipsQuery,
  useGetPublicAppSettingsQuery,
  useGetWashServicesQuery,
  useStartStripeBookingsCheckoutMutation,
} from '../app/store/customer.api';
import {useGetMyCompanyFeaturesQuery} from '../app/store/company.api';

type MockButtonProps = {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
};
type MockChildrenProps = {children?: React.ReactNode};
type MockTabProps = {
  tabs: Array<{value: string; label: string}>;
  onChange: (value: string) => void;
};

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('../app/components/mobile/themed', () => {
  const {
    Text: NativeText,
    TouchableOpacity: NativeTouchableOpacity,
    View: NativeView,
  } = require('react-native');
  return {
    ThemedText: NativeText,
    ThemedTouchableOpacity: NativeTouchableOpacity,
    ThemedView: NativeView,
  };
});
jest.mock('../app/components/mobile/ui', () => {
  const ReactMock = require('react');
  const {
    Text: NativeText,
    TouchableOpacity: NativeTouchableOpacity,
    View: NativeView,
  } = require('react-native');
  const Button = ({title, onPress, disabled}: MockButtonProps) =>
    ReactMock.createElement(
      NativeTouchableOpacity,
      {
        accessibilityRole: 'button',
        accessibilityLabel: title,
        onPress,
        disabled,
      },
      ReactMock.createElement(NativeText, null, title),
    );
  return {
    ActionButton: Button,
    colors: {},
    FormFieldError: ({message}: {message?: string}) =>
      message
        ? ReactMock.createElement(NativeText, null, message)
        : null,
    InfoMessage: ({text}: {text: string}) =>
      ReactMock.createElement(NativeText, null, text),
    LoadingSkeleton: () => null,
    LoadingMessage: () => null,
    Page: ({children}: MockChildrenProps) =>
      ReactMock.createElement(NativeView, null, children),
    SegmentedTabs: ({tabs, onChange}: MockTabProps) =>
      ReactMock.createElement(
        NativeView,
        null,
        ...tabs.map(tab =>
          ReactMock.createElement(
            NativeTouchableOpacity,
            {
              key: tab.value,
              accessibilityRole: 'tab',
              accessibilityLabel: tab.label,
              onPress: () => onChange(tab.value),
            },
            ReactMock.createElement(NativeText, null, tab.label),
          ),
        ),
      ),
    TextField: () => null,
  };
});
jest.mock('../app/components/bottomSheet/BottomSheet', () => {
  const ReactMock = require('react');
  const {View: NativeView} = require('react-native');
  return {
    BottomSheet: ({
      children,
      visible,
    }: MockChildrenProps & {visible: boolean}) =>
      visible
        ? ReactMock.createElement(NativeView, null, children)
        : null,
  };
});
jest.mock('../app/components/mobile/motion', () => ({
  useReducedMotion: () => true,
}));
jest.mock('../app/components/mobile/motion-aware-activity-indicator', () => 'ActivityIndicator');
jest.mock('../app/store/customer.api', () => ({
  useCreateCustomerBookingMutation: jest.fn(),
  useGetMyBookingsQuery: jest.fn(),
  useGetAvailableSlotsQuery: jest.fn(),
  useGetMyCarsQuery: jest.fn(),
  useGetMyMembershipsQuery: jest.fn(),
  useGetPublicAppSettingsQuery: jest.fn(),
  useGetWashServicesQuery: jest.fn(),
  useStartStripeBookingsCheckoutMutation: jest.fn(),
}));
jest.mock('../app/store/company.api', () => ({
  useGetMyCompanyFeaturesQuery: jest.fn(),
}));
jest.mock('../app/store/pending-payment', () => ({
  savePendingStripePayment: jest.fn(),
}));

const mockBookingQueries = () => {
  (useGetMyBookingsQuery as jest.Mock).mockReturnValue({
    data: {data: []},
    isFetching: false,
  });
  (useGetMyCompanyFeaturesQuery as jest.Mock).mockReturnValue({
    data: {data: {features: {societies: true, memberships: true}}},
  });
  (useGetMyCarsQuery as jest.Mock).mockReturnValue({
    data: {data: []},
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  });
  (useGetMyMembershipsQuery as jest.Mock).mockReturnValue({
    data: {data: []},
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  });
  (useGetPublicAppSettingsQuery as jest.Mock).mockReturnValue({
    data: {data: {operations: {}}},
  });
  (useGetWashServicesQuery as jest.Mock).mockReturnValue({
    data: {data: []},
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  });
  (useGetAvailableSlotsQuery as jest.Mock).mockReturnValue({
    currentData: {data: []},
    isFetching: false,
    isError: false,
    refetch: jest.fn(),
  });
  (useCreateCustomerBookingMutation as jest.Mock).mockReturnValue([
    jest.fn(),
    {isLoading: false},
  ]);
  (useStartStripeBookingsCheckoutMutation as jest.Mock).mockReturnValue([
    jest.fn(),
    {isLoading: false},
  ]);
};

describe('customer booking step validation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBookingQueries();
  });

  const renderBookingScreen = () => {
    const props = {
      navigation: {navigate: jest.fn(), setParams: jest.fn()},
      route: {params: {mode: 'Individual'}},
    } as unknown as React.ComponentProps<typeof CustomerBookingScreen>;
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <CustomerBookingScreen {...props} />,
      );
    });
    return renderer;
  };

  it('keeps the first step open and shows its validation errors on continue', () => {
    const renderer = renderBookingScreen();
    const continueButton = renderer?.root.findByProps({
      accessibilityLabel: 'Continue to schedule',
    });

    ReactTestRenderer.act(() => continueButton?.props.onPress());

    const visibleText = renderer?.root
      .findAllByType(Text)
      .map(node => node.props.children);
    expect(visibleText).toContain('Choose an active verified car.');
    expect(visibleText).toContain('Select your car');
    expect(visibleText).not.toContain('Select a date range');

    ReactTestRenderer.act(() => renderer?.unmount());
  });

  it('also blocks direct tab navigation when the current step is invalid', () => {
    const renderer = renderBookingScreen();
    const scheduleTab = renderer?.root.findByProps({
      accessibilityRole: 'tab',
      accessibilityLabel: 'Schedule',
    });

    ReactTestRenderer.act(() => scheduleTab?.props.onPress());

    const visibleText = renderer?.root
      .findAllByType(Text)
      .map(node => node.props.children);
    expect(visibleText).toContain('Choose an active verified car.');
    expect(visibleText).toContain('Select your car');
    expect(visibleText).not.toContain('Select a date range');

    ReactTestRenderer.act(() => renderer?.unmount());
  });

  it('routes customers to membership schedules when no manual plan is eligible', () => {
    const navigation = {navigate: jest.fn(), setParams: jest.fn()};
    const props = {
      navigation,
      route: {params: {mode: 'Membership'}},
    } as unknown as React.ComponentProps<typeof CustomerBookingScreen>;
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <CustomerBookingScreen {...props} />,
      );
    });

    const visibleText = renderer?.root
      .findAllByType(Text)
      .map(node => node.props.children);
    expect(visibleText).toContain('Choose a membership');
    expect(visibleText).toContain(
      'No active, paid non-monthly membership with washes remaining is available for this car. Monthly membership washes are scheduled automatically; view their dates under Memberships.',
    );
    expect(visibleText).not.toContain('Select a date range');

    const viewMembershipsButton = renderer?.root.findByProps({
      accessibilityLabel: 'View memberships and wash dates',
    });
    ReactTestRenderer.act(() => viewMembershipsButton?.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('CustomerMemberships');

    ReactTestRenderer.act(() => renderer?.unmount());
  });
});
