import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import {
  ActionButton,
  FilterBottomSheet,
  IconActionButton,
  Page,
} from '../app/components/mobile/ui';
import {mobileTheme} from '../app/theme/mobile-theme';

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: jest.fn() }),
  useRoute: () => ({ name: 'AuthScreen' }),
}));

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({top: 0, right: 0, bottom: 0, left: 0}),
}));

let mockIsConnected = true;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
  },
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { refresh: jest.fn() },
  useNetInfo: () => ({ isConnected: mockIsConnected }),
}));

jest.mock('../app/store/hooks', () => ({
  useAppSelector: () => null,
}));

jest.mock('../app/store/store', () => ({
  logout: jest.fn(),
}));

jest.mock('../app/store/company.api', () => ({
  useGetMyCompanyFeaturesQuery: () => ({ data: undefined }),
}));

describe('Mobile UI controls', () => {
  it('keeps icon actions accessible and forwards presses', () => {
    const onPress = jest.fn();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <IconActionButton
          accessibilityLabel="Download receipt"
          icon="download"
          onPress={onPress}
        />,
      );
    });

    const button = renderer?.root.findByProps({
      accessibilityLabel: 'Download receipt',
    });
    expect(button?.props.accessibilityLabel).toBe('Download receipt');
    ReactTestRenderer.act(() => {
      button?.props.onPress({});
    });
    expect(onPress).toHaveBeenCalledTimes(1);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('applies filter changes and resets selected options from the sheet', () => {
    const setVisible = jest.fn();
    const onChange = jest.fn();
    const onApply = jest.fn();
    const onReset = jest.fn();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <FilterBottomSheet
          visible
          setVisible={setVisible}
          title="Filter transactions"
          subtitle="Choose status"
          groups={[
            {
              key: 'status',
              title: 'Status',
              value: 'Paid',
              defaultValue: '',
              options: [
                {label: 'All', value: ''},
                {label: 'Paid', value: 'Paid'},
              ],
              onChange,
            },
          ]}
          onApply={onApply}
          onReset={onReset}
        />,
      );
    });

    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({accessibilityLabel: 'Reset filters'})
        .props.onPress({});
    });
    expect(onChange).toHaveBeenCalledWith('');
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(setVisible).toHaveBeenCalledWith(false);

    setVisible.mockClear();
    ReactTestRenderer.act(() => {
      renderer?.root
        .findByProps({accessibilityLabel: 'Apply filters'})
        .props.onPress({});
    });
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(setVisible).toHaveBeenCalledWith(false);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

});

describe('Page keyboard handling', () => {
  it('keeps secondary button labels visible and forwards quick presses', () => {
    const onPress = jest.fn();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <ActionButton
          title="Continue"
          variant="secondary"
          onPress={onPress}
        />,
      );
    });

    const button = renderer?.root.findByProps({
      accessibilityRole: 'button',
    });
    const label = renderer?.root.findByType(Text);
    expect(StyleSheet.flatten(button?.props.style).backgroundColor).toBe(
      '#000000',
    );
    expect(StyleSheet.flatten(label?.props.style).color).toBe(
      mobileTheme.colors.white,
    );
    ReactTestRenderer.act(() => {
      button?.props.onPress({});
      button?.props.onPress({});
    });
    expect(onPress).toHaveBeenCalledTimes(2);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('avoids the keyboard on every mobile page for iOS and Android', () => {
    const originalPlatform = Platform.OS;

    try {
      for (const os of ['ios', 'android'] as const) {
        Object.defineProperty(Platform, 'OS', {
          configurable: true,
          value: os,
        });

        let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;
        ReactTestRenderer.act(() => {
          renderer = ReactTestRenderer.create(
            <Page>
              <Text>Form field</Text>
            </Page>,
          );
        });

        const keyboardAvoidingView =
          renderer?.root.findByType(KeyboardAvoidingView);
        if (!keyboardAvoidingView) {
          throw new Error('Page did not render a keyboard avoiding view');
        }
        expect(keyboardAvoidingView.props.behavior).toBe(
          os === 'ios' ? 'padding' : 'height',
        );
        expect(keyboardAvoidingView.props.style).toEqual({ flex: 1 });

        const scrollView = renderer?.root.findByType(ScrollView);
        expect(scrollView?.props.keyboardShouldPersistTaps).toBe('handled');
        expect(scrollView?.props.keyboardDismissMode).toBe('none');
        expect(StyleSheet.flatten(scrollView?.props.style).flex).toBe(1);

        ReactTestRenderer.act(() => {
          renderer?.unmount();
        });
      }
    } finally {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: originalPlatform,
      });
    }
  });

  it('keeps the keyboard open while scrolling list pages', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <Page
          listData={['first']}
          listKeyExtractor={item => item}
          renderListItem={({item}) => <Text>{item}</Text>}
        />,
      );
    });

    const list = renderer?.root.findByType(FlatList);
    expect(list?.props.keyboardDismissMode).toBe('none');
    expect(list?.props.keyboardShouldPersistTaps).toBe('handled');
    expect(StyleSheet.flatten(list?.props.style).flex).toBe(1);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('shows shared empty and offline states', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <Page
          listData={[]}
          listKeyExtractor={() => 'empty'}
          renderListItem={() => null}
          isLoading={false}
        />,
      );
    });
    expect(
      renderer?.root.findAllByType(Text).some(node =>
        node.props.children?.includes('Nothing here yet'),
      ),
    ).toBe(true);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });

    mockIsConnected = false;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <Page
          listData={[]}
          listKeyExtractor={() => 'offline'}
          renderListItem={() => null}
          isLoading={false}
        />,
      );
    });
    expect(
      renderer?.root.findAllByType(Text).some(node =>
        node.props.children?.includes('You are offline'),
      ),
    ).toBe(true);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
    mockIsConnected = true;
  });
});
