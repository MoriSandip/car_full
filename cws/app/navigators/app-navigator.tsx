<<<<<<< HEAD
import React, {useEffect, useState} from 'react';
=======
import React, {useEffect, useRef} from 'react';
>>>>>>> 85c1ddb (new_Changes)
import {
  Animated,
  Pressable,
  StatusBar,
  StyleSheet,
  StatusBar,
  Text,
  View,
} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Provider} from 'react-redux';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import type {NavigationState, PartialState} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createStackNavigator} from '@react-navigation/stack';
import Feather from 'react-native-vector-icons/Feather';

import {NavigatorParamList} from './navigation-route';
<<<<<<< HEAD
import { mobileTheme } from '../theme/mobile-theme';
import {
  MobileSettingsProvider,
  useMobileSettings,
} from '../settings/mobile-settings';
=======
import {useMobilePalette} from '../theme/mobile-theme';
import {motion, stackTransition, useReducedMotion} from '../components/mobile/motion';
>>>>>>> 85c1ddb (new_Changes)
import {store} from '../store/store';
import {restoreCredentials} from '../store/auth.slice';
import {useAppSelector} from '../store/hooks';
import {
  loadAuthCredentials,
  saveAuthCredentials,
} from '../store/secure-auth';
import AuthScreen from '../screens/mobile/auth.screen';
import CustomerHomeScreen from '../screens/mobile/customer-home.screen';
import CustomerBookingScreen from '../screens/mobile/customer-booking.screen';
import CustomerBookingsScreen from '../screens/mobile/customer-bookings.screen';
import CustomerPaymentHistoryScreen from '../screens/mobile/customer-payment-history.screen';
import CustomerWalletScreen from '../screens/mobile/customer-wallet.screen';
import CustomerStatusScreen from '../screens/mobile/customer-status.screen';
import CustomerAssetsScreen from '../screens/mobile/customer-assets.screen';
import CustomerMembershipsScreen from '../screens/mobile/customer-memberships.screen';
import CustomerSupportScreen from '../screens/mobile/customer-support.screen';
import WorkerHomeScreen from '../screens/mobile/worker-home.screen';
import WorkerJobsScreen from '../screens/mobile/worker-jobs.screen';
import WorkerAttendanceScreen from '../screens/mobile/worker-attendance.screen';
import WorkerAttendanceReportScreen from '../screens/mobile/worker-attendance-report.screen';
import WorkerCashTransactionsScreen from '../screens/mobile/worker-cash-transactions.screen';
import WorkerLeavePayrollScreen from '../screens/mobile/worker-leave-payroll.screen';
import ProfileScreen from '../screens/mobile/profile.screen';
import CompanyDetailsScreen from '../screens/mobile/company-details.screen';
import SettingsScreen from '../screens/mobile/settings.screen';
import OnboardingScreen from '../screens/mobile/onboarding.screen';
import ApiRequestUi from '../components/mobile/api-request-ui';
import PaymentReturnHandler from '../components/mobile/payment-return-handler';
import {MobileDrawerProvider} from '../components/mobile/ui';
import MotionAwareActivityIndicator from '../components/mobile/motion-aware-activity-indicator';
import {activityApi} from '../store/activity.api';
import {useGetMyCompanyFeaturesQuery} from '../store/company.api';
import type {CompanyFeatures} from '../store/company.api';

const colors = mobileTheme.colors;

const Stack = createStackNavigator<NavigatorParamList>();
const Tab = createBottomTabNavigator<NavigatorParamList>();
const navigationContainerRef =
  createNavigationContainerRef<NavigatorParamList>();

const AnimatedTabIcon = ({
  name,
  color,
  size,
  focused,
}: {
  name: React.ComponentProps<typeof Feather>['name'];
  color: string;
  size: number;
  focused: boolean;
}) => {
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(focused ? 1 : 0);
      return;
    }
    const animation = Animated.spring(progress, {
      toValue: focused ? 1 : 0,
      ...motion.spring.tab,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [focused, progress, reducedMotion]);

  return (
    <Animated.View
      style={{
        transform: [
          {
            scale: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 1.08],
            }),
          },
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [1, -1],
            }),
          },
        ],
      }}
    >
      <Feather name={name} color={color} size={size} />
    </Animated.View>
  );
};

