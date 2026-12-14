import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Modal } from 'react-native';
import ApiRequestUi from '../app/components/mobile/api-request-ui';
import {
  beginApiRequest,
  getRequestUiSnapshot,
  requestApiConfirmation,
} from '../app/store/request-ui';

jest.mock('react-native-vector-icons/Feather', () => 'Feather');

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
  },
}));

describe('API request progress UI', () => {
  it('closes the confirmation modal after one cancel click', async () => {
    const confirmation = requestApiConfirmation('deleteCustomerCarMutation');
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<ApiRequestUi />);
    });

    expect(renderer?.root.findAllByType(Modal)).toHaveLength(1);
    const cancelButton = renderer?.root.findByProps({
      accessibilityLabel: 'Cancel confirmation',
    });

    ReactTestRenderer.act(() => {
      cancelButton?.props.onPress();
    });

    await expect(confirmation).resolves.toBe(false);
    expect(renderer?.root.findAllByType(Modal)).toHaveLength(0);
    expect(getRequestUiSnapshot().confirmation).toBeNull();

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('closes the confirmation modal after confirm even when the action fails', async () => {
    const confirmation = requestApiConfirmation('deleteCustomerCarMutation');
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<ApiRequestUi />);
    });

    const confirmButton = renderer?.root.findByProps({
      accessibilityLabel: 'Confirm action',
    });
    ReactTestRenderer.act(() => {
      confirmButton?.props.onPress();
    });

    await expect(confirmation).resolves.toBe(true);
    let finishRequest: ReturnType<typeof beginApiRequest> = () => {};
    ReactTestRenderer.act(() => {
      finishRequest = beginApiRequest();
      finishRequest({
        success: false,
        title: 'Action failed',
        message: 'The action could not be completed.',
      });
    });

    expect(renderer?.root.findAllByType(Modal)).toHaveLength(0);
    expect(getRequestUiSnapshot()).toMatchObject({
      confirmation: null,
      outcome: { success: false, title: 'Action failed' },
    });

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

<<<<<<< HEAD
  it('shows a custom full-screen loader while a request is pending', () => {
=======
  it('shows a transparent blocking loader while a request is pending', () => {
>>>>>>> 85c1ddb (new_Changes)
    const finishRequest = beginApiRequest();
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<ApiRequestUi />);
    });

    expect(renderer?.root.findAllByType(Modal)).toHaveLength(1);
<<<<<<< HEAD
    expect(renderer?.root.findByProps({ accessibilityRole: 'progressbar' })).toBeDefined();
    expect(renderer?.root.findByProps({ children: 'CarWash' })).toBeDefined();
=======
    expect(renderer?.root.findByType(Modal).props.transparent).toBe(true);
    expect(renderer?.root.findByType(Modal).props.visible).toBe(true);
>>>>>>> 85c1ddb (new_Changes)
    expect(
      renderer?.root.findByProps({ accessibilityRole: 'progressbar' }),
    ).toBeDefined();

    ReactTestRenderer.act(() => {
      renderer?.unmount();
      finishRequest();
    });
  });

  it('shows a dismissible result without blocking navigation', () => {
    const finishRequest = beginApiRequest();
    finishRequest({
      success: true,
      title: 'Action completed',
      message: 'Your changes have been saved successfully.',
    });
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<ApiRequestUi />);
    });

    expect(renderer?.root.findAllByType(Modal)).toHaveLength(0);
    expect(
      renderer?.root.findByProps({ pointerEvents: 'box-none' }),
    ).toBeDefined();
    const dismissButton = renderer?.root.findByProps({
      accessibilityLabel: 'Dismiss action result',
    });
    expect(dismissButton).toBeDefined();

    ReactTestRenderer.act(() => {
      dismissButton?.props.onPress();
      renderer?.unmount();
    });
    expect(getRequestUiSnapshot().outcome).toBeNull();
  });

  it('auto-dismisses a highlighted result after two seconds', () => {
    jest.useFakeTimers();
    const finishRequest = beginApiRequest();
    finishRequest({
      success: true,
      title: 'Action completed',
      message: 'Saved successfully.',
    });
    let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<ApiRequestUi />);
    });
    expect(getRequestUiSnapshot().outcome).not.toBeNull();

    ReactTestRenderer.act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(getRequestUiSnapshot().outcome).toBeNull();

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
    jest.useRealTimers();
  });
});
