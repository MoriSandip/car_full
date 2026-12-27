import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import CustomerOffersScreen from '../app/screens/mobile/customer-offers.screen';
import {useGetCustomerPromotionsQuery} from '../app/store/customer.api';

type MockTabProps = {
  tabs: Array<{value: string; label: string}>;
  active: string;
  onChange: (value: string) => void;
};

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('../app/components/mobile/themed', () => {
  const {Text, View} = require('react-native');
  return {ThemedText: Text, ThemedView: View};
});
jest.mock('../app/components/mobile/RemoteImage', () => 'RemoteImage');
jest.mock('../app/settings/mobile-settings', () => ({
  useMobileSettings: () => ({
    palette: {
      paleBlue: '#E8F5EE',
      primary: '#13795B',
      primaryDark: '#075F51',
      ink: '#18312E',
      muted: '#71817B',
      border: '#DDE7E3',
      surface: '#FFFFFF',
    },
  }),
}));
jest.mock('../app/store/customer.api', () => ({
  useGetCustomerPromotionsQuery: jest.fn(),
}));
jest.mock('../app/components/mobile/ui', () => {
  const ReactMock = require('react');
  const {Text, TouchableOpacity, View} = require('react-native');
  return {
    Card: ({children}: {children?: React.ReactNode}) =>
      ReactMock.createElement(View, null, children),
    colors: {primary: '#13795B', paleBlue: '#E8F5EE'},
    Page: ({
      children,
      listData,
    }: {
      children?: React.ReactNode;
      listData: unknown[];
    }) =>
      ReactMock.createElement(
        View,
        {testID: 'offers-page', listData},
        children,
      ),
    PageTitle: () => null,
    SegmentedTabs: ({tabs, active, onChange}: MockTabProps) =>
      ReactMock.createElement(
        View,
        null,
        ...tabs.map(tab =>
          ReactMock.createElement(
            TouchableOpacity,
            {
              key: tab.value,
              accessibilityRole: 'tab',
              accessibilityLabel: tab.label,
              accessibilityState: {selected: active === tab.value},
              onPress: () => onChange(tab.value),
            },
            ReactMock.createElement(Text, null, tab.label),
          ),
        ),
      ),
    showGlobalError: jest.fn(),
  };
});

const promotions = [
  {
    _id: 'offer-1',
    title: 'Weekend wash',
    kind: 'Offer',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
  },
  {
    _id: 'legacy-offer',
    title: 'Legacy offer',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
  },
  {
    _id: 'ad-1',
    title: 'New service',
    kind: 'Advertisement',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
  },
];

describe('CustomerOffersScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useGetCustomerPromotionsQuery as jest.Mock).mockReturnValue({
      data: {data: promotions},
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: jest.fn(),
    });
  });

  it('switches between offers and ads while keeping legacy items under offers', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<CustomerOffersScreen />);
    });

    const getVisiblePromotionIds = () =>
      renderer?.root
        .findByProps({testID: 'offers-page'})
        .props.listData.map((promotion: { _id: string }) => promotion._id);

    expect(getVisiblePromotionIds()).toEqual(['offer-1', 'legacy-offer']);

    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({accessibilityLabel: 'Ads'})
        .props.onPress();
    });
    expect(getVisiblePromotionIds()).toEqual(['ad-1']);

    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({accessibilityLabel: 'Offers'})
        .props.onPress();
    });
    expect(getVisiblePromotionIds()).toEqual(['offer-1', 'legacy-offer']);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });
});