const HomeTabIcon = (props: {color: string; size: number; focused: boolean}) => (
  <AnimatedTabIcon name="home" {...props} />
);
const BookingTabIcon = (props: {color: string; size: number; focused: boolean}) => (
  <AnimatedTabIcon name="plus-circle" {...props} />
);
const ProfileTabIcon = (props: {color: string; size: number; focused: boolean}) => (
  <AnimatedTabIcon name="user" {...props} />
);
const ScheduleTabIcon = (props: {color: string; size: number; focused: boolean}) => (
  <AnimatedTabIcon name="calendar" {...props} />
);
const ClockTabIcon = (props: {color: string; size: number; focused: boolean}) => (
  <AnimatedTabIcon name="clock" {...props} />
);

const activeRouteName = (
  state: NavigationState | PartialState<NavigationState> | undefined,
): string | undefined => {
  if (!state?.routes.length) return undefined;
  const route = state.routes[state.index ?? 0];
  if (route.state) return activeRouteName(route.state);
  return route.name;
};

let lastTrackedMobileRoute = '';

const trackMobileRoute = (
  state: NavigationState | PartialState<NavigationState> | undefined,
) => {
  const {token} = store.getState().auth;
  if (!token) {
    lastTrackedMobileRoute = '';
    return;
  }
  const route = activeRouteName(state);
  if (!route || route === 'AuthScreen') return;
  const path = `/mobile/${route}`;
  if (path === lastTrackedMobileRoute) return;
  lastTrackedMobileRoute = path;
  store.dispatch(
    activityApi.endpoints.recordActivityPageView.initiate({path}),
  );
};

const CustomerTabs = ({features}: {features: CompanyFeatures}) => {
<<<<<<< HEAD
  const {palette} = useMobileSettings();
=======
  const theme = useMobilePalette();
>>>>>>> 85c1ddb (new_Changes)
  return (
  <Tab.Navigator
    initialRouteName={
      features.bookings ? 'CustomerDashboard' : 'CustomerProfile'
    }
    screenOptions={{
      headerShown: false,
<<<<<<< HEAD
      tabBarActiveTintColor: palette.primary,
      tabBarInactiveTintColor: palette.muted,
      tabBarStyle: [
        styles.tabBar,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
        },
      ],
=======
      tabBarActiveTintColor: theme.primary,
      tabBarInactiveTintColor: theme.muted,
      tabBarStyle: [styles.tabBar, {backgroundColor: theme.surface, borderColor: theme.border}],
>>>>>>> 85c1ddb (new_Changes)
      tabBarLabelStyle: styles.tabLabel,
      tabBarItemStyle: styles.tabItem,
      tabBarHideOnKeyboard: true,
    }}>
    {features.bookings && (
      <Tab.Screen
        name="CustomerDashboard"
        component={CustomerHomeScreen}
        options={{
          title: 'Home',
          tabBarLabel: 'Home',
          tabBarIcon: HomeTabIcon,
        }}
      />
    )}
    {features.bookings && (
      <Tab.Screen
        name="CustomerBooking"
        component={CustomerBookingScreen}
        options={{
          title: 'Book wash',
          tabBarLabel: 'Booking',
          tabBarIcon: BookingTabIcon,
        }}
      />
    )}
    <Tab.Screen
      name="CustomerProfile"
      component={ProfileScreen}
      options={{
        title: 'Profile',
        tabBarLabel: 'Profile',
        tabBarIcon: ProfileTabIcon,
      }}
    />
  </Tab.Navigator>
  );
};

