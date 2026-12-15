import React from 'react';
import {StyleSheet} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {AppNavigator} from './app/navigators/app-navigator';
import {startPushNotifications} from './app/notifications/push-notifications';
import ForegroundPushBanner from './app/components/mobile/foreground-push-banner';

startPushNotifications();

const App = () => {
  return (
    <GestureHandlerRootView style={styles.root}>
      <AppNavigator />
      <ForegroundPushBanner />
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({root: {flex: 1}});

export default App;
