import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text, TextInput} from 'react-native';
import {TextField} from '../app/components/mobile/ui';

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(),
  },
  useNetInfo: () => ({isConnected: true}),
}));
jest.mock('../app/store/store', () => ({logout: jest.fn()}));
jest.mock('../app/store/hooks', () => ({useAppSelector: jest.fn()}));
jest.mock('../app/store/company.api', () => ({
  useGetMyCompanyFeaturesQuery: jest.fn(),
}));
jest.mock('../app/components/mobile/motion', () => ({
  motion: {duration: {press: 0}, easing: {standard: undefined}},
  useReducedMotion: () => true,
}));
jest.mock('../app/settings/mobile-settings', () => ({
  useMobileSettings: () => ({
    language: 'en',
    palette: {
      primary: '#000000',
      muted: '#666666',
      border: '#DDDDDD',
      surfaceMuted: '#F5F5F5',
      ink: '#111111',
      danger: '#CC0000',
      dangerSoft: '#FFEEEE',
    },
  }),
}));

describe('TextField labels and errors', () => {
  it('shows an accessible field label and its validation error', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <TextField
          accessibilityLabel="Email address"
          placeholder="Email"
          value=""
          onChangeText={jest.fn()}
          invalid
          error="Enter a valid email address."
        />,
      );
    });

    const textContents = renderer?.root
      .findAllByType(Text)
      .map(node => node.props.children);
    expect(textContents).toContain('Email address');
    expect(textContents).toContain('Enter a valid email address.');
    expect(renderer?.root.findByType(TextInput).props['aria-invalid']).toBe(
      true,
    );

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('does not duplicate a label that is rendered by the parent form', () => {
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <TextField
          label={null}
          accessibilityLabel="Subject"
          placeholder="Enter a subject"
          value=""
          onChangeText={jest.fn()}
        />,
      );
    });

    expect(renderer?.root.findAllByType(Text)).toHaveLength(0);
    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });
});
