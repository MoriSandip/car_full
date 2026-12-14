import React from 'react';
import {StyleSheet, View} from 'react-native';
import {AppNavigator} from './app/navigators/app-navigator';
import {startPushNotifications} from './app/notifications/push-notifications';
import ForegroundPushBanner from './app/components/mobile/foreground-push-banner';

startPushNotifications();

const App = () => {
  return (
    <View style={styles.root}>
      <AppNavigator />
      <ForegroundPushBanner />
    </View>
  );
};

const styles = StyleSheet.create({root: {flex: 1}});

export default App;
