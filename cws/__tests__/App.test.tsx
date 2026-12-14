// /**
//  * @format
//  */

// import React from 'react';
// import ReactTestRenderer from 'react-test-renderer';

// jest.mock('@react-native-async-storage/async-storage', () => ({
//   __esModule: true,
//   default: {
//     getItem: jest.fn().mockResolvedValue(null),
//     setItem: jest.fn().mockResolvedValue(undefined),
//     removeItem: jest.fn().mockResolvedValue(undefined),
//   },
// }));

// jest.mock('react-native-keychain', () => ({
//   ACCESSIBLE: {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly'},
//   getGenericPassword: jest.fn().mockResolvedValue(false),
//   resetGenericPassword: jest.fn().mockResolvedValue(true),
//   setGenericPassword: jest.fn().mockResolvedValue(true),
// }));

// jest.mock('react-native-gesture-handler', () => {
//   const ReactModule = require('react');
//   return {
//     GestureHandlerRootView: ({children}: {children: React.ReactNode}) =>
//       ReactModule.createElement(
//         'GestureHandlerRootView',
//         {testID: 'gesture-handler-root'},
//         children,
//       ),
//   };
// });

// jest.mock('react-native-camera-kit', () => ({
//   __esModule: true,
//   Camera: () => null,
//   CameraType: {Back: 'back', Front: 'front'},
//   default: {},
// }));

// jest.mock('react-native-permissions', () => ({
//   PERMISSIONS: {
//     ANDROID: {CAMERA: 'android.permission.CAMERA'},
//     IOS: {CAMERA: 'ios.permission.CAMERA'},
//   },
//   RESULTS: {GRANTED: 'granted'},
//   request: jest.fn().mockResolvedValue('granted'),
// }));

// jest.mock('@react-native-community/geolocation', () => ({
//   getCurrentPosition: jest.fn(),
//   watchPosition: jest.fn(),
//   clearWatch: jest.fn(),
//   stopObserving: jest.fn(),
// }));

// jest.mock('@react-navigation/native', () => {
//   const ReactModule = require('react');
//   return {
//     NavigationContainer: ({children}: {children: React.ReactNode}) =>
//       ReactModule.createElement(ReactModule.Fragment, null, children),
//     createNavigationContainerRef: () => ({getRootState: jest.fn()}),
//     useNavigation: () => ({navigate: jest.fn()}),
//     useRoute: () => ({name: 'AuthScreen'}),
//   };
// });

// jest.mock('react-native-vector-icons/Feather', () => 'Feather');

// jest.mock('@react-navigation/bottom-tabs', () => {
//   const ReactModule = require('react');
//   const navigator = {
//     Navigator: ({children}: {children: React.ReactNode}) =>
//       ReactModule.createElement(ReactModule.Fragment, null, children),
//     Screen: () => null,
//   };
//   return {createBottomTabNavigator: () => navigator};
// });

// jest.mock('@react-navigation/stack', () => {
//   const ReactModule = require('react');
//   const navigator = {
//     Navigator: ({children}: {children: React.ReactNode}) =>
//       ReactModule.createElement(ReactModule.Fragment, null, children),
//     Screen: () => null,
//   };
//   return {createStackNavigator: () => navigator};
// });

// import App from '../App';

<<<<<<< HEAD
// test('renders correctly', async () => {
//   let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;
//   await ReactTestRenderer.act(async () => {
//     renderer = ReactTestRenderer.create(<App />);
//     await new Promise<void>(resolve => setImmediate(resolve));
//   });
//   expect(renderer).toBeDefined();
//   expect(
//     renderer?.root.findByProps({testID: 'gesture-handler-root'}),
//   ).toBeDefined();
// }, 20000);
=======
test('renders correctly', async () => {
  let renderer: ReturnType<typeof ReactTestRenderer.create> | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    await new Promise<void>(resolve => setImmediate(resolve));
  });
  expect(renderer).toBeDefined();
  expect(
    renderer?.root.findByProps({testID: 'gesture-handler-root'}),
  ).toBeDefined();
  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
}, 20000);
>>>>>>> 85c1ddb (new_Changes)
