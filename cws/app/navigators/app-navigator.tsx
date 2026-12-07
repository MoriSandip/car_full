import React, {useEffect} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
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
import {colors} from '../theme/colors';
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
import ApiRequestUi from '../components/mobile/api-request-ui';
import PaymentReturnHandler from '../components/mobile/payment-return-handler';
import {MobileDrawerProvider} from '../components/mobile/ui';
import {activityApi} from '../store/activity.api';
import {useGetMyCompanyFeaturesQuery} from '../store/company.api';
import type {CompanyFeatures} from '../store/company.api';

const Stack = createStackNavigator<NavigatorParamList>();
const Tab = createBottomTabNavigator<NavigatorParamList>();
const navigationContainerRef =
  createNavigationContainerRef<NavigatorParamList>();

const HomeTabIcon = ({color, size}: {color: string; size: number}) => (
  <Feather name="home" color={color} size={size} />
);
const BookingTabIcon = ({color, size}: {color: string; size: number}) => (
  <Feather name="plus-circle" color={color} size={size} />
);
const ProfileTabIcon = ({color, size}: {color: string; size: number}) => (
  <Feather name="user" color={color} size={size} />
);
const ScheduleTabIcon = ({color, size}: {color: string; size: number}) => (
  <Feather name="calendar" color={color} size={size} />
);
const ClockTabIcon = ({color, size}: {color: string; size: number}) => (
  <Feather name="clock" color={color} size={size} />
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

const CustomerTabs = ({features}: {features: CompanyFeatures}) => (
  <Tab.Navigator
    initialRouteName={
      features.bookings ? 'CustomerDashboard' : 'CustomerProfile'
    }
    screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.gray,
      tabBarStyle: styles.tabBar,
      tabBarLabelStyle: styles.tabLabel,
      tabBarItemStyle: styles.tabItem,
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

const WorkerTabs = ({features}: {features: CompanyFeatures}) => (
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
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.gray,
      tabBarStyle: styles.tabBar,
      tabBarLabelStyle: styles.tabLabel,
      tabBarItemStyle: styles.tabItem,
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

const CustomerFlow = ({features}: {features: CompanyFeatures}) => (
  <Stack.Navigator screenOptions={{headerShown: false}}>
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
  </Stack.Navigator>
);

const WorkerFlow = ({features}: {features: CompanyFeatures}) => (
  <Stack.Navigator screenOptions={{headerShown: false}}>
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
  </Stack.Navigator>
);

const AppFlow = () => {
  const {hydrated, token, user} = useAppSelector(state => state.auth);
  const shouldLoadFeatures =
    Boolean(token) &&
    (user?.role === 'CUSTOMER' || user?.role === 'WORKER');
  const featuresQuery = useGetMyCompanyFeaturesQuery(undefined, {
    skip: !shouldLoadFeatures,
    pollingInterval: shouldLoadFeatures ? 30_000 : 0,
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
        const saved = await loadAuthCredentials();
        if (!mounted) return;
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
        store.dispatch(restoreCredentials(null));
      }
    };

    restore();
    return () => {
      mounted = false;
    };
  }, []);

  if (!hydrated) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.loadingText}>
          Starting CarWash...
        </Text>
      </View>
    );
  }

  if (shouldLoadFeatures && !featuresQuery.data?.data.features) {
    if (featuresQuery.isError) {
      return (
        <View style={styles.loading}>
          <Text style={styles.loadingText}>
            Could not load company modules.
          </Text>
          <Pressable onPress={() => featuresQuery.refetch()}>
            <Text style={styles.loadingText}>Tap to retry</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.loadingText}>Loading company modules…</Text>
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

export const AppNavigator = () => (
  <Provider store={store}>
    <GestureHandlerRootView style={styles.root}>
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

const styles = StyleSheet.create({
  root: {flex: 1},
  loading: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  loadingText: {marginTop: 10, color: colors.gray},
  tabBar: {
    height: 70,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingTop: 7,
    paddingBottom: 8,
    backgroundColor: colors.white,
    borderTopWidth: 0,
    borderRadius: 23,
    elevation: 14,
    shadowColor: '#153244',
    shadowOffset: {width: 0, height: 7},
    shadowOpacity: 0.13,
    shadowRadius: 14,
  },
  tabLabel: {fontSize: 11, fontWeight: '700', marginTop: 2},
  tabItem: {paddingVertical: 2},
});
