/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import App from './App';
import { handleBackgroundPush } from './app/notifications/push-notifications';
import { name as appName } from './app.json';

try {
  messaging().setBackgroundMessageHandler(handleBackgroundPush);
} catch (error) {
  console.warn('Firebase Messaging background handling is unavailable.', error);
}
AppRegistry.registerComponent(appName, () => App);
