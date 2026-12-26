import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';
import WorkerAttendanceScreen from '../app/screens/mobile/worker-attendance.screen';
import {
  useGetMyAttendanceQuery,
  useGetMyShiftQuery,
  usePunchAttendanceMutation,
} from '../app/store/worker.api';

type MockButtonProps = {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
};
type MockChildrenProps = {children?: React.ReactNode};
type MockTextProps = {text: string};

jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(),
}));
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {getCurrentPosition: jest.fn()},
}));
jest.mock('react-native-permissions', () => ({
  PERMISSIONS: {IOS: {CAMERA: 'camera', LOCATION_WHEN_IN_USE: 'location'}},
  RESULTS: {GRANTED: 'granted', BLOCKED: 'blocked'},
  request: jest.fn(),
}));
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
jest.mock('../app/components/mobile/RemoteImage', () => 'RemoteImage');
jest.mock('../app/components/mobile/motion-aware-activity-indicator', () => 'ActivityIndicator');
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
      {accessibilityRole: 'button', onPress, disabled},
      ReactMock.createElement(NativeText, null, title),
    );
  return {
    ActionButton: Button,
    Card: ({children}: MockChildrenProps) =>
      ReactMock.createElement(NativeView, null, children),
    colors: {},
    IconActionButton: () => null,
    InfoMessage: ({text}: MockTextProps) =>
      ReactMock.createElement(NativeText, null, text),
    LoadingSkeleton: () => null,
    Page: ({children}: MockChildrenProps) =>
      ReactMock.createElement(NativeView, null, children),
    UploadActionButton: Button,
  };
});
jest.mock('../app/store/worker.api', () => ({
  useGetMyAttendanceQuery: jest.fn(),
  useGetMyShiftQuery: jest.fn(),
  usePunchAttendanceMutation: jest.fn(),
}));
jest.mock('../app/utils/mobile-image', () => ({
  describeImageAsset: jest.fn(),
  imageDataUrl: jest.fn(),
  MAX_IMAGE_UPLOAD_DATA_URL_LENGTH: 5000000,
  photoPickerOptions: jest.fn(),
}));

describe('worker attendance screen', () => {
  it('shows shift and attendance punch sections together without tabs', () => {
    (useGetMyAttendanceQuery as jest.Mock).mockReturnValue({
      data: {data: null},
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    });
    (useGetMyShiftQuery as jest.Mock).mockReturnValue({
      data: {
        data: {
          startTime: '09:00',
          endTime: '17:00',
          societyId: {name: 'Sample society'},
        },
      },
      isLoading: false,
      isError: false,
      refetch: jest.fn(),
    });
    (usePunchAttendanceMutation as jest.Mock).mockReturnValue([
      jest.fn(),
      {isLoading: false},
    ]);

    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<WorkerAttendanceScreen />);
    });

    const visibleText = renderer?.root
      .findAllByType(Text)
      .map(node => node.props.children);
    expect(visibleText).toContain("Today's shift");
    expect(visibleText).toContain('Attendance selfie');
    expect(visibleText).toContain('Take selfie');
    expect(visibleText).toContain('Punch in');
    expect(
      renderer?.root.findAllByProps({accessibilityRole: 'tab'}),
    ).toHaveLength(0);

    ReactTestRenderer.act(() => renderer?.unmount());
  });
});