const WorkerTabs = ({features}: {features: CompanyFeatures}) => {
<<<<<<< HEAD
  const {palette} = useMobileSettings();
=======
  const theme = useMobilePalette();
>>>>>>> 85c1ddb (new_Changes)
  return (
  <Tab.Navigator
    initialRouteName={
      features.workers && features.bookings
        ? 'WorkerDashboard'
        : features.workers
          ? 'WorkerAttendance'
          : 'WorkerProfile'
    }
    screenOptions={{
      headerShown: false,
<<<<<<< HEAD
      tabBarActiveTintColor: palette.primary,
      tabBarInactiveTintColor: palette.muted,
      tabBarStyle: [
        styles.tabBar,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
        },
      ],
=======
      tabBarActiveTintColor: theme.primary,
      tabBarInactiveTintColor: theme.muted,
      tabBarStyle: [styles.tabBar, {backgroundColor: theme.surface, borderColor: theme.border}],
>>>>>>> 85c1ddb (new_Changes)
      tabBarLabelStyle: styles.tabLabel,
      tabBarItemStyle: styles.tabItem,
      tabBarHideOnKeyboard: true,
    }}>
    {features.workers && features.bookings && (
      <Tab.Screen
        name="WorkerDashboard"
        component={WorkerHomeScreen}
        options={{
          title: 'Overview',
          tabBarLabel: 'Home',
          tabBarIcon: HomeTabIcon,
        }}
      />
    )}
    {features.workers && features.bookings && (
      <Tab.Screen
        name="WorkerJobs"
        component={WorkerJobsScreen}
        options={{
          title: 'My Schedule',
          tabBarLabel: 'Schedule',
          tabBarIcon: ScheduleTabIcon,
        }}
      />
    )}
    {features.workers && (
      <Tab.Screen
        name="WorkerAttendance"
        component={WorkerAttendanceScreen}
        options={{
          title: 'Punch in/out',
          tabBarLabel: 'Punch',
          tabBarIcon: ClockTabIcon,
        }}
      />
    )}
    <Tab.Screen
      name="WorkerProfile"
      component={ProfileScreen}
      options={{
        title: 'Profile',
        tabBarLabel: 'Profile',
        tabBarIcon: ProfileTabIcon,
      }}
    />
  </Tab.Navigator>
  );
};

const CustomerFlow = ({features}: {features: CompanyFeatures}) => {
  const reducedMotion = useReducedMotion();
  return (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animation: reducedMotion ? 'none' : 'fade_from_bottom',
    transitionSpec: reducedMotion ? undefined : stackTransition,
    }}
  >
    <Stack.Screen
      name="CustomerMain"
      children={() => <CustomerTabs features={features} />}
    />
    {features.payments && (
      <Stack.Screen
        name="CustomerTransactions"
        component={CustomerPaymentHistoryScreen}
      />
    )}
    {features.payments && (
      <Stack.Screen name="CustomerWallet" component={CustomerWalletScreen} />
    )}
    {features.bookings && (
      <Stack.Screen
        name="CustomerBookings"
        component={CustomerBookingsScreen}
      />
    )}
    {features.bookings && (
      <Stack.Screen name="CustomerStatus" component={CustomerStatusScreen} />
    )}
    {features.memberships && (
      <Stack.Screen
        name="CustomerMemberships"
        component={CustomerMembershipsScreen}
      />
    )}
    {features.support && (
      <Stack.Screen name="CustomerSupport" component={CustomerSupportScreen} />
    )}
    {features.societies && (
      <Stack.Screen name="CustomerSociety" component={CustomerAssetsScreen} />
    )}
    {features.societies && (
      <Stack.Screen name="CustomerFlat" component={CustomerAssetsScreen} />
    )}
    {features.societies && (
      <Stack.Screen name="CustomerCar" component={CustomerAssetsScreen} />
    )}
    <Stack.Screen name="CustomerCompany" component={CompanyDetailsScreen} />
    <Stack.Screen name="Settings" component={SettingsScreen} />
  </Stack.Navigator>
  );
};

