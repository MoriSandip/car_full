
import React from 'react';
import {StyleSheet} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {AppNavigator} from './app/navigators/app-navigator';
import {startPushNotifications} from './app/notifications/push-notifications';
import ForegroundPushBanner from './app/components/mobile/foreground-push-banner';
import MobileErrorBoundary from './app/components/mobile/error-boundary';

startPushNotifications();

const App = () => {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <MobileErrorBoundary>
          <AppNavigator />
          <ForegroundPushBanner />
        </MobileErrorBoundary>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
