import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { KeyboardAvoidingView, Platform, Text } from 'react-native';
import { Page } from '../app/components/mobile/ui';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useRoute: () => ({ name: 'AuthScreen' }),
}));

jest.mock('react-native-vector-icons/Feather', () => 'Feather');

jest.mock('../app/store/hooks', () => ({
  useAppSelector: () => null,
}));

jest.mock('../app/store/store', () => ({
  logout: jest.fn(),
}));

jest.mock('../app/store/company.api', () => ({
  useGetMyCompanyFeaturesQuery: () => ({ data: undefined }),
}));

describe('Page keyboard handling', () => {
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
});