const WorkerFlow = ({features}: {features: CompanyFeatures}) => {
  const reducedMotion = useReducedMotion();
  return (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animation: reducedMotion ? 'none' : 'fade_from_bottom',
    transitionSpec: reducedMotion ? undefined : stackTransition,
    }}
  >
    <Stack.Screen
      name="WorkerMain"
      children={() => <WorkerTabs features={features} />}
    />
    {features.workers && (
      <Stack.Screen
        name="WorkerAttendanceReport"
        component={WorkerAttendanceReportScreen}
      />
    )}
    {features.workers && (
      <Stack.Screen
        name="WorkerLeavePayroll"
        component={WorkerLeavePayrollScreen}
      />
    )}
    {features.workers && features.payments && (
      <Stack.Screen
        name="WorkerCashTransactions"
        component={WorkerCashTransactionsScreen}
      />
    )}
    <Stack.Screen name="WorkerProfile" component={ProfileScreen} />
    <Stack.Screen name="WorkerCompany" component={CompanyDetailsScreen} />
    <Stack.Screen name="Settings" component={SettingsScreen} />
  </Stack.Navigator>
  );
};

const AppFlow = () => {
  const theme = useMobilePalette();
  const {hydrated, token, user} = useAppSelector(state => state.auth);
  const {palette} = useMobileSettings();
  const [onboardingComplete, setOnboardingComplete] = useState<
    boolean | null
  >(null);
  const shouldLoadFeatures =
    Boolean(token) &&
    (user?.role === 'CUSTOMER' || user?.role === 'WORKER');
  const featuresQuery = useGetMyCompanyFeaturesQuery(undefined, {
    skip: !shouldLoadFeatures,
  });

  useEffect(() => {
    let mounted = true;
    const restore = async () => {
      try {
        try {
          await AsyncStorage.removeItem('carwash.auth');
        } catch {
          console.warn('Could not clear the previous local sign-in record.');
        }
        const [saved, onboardingValue] = await Promise.all([
          loadAuthCredentials(),
          AsyncStorage.getItem('carwash.onboarding.complete'),
        ]);
        if (!mounted) return;
        setOnboardingComplete(onboardingValue === 'true');
        if (!saved) {
          store.dispatch(restoreCredentials(null));
          return;
        }

        const savedUser = saved.user;
        if (
          saved.token &&
          savedUser?._id &&
          savedUser.name &&
          savedUser.email &&
          (savedUser.role === 'CUSTOMER' || savedUser.role === 'WORKER')
        ) {
          store.dispatch(
            restoreCredentials({
              token: saved.token,
              user: {
                _id: savedUser._id,
                name: savedUser.name,
                email: savedUser.email,
                phone: savedUser.phone,
                role: savedUser.role,
              },
            }),
          );
        } else {
          await saveAuthCredentials(null);
          store.dispatch(restoreCredentials(null));
        }
      } catch {
        console.warn('Could not securely restore saved sign-in.');
        if (mounted) setOnboardingComplete(false);
        store.dispatch(restoreCredentials(null));
      }
    };

    restore();
    return () => {
      mounted = false;
    };
  }, []);

  if (!hydrated || onboardingComplete === null) {
    return (
<<<<<<< HEAD
      <View
        style={[styles.loading, { backgroundColor: palette.canvas }]}>
        <ActivityIndicator color={palette.primary} />
        <Text style={[styles.loadingText, { color: palette.muted }]}>
=======
      <View style={styles.loading}>
        <MotionAwareActivityIndicator color={theme.primary} />
        <Text style={[styles.loadingText, {color: theme.muted}]}>
>>>>>>> 85c1ddb (new_Changes)
          Starting CarWash...
        </Text>
      </View>
    );
  }

  if (!onboardingComplete) {
    return (
      <OnboardingScreen
        onComplete={() => {
          setOnboardingComplete(true);
          AsyncStorage.setItem('carwash.onboarding.complete', 'true').catch(
            () => {
              console.warn('Could not save onboarding completion.');
            },
          );
        }}
      />
    );
  }

  if (shouldLoadFeatures && !featuresQuery.data?.data.features) {
    if (featuresQuery.isError) {
      return (
<<<<<<< HEAD
        <View
          style={[styles.loading, { backgroundColor: palette.canvas }]}>
          <Text style={[styles.loadingText, { color: palette.muted }]}>
            Could not load company modules.
          </Text>
          <Pressable onPress={() => featuresQuery.refetch()}>
            <Text
              style={[styles.loadingText, { color: palette.primary }]}>
              Tap to retry
            </Text>
=======
        <View style={styles.loading}>
          <Text style={[styles.loadingText, {color: theme.ink}]}>
            Could not load company modules.
          </Text>
          <Pressable onPress={() => featuresQuery.refetch()}>
            <Text style={[styles.loadingText, {color: theme.primary}]}>Tap to retry</Text>
>>>>>>> 85c1ddb (new_Changes)
          </Pressable>
        </View>
      );
    }
    return (
<<<<<<< HEAD
      <View
        style={[styles.loading, { backgroundColor: palette.canvas }]}>
        <ActivityIndicator color={palette.primary} />
        <Text style={[styles.loadingText, { color: palette.muted }]}>
          Loading company modules…
        </Text>
=======
      <View style={styles.loading}>
        <MotionAwareActivityIndicator color={theme.primary} />
        <Text style={[styles.loadingText, {color: theme.muted}]}>Loading company modules…</Text>
>>>>>>> 85c1ddb (new_Changes)
      </View>
    );
  }

  const features = featuresQuery.data?.data.features;
  if (token && user?.role === 'CUSTOMER') {
    return features ? <CustomerFlow features={features} /> : null;
  }
  if (token && user?.role === 'WORKER') {
    return features ? <WorkerFlow features={features} /> : null;
  }

  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      <Stack.Screen name="AuthScreen" component={AuthScreen} />
    </Stack.Navigator>
  );
};

<<<<<<< HEAD
const AppShell = () => {
  const { themeMode } = useMobileSettings();
  return (
    <Provider store={store}>
      <StatusBar
        barStyle={themeMode === 'dark' ? 'light-content' : 'dark-content'}
      />
      <GestureHandlerRootView style={styles.root}>
=======
export const AppNavigator = () => {
  const theme = useMobilePalette();
  return (
    <Provider store={store}>
      <GestureHandlerRootView style={styles.root}>
        <StatusBar
          barStyle={theme.isDark ? 'light-content' : 'dark-content'}
        />
>>>>>>> 85c1ddb (new_Changes)
        <NavigationContainer
          onReady={() => {
            lastTrackedMobileRoute = '';
            trackMobileRoute(navigationContainerRef.getRootState());
          }}
          ref={navigationContainerRef}
          onStateChange={trackMobileRoute}>
          <MobileDrawerProvider>
            <AppFlow />
          </MobileDrawerProvider>
        </NavigationContainer>
        <ApiRequestUi />
        <PaymentReturnHandler />
      </GestureHandlerRootView>
    </Provider>
  );
};
<<<<<<< HEAD

export const AppNavigator = () => (
  <MobileSettingsProvider>
    <AppShell />
  </MobileSettingsProvider>
);
=======
>>>>>>> 85c1ddb (new_Changes)

const styles = StyleSheet.create({
  root: {flex: 1},
  loading: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  loadingText: {marginTop: 10, color: '#647384'},
  tabBar: {
<<<<<<< HEAD
    height: 68,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingTop: 6,
    paddingBottom: 7,
    backgroundColor: colors.white,
=======
    height: 70,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingTop: 7,
    paddingBottom: 8,
    backgroundColor: '#FFFFFF',
>>>>>>> 85c1ddb (new_Changes)
    borderTopWidth: 0,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DEE8E3',
  },
  tabLabel: {fontSize: 11, fontWeight: '700', marginTop: 2},
  tabItem: {paddingVertical: 2},
});
