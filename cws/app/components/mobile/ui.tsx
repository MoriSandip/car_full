import React, { PropsWithChildren } from 'react';
import {
  Animated,
  DeviceEventEmitter,
  FlatList,
  KeyboardAvoidingView,
  ListRenderItem,
  Modal,
  Keyboard,
  Platform,
  TouchableOpacity,
  TouchableOpacityProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import { BottomSheet } from '../bottomSheet/BottomSheet';
import {
  NavigationProp,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import {
  NavigatorParamList,
  ScreenName,
} from '../../navigators/navigation-route';
import { useAppSelector } from '../../store/hooks';
import { logout } from '../../store/store';
import { useGetMyCompanyFeaturesQuery } from '../../store/company.api';
import {
  type FreeTrialSocietyOption,
  useGetCustomerProfileQuery,
  useGetCustomerPromotionsQuery,
  useGetFreeTrialOptionsQuery,
  useGetFreeTrialStatusQuery,
} from '../../store/customer.api';
import {
  isCompanyRouteEnabled,
  routeCompanyFeatures,
} from '../../utils/company-features';
import { mobileTheme } from '../../theme/mobile-theme';
import { useMobileSettings } from '../../settings/mobile-settings';
import { translateText } from '../../settings/translations';
import {useMobilePalette} from '../../theme/mobile-theme';
import {motion, useReducedMotion} from './motion';
import MotionAwareActivityIndicator from './motion-aware-activity-indicator';
import {useLoadingPress} from './use-loading-press';

const palette = mobileTheme.colors;
const spacing = mobileTheme.spacing;
const radius = mobileTheme.radius;
const typography = mobileTheme.typography;
const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);
const sharedShimmerProgress = new Animated.Value(-1);
let activeShimmerCount = 0;
let sharedShimmerAnimation: Animated.CompositeAnimation | null = null;

const subscribeToShimmer = () => {
  activeShimmerCount += 1;
  if (activeShimmerCount === 1) {
    sharedShimmerAnimation = Animated.loop(
      Animated.timing(sharedShimmerProgress, {
        toValue: 1,
        duration: motion.duration.shimmer,
        easing: motion.easing.linear,
        useNativeDriver: true,
      }),
    );
    sharedShimmerAnimation.start();
  }

  return () => {
    activeShimmerCount -= 1;
    if (activeShimmerCount === 0) {
      sharedShimmerAnimation?.stop();
      sharedShimmerAnimation = null;
      sharedShimmerProgress.setValue(-1);
    }
  };
};

type PageProps<T> = PropsWithChildren<{
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement;
  headerAction?: React.ReactNode;
  listData?: T[];
  renderListItem?: ListRenderItem<T>;
  listKeyExtractor?: (item: T, index: number) => string;
  listFooter?: React.ReactElement | null;
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  errorMessage?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  onEndReached?: () => void;
  onEndReachedThreshold?: number;
}>;

export const SegmentedTabs = ({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{value: string; label: string; icon?: string}>;
  active: string;
  onChange: (value: string) => void;
}) => {
  const {palette: themePalette} = useMobileSettings();
  return (
    <View style={styles.segmentedTabs}>
      {tabs.map(tab => {
        const selected = tab.value === active;
        return (
          <SegmentedTab
            key={tab.value}
            tab={tab}
            selected={selected}
            palette={themePalette}
            onPress={() => onChange(tab.value)}
          />
        );
      })}
    </View>
  );
};

const SegmentedTab = ({
  tab,
  selected,
  palette: themePalette,
  onPress,
}: {
  tab: {value: string; label: string; icon?: string};
  selected: boolean;
  palette: ReturnType<typeof useMobileSettings>['palette'];
  onPress: () => void;
}) => {
  const reduceMotion = useReducedMotion();
  const selection = React.useRef(new Animated.Value(selected ? 1 : 0)).current;

  React.useEffect(() => {
    selection.stopAnimation();
    if (reduceMotion) {
      selection.setValue(selected ? 1 : 0);
      return;
    }
    const animation = Animated.spring(selection, {
      toValue: selected ? 1 : 0,
      ...motion.spring.tab,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, selected, selection]);

  return (
    <Animated.View
      style={[
        styles.segmentedTabWrapper,
        {
          transform: [
            {
              scale: selection.interpolate({
                inputRange: [0, 1],
                outputRange: [0.985, 1],
              }),
            },
          ],
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="tab"
        accessibilityState={{selected}}
        onPress={onPress}
        activeOpacity={0.82}
        style={[
          styles.segmentedTab,
          selected && [
            styles.segmentedTabActive,
            {backgroundColor: themePalette.primary},
          ],
        ]}
      >
        {tab.icon ? (
          <Feather
            name={tab.icon as any}
            size={14}
            color={selected ? themePalette.white : themePalette.muted}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            styles.segmentedTabText,
            {color: selected ? themePalette.white : themePalette.ink},
          ]}
        >
          {tab.label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

type GlobalErrorRequest = {
  messages: string[];
  onClose?: () => void;
};

const GLOBAL_ERROR_EVENT = 'carwash:global-error';
const GLOBAL_ALERT_EVENT = 'carwash:global-alert';

type GlobalAlertButton = {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
};

type GlobalAlertRequest = {
  title: string;
  message?: string;
  buttons: GlobalAlertButton[];
};

export const showGlobalError = (messages: string | string[]) => {
  const normalized = (Array.isArray(messages) ? messages : [messages])
    .map(message => message.trim())
    .filter(Boolean);
  if (normalized.length) {
    DeviceEventEmitter.emit(GLOBAL_ERROR_EVENT, {messages: normalized});
  }
};

export const showGlobalAlert = (
  title: string,
  message?: string,
  buttons?: GlobalAlertButton[],
) => {
  DeviceEventEmitter.emit(GLOBAL_ALERT_EVENT, {
    title,
    message,
    buttons: buttons?.length ? buttons : [{text: 'OK'}],
  } satisfies GlobalAlertRequest);
};

export const ErrorBottomSheet = ({
  visible,
  errors,
  onClose,
}: {
  visible: boolean;
  errors: string[];
  onClose: () => void;
}) => {
  const onCloseRef = React.useRef(onClose);
  const messageKey = errors.join('\u0000');

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    const messages = messageKey ? messageKey.split('\u0000') : [];
    if (!visible || !messages.length) return;
    const request: GlobalErrorRequest = {
      messages,
      onClose: () => onCloseRef.current(),
    };
    DeviceEventEmitter.emit(GLOBAL_ERROR_EVENT, request);
  }, [messageKey, visible]);

  return null;
};

export const GlobalErrorBottomSheet = () => {
  const {palette: themePalette} = useMobileSettings();
  const [errors, setErrors] = React.useState<string[]>([]);
  const closeCallbacks = React.useRef(new Set<() => void>());

  React.useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      GLOBAL_ERROR_EVENT,
      (request: GlobalErrorRequest) => {
        const messages = request.messages
          .map(message => message.trim())
          .filter(Boolean);
        if (request.onClose) closeCallbacks.current.add(request.onClose);
        if (messages.length) {
          setErrors(current => Array.from(new Set([...current, ...messages])));
        }
      },
    );
    return () => subscription.remove();
  }, []);

  const close = () => {
    setErrors([]);
    const callbacks = [...closeCallbacks.current];
    closeCallbacks.current.clear();
    callbacks.forEach(callback => callback());
  };

  return (
    <BottomSheet
      visible={errors.length > 0}
      setVisible={visible => {
        if (!visible) close();
      }}>
      <View
        style={[
          styles.errorSheet,
          {backgroundColor: themePalette.surface},
        ]}
      >
        <View style={styles.sheetHandleContainer}>
          <View
            style={[
              styles.sheetHandle,
              {backgroundColor: themePalette.borderStrong},
            ]}
          />
        </View>
        <Text
          style={[
            styles.errorSheetTitle,
            {color: themePalette.danger},
          ]}
        >
          Please fix these errors
        </Text>
        {errors.map((error, index) => (
          <View
            key={`${error}-${index}`}
            style={[
              styles.errorSheetRow,
              {backgroundColor: themePalette.dangerSoft},
            ]}
          >
            <Feather
              name="alert-circle"
              size={16}
              color={themePalette.danger}
            />
            <Text
              style={[
                styles.errorSheetText,
                {color: themePalette.danger},
              ]}
            >
              {error}
            </Text>
          </View>
        ))}
        <ActionButton title="Close" onPress={close} variant="secondary" />
      </View>
    </BottomSheet>
  );
};

export const Page = <T,>({
  children,
  contentStyle,
  refreshControl,
  headerAction,
  listData,
  renderListItem,
  listKeyExtractor,
  listFooter,
  isLoading,
  isFetching,
  isError,
  errorMessage,
  emptyTitle,
  emptyMessage,
  emptyAction,
  onEndReached,
  onEndReachedThreshold,
}: PageProps<T>) => (
  <PageLayout
    contentStyle={contentStyle}
    refreshControl={refreshControl}
    headerAction={headerAction}
    listData={listData}
    renderListItem={renderListItem}
    listKeyExtractor={listKeyExtractor}
    listFooter={listFooter}
    isLoading={isLoading}
    isFetching={isFetching}
    isError={isError}
    errorMessage={errorMessage}
    emptyTitle={emptyTitle}
    emptyMessage={emptyMessage}
    emptyAction={emptyAction}
    onEndReached={onEndReached}
    onEndReachedThreshold={onEndReachedThreshold}
  >
    {children}
  </PageLayout>
  );

export const NoDataState = ({
  title,
  message,
  action,
}: {
  title?: string;
  message?: string;
  action?: React.ReactNode;
}) => {
  const { palette: themePalette, t } = useMobileSettings();
  return (
    <View style={styles.stateContainer}>
      <View
        style={[styles.stateIcon, { backgroundColor: themePalette.paleBlue }]}
      >
        <Feather name="inbox" size={30} color={themePalette.primary} />
      </View>
      <Text style={[styles.stateTitle, { color: themePalette.ink }]}>
        {title || t('noDataTitle')}
      </Text>
      <Text style={[styles.stateMessage, { color: themePalette.muted }]}>
        {message || t('noDataMessage')}
      </Text>
      {action}
    </View>
  );
};

export const NoInternetState = () => {
  const { palette: themePalette, t } = useMobileSettings();
  const actionColor = themePalette.isDark
    ? themePalette.primaryDark
    : themePalette.primary;
  return (
    <View style={styles.stateContainer}>
      <View
        style={[styles.stateIcon, { backgroundColor: themePalette.paleBlue }]}
      >
        <Feather name="wifi-off" size={30} color={themePalette.primary} />
      </View>
      <Text style={[styles.stateTitle, { color: themePalette.ink }]}>
        {t('noInternetTitle')}
      </Text>
      <Text style={[styles.stateMessage, { color: themePalette.muted }]}>
        {t('noInternetMessage')}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => NetInfo.refresh()}
        activeOpacity={0.82}
        style={[
          styles.stateAction,
          {backgroundColor: actionColor},
        ]}
      >
        <Text
          style={[
            styles.stateActionText,
            {
              color: themePalette.isDark
                ? themePalette.canvas
                : themePalette.white,
            },
          ]}
        >
          {t('retry')}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const customerDrawerItems: DrawerItem[] = [
  {label: 'Home', route: 'CustomerMain', icon: 'home'},
  {label: 'My bookings', route: 'CustomerBookings', icon: 'calendar'},
  {
    label: 'Introductory trial',
    route: 'CustomerTrialBooking',
    icon: 'droplet',
  },
  {
    label: 'Schedule requests',
    route: 'CustomerScheduleRequests',
    icon: 'bell',
  },
  {label: 'Cleaning status', route: 'CustomerStatus', icon: 'activity'},
  {label: 'Memberships', route: 'CustomerMemberships', icon: 'award'},
  {label: 'Offers & Ads', route: 'CustomerOffers', icon: 'tag'},
  {
    label: 'Payment history',
    route: 'CustomerTransactions',
    icon: 'credit-card',
  },
  {label: 'My wallet', route: 'CustomerWallet', icon: 'dollar-sign'},
  {
    label: 'Complaints & Support',
    route: 'CustomerSupport',
    icon: 'life-buoy',
  },
];

const workerDrawerItems: DrawerItem[] = [
  {label: 'Home', route: 'WorkerMain', icon: 'home'},
  {
    label: 'Attendance report',
    route: 'WorkerAttendanceReport',
    icon: 'bar-chart-2',
  },
  {
    label: 'Cash transactions',
    route: 'WorkerCashTransactions',
    icon: 'dollar-sign',
  },
  {label: 'Leave', route: 'WorkerLeavePayroll', icon: 'calendar'},
  {
    label: 'Pause task requests',
    route: 'WorkerPauseTasks',
    icon: 'pause-circle',
  },
  {label: 'Payslips', route: 'WorkerPayslips', icon: 'file-text'},
];

export const hasAvailableIntroductoryTrial = (
  societies:
    | Array<{
        trialAvailable: boolean;
        cars: Array<Pick<FreeTrialSocietyOption['cars'][number], 'eligible'>>;
      }>
    | undefined,
) =>
  Boolean(
    societies?.some(
      society =>
        society.trialAvailable && society.cars.some(car => car.eligible),
    ),
  );

type DrawerItem = {
  label: string;
  route: ScreenName;
  icon: string;
};
const societyManagementDrawerItems: DrawerItem[] = [
  {label: 'Society', route: 'CustomerSociety', icon: 'home'},
  {label: 'Flat', route: 'CustomerFlat', icon: 'grid'},
  {label: 'Car', route: 'CustomerCar', icon: 'truck'},
];

export const getDrawerMenuConfig = (
  role?: string,
  preferences: {hideOffersAndAds?: boolean} = {},
) => ({
  items:
    role === 'CUSTOMER'
      ? preferences.hideOffersAndAds
        ? customerDrawerItems.filter(item => item.route !== 'CustomerOffers')
        : customerDrawerItems
      : role === 'WORKER'
        ? workerDrawerItems
        : [],
  showSocietyManagement: role === 'CUSTOMER',
});

const customerPrimaryDrawerRoutes = new Set<ScreenName>([
  'CustomerMain',
  'CustomerBookings',
  'CustomerTrialBooking',
  'CustomerStatus',
]);

export const isCurrentDrawerDestination = (
  screenName: ScreenName,
  activeRoute: string,
) =>
  screenName === activeRoute ||
  (screenName === 'CustomerMain' && activeRoute === 'CustomerDashboard') ||
  (screenName === 'WorkerMain' && activeRoute === 'WorkerDashboard');

const DrawerContext = React.createContext<(routeName: string) => void>(
  () => {},
);

const screenTitles: Record<string, string> = {
  CustomerDashboard: 'Home',
  NotificationScreen: 'Notifications',
  CustomerBooking: 'Book a wash',
  CustomerProfile: 'Profile',
  CustomerCompany: 'Company',
  CustomerBookings: 'My bookings',
  CustomerTrialBooking: 'Introductory trial',
  CustomerScheduleRequests: 'Schedule requests',
  CustomerTransactions: 'Payment history',
  CustomerWallet: 'My wallet',
  CustomerSupport: 'Complaints & Support',
  CustomerStatus: 'Cleaning status',
  CustomerMemberships: 'Memberships',
  CustomerOffers: 'Offers & Ads',
  CustomerSociety: 'Society',
  CustomerFlat: 'Flat',
  CustomerCar: 'Car',
  WorkerDashboard: 'Home',
  WorkerJobs: 'Assigned jobs',
  WorkerAttendance: 'My attendance',
  WorkerAttendanceReport: 'Attendance report',
  WorkerCashTransactions: 'Cash transactions',
  WorkerProfile: 'Profile',
  WorkerCompany: 'Company',
  WorkerLeavePayroll: 'Leave',
  WorkerPauseTasks: 'Pause task requests',
  WorkerPayslips: 'Payslips',
};
export const MobileDrawerProvider = ({ children }: PropsWithChildren) => {
  const [drawerMounted, setDrawerMounted] = React.useState(false);
  const [activeRoute, setActiveRoute] = React.useState('');
  const [societyManagementExpanded, setSocietyManagementExpanded] =
    React.useState(false);
  const navigation = useNavigation<NavigationProp<NavigatorParamList>>();
  const user = useAppSelector(state => state.auth.user);
  const {
    data: trialStatusResponse,
    isLoading: isLoadingTrialStatus,
    isError: isTrialStatusError,
  } = useGetFreeTrialStatusQuery(undefined, {
    skip: user?.role !== 'CUSTOMER',
    pollingInterval: 30_000,
    refetchOnMountOrArgChange: true,
  });
  const {
    data: trialOptionsResponse,
    isLoading: isLoadingTrialOptions,
    isError: isTrialOptionsError,
  } = useGetFreeTrialOptionsQuery(undefined, {
    skip: user?.role !== 'CUSTOMER',
    refetchOnMountOrArgChange: true,
  });
  const trialUsed = trialStatusResponse?.data.trialUsed === true;
  const hasAvailableTrial =
    !isLoadingTrialStatus &&
    !isTrialStatusError &&
    !trialUsed &&
    !isLoadingTrialOptions &&
    !isTrialOptionsError &&
    hasAvailableIntroductoryTrial(trialOptionsResponse?.data);
  const {
    data: promotionsResponse,
    isLoading: isLoadingPromotions,
  } = useGetCustomerPromotionsQuery(undefined, {
    skip: user?.role !== 'CUSTOMER',
  });
  const {
    data: customerProfileResponse,
    isLoading: isLoadingCustomerProfile,
  } = useGetCustomerProfileQuery(undefined, {
    skip: user?.role !== 'CUSTOMER',
  });
  const hasActivePromotions = (promotionsResponse?.data?.length ?? 0) > 0;
  const { palette: themePalette, language } = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const {width: windowWidth} = useWindowDimensions();
  const drawerProgress = React.useRef(new Animated.Value(0)).current;
  const submenuProgress = React.useRef(new Animated.Value(0)).current;
  const drawerAnimation = React.useRef<Animated.CompositeAnimation | null>(null);
  const drawerFrame = React.useRef<number | null>(null);
  const {data: featureResponse} = useGetMyCompanyFeaturesQuery(undefined, {
    skip: !user,
  });
  const features = featureResponse?.data?.features;
  const customerHomeTab = features?.bookings
    ? 'CustomerDashboard'
    : 'CustomerProfile';
  const workerHomeTab =
    features?.workers && features.bookings
      ? 'WorkerDashboard'
      : features?.workers
        ? 'WorkerAttendance'
        : 'WorkerProfile';
  const isWorker = user?.role === 'WORKER';
  const drawerMenuConfig = getDrawerMenuConfig(user?.role, {
    hideOffersAndAds:
      customerProfileResponse?.data?.hideOffersAndAds === true,
  });
  const allDrawerItems = drawerMenuConfig.items;
  const drawerItems = allDrawerItems.filter(item => {
    if (item.route === 'CustomerTrialBooking' && !hasAvailableTrial) {
      return false;
    }
    if (
      item.route === 'CustomerOffers' &&
      (isLoadingPromotions ||
        isLoadingCustomerProfile ||
        !customerProfileResponse ||
        !hasActivePromotions)
    ) {
      return false;
    }
    const requiredFeatures = routeCompanyFeatures(item.route);
    return (
      requiredFeatures.length === 0 ||
      Boolean(features && isCompanyRouteEnabled(features, item.route))
    );
  });
  const primaryDrawerItems = isWorker
    ? drawerItems
    : drawerItems.filter(item => customerPrimaryDrawerRoutes.has(item.route));
  const secondaryDrawerItems = isWorker
    ? []
    : drawerItems.filter(item => !customerPrimaryDrawerRoutes.has(item.route));
  const societyDrawerItems = drawerMenuConfig.showSocietyManagement
    ? societyManagementDrawerItems.filter(item => {
        const requiredFeatures = routeCompanyFeatures(item.route);
        return (
          requiredFeatures.length === 0 ||
          Boolean(features && isCompanyRouteEnabled(features, item.route))
        );
      })
    : [];
  const submenuHeight = societyDrawerItems.length * 54 +
    Math.max(0, societyDrawerItems.length - 1) * 6;
  const isSocietyActive = societyDrawerItems.some(item =>
    isCurrentDrawerDestination(item.route, activeRoute),
  );
  const initials = user?.name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');
  const resetCustomerStack = (
    screenName:
      | 'CustomerBookings'
      | 'CustomerTrialBooking'
      | 'CustomerScheduleRequests'
      | 'CustomerStatus'
      | 'CustomerMemberships'
      | 'CustomerOffers'
      | 'CustomerSociety'
      | 'CustomerFlat'
      | 'CustomerCar'
      | 'CustomerTransactions'
      | 'CustomerWallet'
      | 'CustomerSupport'
      | 'CustomerCompany'
      | 'NotificationScreen',
  ) => {
    const homeRoute = {
      name: 'CustomerMain' as const,
      params: {screen: customerHomeTab},
    };
    navigation.reset({
      index: 1,
      routes: [homeRoute, { name: screenName }],
    });
  };
  const resetWorkerStack = (
    screenName:
      | 'WorkerAttendanceReport'
      | 'WorkerCashTransactions'
      | 'WorkerProfile'
      | 'WorkerLeavePayroll'
      | 'WorkerPauseTasks'
      | 'WorkerPayslips'
      | 'WorkerCompany'
      | 'NotificationScreen',
  ) => {
    const homeRoute = {
      name: 'WorkerMain' as const,
      params: {screen: workerHomeTab},
    };
    navigation.reset({
      index: 1,
      routes: [homeRoute, { name: screenName }],
    });
  };
  const openDrawer = (routeName: string) => {
    Keyboard.dismiss();
    drawerAnimation.current?.stop();
    if (drawerFrame.current !== null) {
      cancelAnimationFrame(drawerFrame.current);
      drawerFrame.current = null;
    }
    setActiveRoute(routeName);
    setSocietyManagementExpanded(
      ['CustomerSociety', 'CustomerFlat', 'CustomerCar'].includes(routeName),
    );
    setDrawerMounted(true);
    drawerProgress.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) {
      drawerFrame.current = requestAnimationFrame(() => {
        drawerFrame.current = null;
        const animation = Animated.timing(drawerProgress, {
          toValue: 1,
          duration: motion.duration.component,
          easing: motion.easing.enter,
          useNativeDriver: true,
        });
        drawerAnimation.current = animation;
        animation.start();
      });
    }
  };
  const closeDrawer = () => {
    if (drawerFrame.current !== null) {
      cancelAnimationFrame(drawerFrame.current);
      drawerFrame.current = null;
    }
    drawerAnimation.current?.stop();
    if (reduceMotion) {
      drawerProgress.setValue(0);
      setDrawerMounted(false);
      return;
    }
    const animation = Animated.timing(drawerProgress, {
      toValue: 0,
      duration: motion.duration.dismissal,
      easing: motion.easing.exit,
      useNativeDriver: true,
    });
    drawerAnimation.current = animation;
    animation.start(({finished}) => {
      if (finished) setDrawerMounted(false);
    });
  };
  React.useEffect(() => {
    if (reduceMotion) {
      submenuProgress.setValue(societyManagementExpanded ? 1 : 0);
      return;
    }
    const animation = Animated.timing(submenuProgress, {
      toValue: societyManagementExpanded ? 1 : 0,
      duration: motion.duration.component,
      easing: motion.easing.standard,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [
    reduceMotion,
    societyManagementExpanded,
    submenuHeight,
    submenuProgress,
  ]);
  React.useEffect(
    () => () => {
      drawerAnimation.current?.stop();
      if (drawerFrame.current !== null) {
        cancelAnimationFrame(drawerFrame.current);
      }
    },
    [],
  );
  const navigateTo = (screenName: ScreenName) => {
    switch (screenName) {
      case 'CustomerStatus':
        resetCustomerStack('CustomerStatus');
        break;
      case 'CustomerMain':
        navigation.reset({
          index: 0,
          routes: [
            {
              name: 'CustomerMain',
              params: {screen: customerHomeTab},
            },
          ],
        });
        break;
      case 'CustomerBookings':
        resetCustomerStack('CustomerBookings');
        break;
      case 'CustomerTrialBooking':
        resetCustomerStack('CustomerTrialBooking');
        break;
      case 'CustomerScheduleRequests':
        resetCustomerStack('CustomerScheduleRequests');
        break;
      case 'CustomerMemberships':
        resetCustomerStack('CustomerMemberships');
        break;
      case 'CustomerOffers':
        resetCustomerStack('CustomerOffers');
        break;
      case 'CustomerSociety':
        resetCustomerStack('CustomerSociety');
        break;
      case 'CustomerFlat':
        resetCustomerStack('CustomerFlat');
        break;
      case 'CustomerCar':
        resetCustomerStack('CustomerCar');
        break;
      case 'CustomerTransactions':
        resetCustomerStack('CustomerTransactions');
        break;
      case 'CustomerWallet':
        resetCustomerStack('CustomerWallet');
        break;
      case 'CustomerSupport':
        resetCustomerStack('CustomerSupport');
        break;
      case 'CustomerCompany':
        resetCustomerStack('CustomerCompany');
        break;
      case 'NotificationScreen':
        if (isWorker) resetWorkerStack('NotificationScreen');
        else resetCustomerStack('NotificationScreen');
        break;
      case 'WorkerAttendanceReport':
        resetWorkerStack('WorkerAttendanceReport');
        break;
      case 'WorkerCashTransactions':
        resetWorkerStack('WorkerCashTransactions');
        break;
      case 'WorkerMain':
        navigation.reset({
          index: 0,
          routes: [
            {
              name: 'WorkerMain',
              params: {screen: workerHomeTab},
            },
          ],
        });
        break;
      case 'WorkerProfile':
        resetWorkerStack('WorkerProfile');
        break;
      case 'WorkerLeavePayroll':
        resetWorkerStack('WorkerLeavePayroll');
        break;
      case 'WorkerPauseTasks':
        resetWorkerStack('WorkerPauseTasks');
        break;
      case 'WorkerPayslips':
        resetWorkerStack('WorkerPayslips');
        break;
      case 'WorkerCompany':
        resetWorkerStack('WorkerCompany');
        break;
    }
  };
  const navigateFromDrawer = (screenName: ScreenName) => {
    closeDrawer();
    if (isCurrentDrawerDestination(screenName, activeRoute)) return;
    requestAnimationFrame(() => navigateTo(screenName));
  };
  const isActiveDrawerItem = (screenName: ScreenName) =>
    isCurrentDrawerDestination(screenName, activeRoute);
  const renderDrawerItem = (item: DrawerItem) => {
    const active = isActiveDrawerItem(item.route);
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{selected: active}}
        key={item.route}
        onPress={() => navigateFromDrawer(item.route)}
        activeOpacity={0.82}
        style={[
          styles.drawerItem,
          active && [
            styles.drawerItemActive,
            {backgroundColor: themePalette.paleBlue},
          ],
        ]}
      >
        <View
          style={[
            styles.drawerItemIcon,
            {
              backgroundColor: active
                ? themePalette.surface
                : themePalette.canvas,
            },
          ]}
        >
          <Feather
            name={item.icon}
            size={18}
            color={active ? themePalette.primaryDark : themePalette.primary}
          />
        </View>
        <Text
          style={[
            styles.drawerItemText,
            {color: active ? themePalette.primaryDark : themePalette.ink},
            active && styles.drawerItemTextActive,
          ]}
        >
          {translateText(language, item.label)}
        </Text>
        <Feather
          name="chevron-right"
          size={17}
          color={active ? themePalette.primary : themePalette.muted}
        />
      </TouchableOpacity>
    );
  };

  return (
    <DrawerContext.Provider
      value={openDrawer}
    >
      {children}
      <Modal
        visible={drawerMounted}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeDrawer}
      >
        <Animated.View
          style={[styles.drawerOverlay, {opacity: drawerProgress}]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close navigation menu"
            onPress={closeDrawer}
            style={styles.drawerScrim}
          />
          <Animated.View
            style={[
              styles.drawer,
              {backgroundColor: themePalette.surface},
              {
                transform: [
                  {
                    translateX: drawerProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-Math.min(windowWidth * 0.84, 350), 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.drawerHeader,
                {
                  backgroundColor: themePalette.surfaceMuted,
                  borderColor: themePalette.border,
                },
              ]}
            >
              <View style={[styles.drawerAvatar, {backgroundColor: themePalette.paleBlue}]}>
                <Text style={[styles.drawerAvatarText, {color: themePalette.primaryDark}]}>{initials || 'CW'}</Text>
              </View>
              <View style={styles.drawerIdentity}>
                <Text style={[styles.drawerRole, {color: themePalette.primary}]}>
                  {translateText(language, isWorker ? 'WORKER ACCOUNT' : 'CUSTOMER ACCOUNT')}
                </Text>
                <Text style={[styles.drawerName, {color: themePalette.ink}]} numberOfLines={1}>
                  {translateText(language, user?.name || 'CarWash user')}
                </Text>
                <Text style={[styles.drawerEmail, {color: themePalette.muted}]} numberOfLines={1}>
                  {user?.email || ''}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close navigation menu"
                onPress={closeDrawer}
                style={[styles.closeButton, {backgroundColor: themePalette.canvas}]}
              >
                <Feather name="x" size={20} color={themePalette.ink} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.drawerSection, {color: themePalette.muted}]}>
              {translateText(language, isWorker ? 'WORKER WORKFLOW' : 'CUSTOMER WORKFLOW')}
            </Text>
            <ScrollView
              style={styles.drawerItems}
              contentContainerStyle={styles.drawerItemsContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {primaryDrawerItems.map(renderDrawerItem)}
              {societyDrawerItems.length ? (
                <>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Society Management"
                    accessibilityState={{
                      expanded: societyManagementExpanded,
                      selected: isSocietyActive,
                    }}
                    onPress={() =>
                      setSocietyManagementExpanded(value => !value)
                    }
                    activeOpacity={0.82}
                    style={[
                      styles.drawerItem,
                      isSocietyActive && {
                        backgroundColor: themePalette.paleBlue,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.drawerItemIcon,
                        {
                          backgroundColor: isSocietyActive
                            ? themePalette.surface
                            : themePalette.canvas,
                        },
                      ]}
                    >
                      <Feather
                        name="layers"
                        size={18}
                        color={
                          isSocietyActive
                            ? themePalette.primaryDark
                            : themePalette.primary
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.drawerItemText,
                        {
                          color: isSocietyActive
                            ? themePalette.primaryDark
                            : themePalette.ink,
                        },
                        isSocietyActive && styles.drawerItemTextActive,
                      ]}
                    >
                      {translateText(language, 'Society Management')}
                    </Text>
                    <Feather
                      name={societyManagementExpanded ? 'chevron-down' : 'chevron-right'}
                      size={17}
                      color={
                        isSocietyActive
                          ? themePalette.primary
                          : themePalette.muted
                      }
                    />
                  </TouchableOpacity>
                  {societyDrawerItems.length ? (
                    <Animated.View
                      pointerEvents={
                        societyManagementExpanded ? 'auto' : 'none'
                      }
                      style={{
                        ...styles.drawerSubmenuAnimated,
                        height: submenuProgress.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, submenuHeight],
                        }),
                        opacity: submenuProgress,
                      }}
                    >
                      {societyDrawerItems.map(item => (
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: isActiveDrawerItem(item.route),
                          }}
                          key={item.route}
                          onPress={() => navigateFromDrawer(item.route)}
                          activeOpacity={0.82}
                          style={[
                            styles.drawerItem,
                            styles.drawerSubItem,
                            isActiveDrawerItem(item.route) && {
                              backgroundColor: themePalette.paleBlue,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.drawerItemIcon,
                              styles.drawerSubItemIcon,
                              {
                                backgroundColor: isActiveDrawerItem(item.route)
                                  ? themePalette.surface
                                  : themePalette.canvas,
                              },
                            ]}
                          >
                            <Feather
                              name={item.icon}
                              size={16}
                              color={
                                isActiveDrawerItem(item.route)
                                  ? themePalette.primaryDark
                                  : themePalette.primary
                              }
                            />
                          </View>
                          <Text
                            style={[
                              styles.drawerItemText,
                              {
                                color: isActiveDrawerItem(item.route)
                                  ? themePalette.primaryDark
                                  : themePalette.ink,
                              },
                              isActiveDrawerItem(item.route) &&
                                styles.drawerItemTextActive,
                            ]}
                          >
                            {translateText(language, item.label)}
                          </Text>
                          <Feather
                            name="chevron-right"
                            size={17}
                            color={themePalette.muted}
                          />
                        </TouchableOpacity>
                      ))}
                    </Animated.View>
                  ) : null}
                </>
              ) : null}
              {secondaryDrawerItems.map(renderDrawerItem)}
            </ScrollView>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                closeDrawer();
                logout();
              }}
              style={[
                styles.signOut,
                {
                  backgroundColor: themePalette.dangerSoft,
                  borderColor: themePalette.dangerSoft,
                },
              ]}
            >
              <Feather name="log-out" size={18} color={themePalette.danger} />
              <Text
                style={[
                  styles.signOutText,
                  { color: themePalette.danger },
                ]}
              >
                {translateText(language, 'Sign out')}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>
      </Modal>
    </DrawerContext.Provider>
  );
};

const PageLayout = <T,>({
  children,
  contentStyle,
  refreshControl,
  headerAction,
  listData,
  renderListItem,
  listKeyExtractor,
  listFooter,
  isLoading,
  isFetching,
  isError,
  errorMessage,
  emptyTitle,
  emptyMessage,
  emptyAction,
  onEndReached,
  onEndReachedThreshold,
}: PageProps<T>) => {
  const openDrawer = React.useContext(DrawerContext);
  const route = useRoute();
  const isFocused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const shouldAnimateEntrance = Boolean(route.name);
  const entrance = React.useRef(
    new Animated.Value(reduceMotion || !shouldAnimateEntrance ? 1 : 0),
  ).current;
  const user = useAppSelector(state => state.auth.user);
  const { palette: themePalette, language } = useMobileSettings();
  const { isConnected } = useNetInfo();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const isWorker = user?.role === 'WORKER';
  const initials = user?.name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');

  const hasList = Boolean(listData && renderListItem);
  const [initialListLoading, setInitialListLoading] = React.useState(
    Boolean(hasList),
  );
  const [initialLoadGuardElapsed, setInitialLoadGuardElapsed] =
    React.useState(false);
  React.useEffect(() => {
    if (!hasList) return;
    setInitialListLoading(true);
    setInitialLoadGuardElapsed(false);
    const guard = setTimeout(
      () => setInitialLoadGuardElapsed(true),
      reduceMotion ? 120 : 180,
    );
    return () => clearTimeout(guard);
  }, [hasList, reduceMotion, route.name]);
  React.useEffect(() => {
    if (!hasList) return;
    if (isError) {
      setInitialListLoading(false);
      return;
    }
    if (
      (listData?.length ?? 0) > 0 ||
      (initialLoadGuardElapsed &&
        isLoading === false &&
        isFetching !== true)
    ) {
      setInitialListLoading(false);
    }
  }, [
    hasList,
    initialLoadGuardElapsed,
    isError,
    isFetching,
    isLoading,
    listData?.length,
  ]);
  React.useEffect(() => {
    if (reduceMotion || !shouldAnimateEntrance) {
      entrance.setValue(1);
      return;
    }
    if (!isFocused) {
      entrance.stopAnimation();
      return;
    }
    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: motion.duration.screen,
      easing: motion.easing.enter,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, isFocused, reduceMotion, route.name, shouldAnimateEntrance]);

  const pageContent =
    isConnected === false ? (
      <NoInternetState />
    ) : hasList ? (
      <FlatList
        data={listData}
        renderItem={renderListItem}
        keyExtractor={listKeyExtractor}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        nestedScrollEnabled
        ListHeaderComponent={<View style={styles.pageHeader}>{children}</View>}
        ListFooterComponent={listFooter ?? undefined}
        ListEmptyComponent={
          initialListLoading || isLoading || isFetching ? (
            <LoadingMessage text="Loading data..." />
          ) : isError ? (
            <InfoMessage
              text={errorMessage || 'Could not load data. Please retry.'}
              variant="error"
            />
          ) : (
            <NoDataState
              title={emptyTitle}
              message={emptyMessage}
              action={emptyAction}
            />
          )
        }
        refreshControl={refreshControl}
        contentContainerStyle={[
          styles.page,
          compact && styles.pageCompact,
          contentStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        bounces
        overScrollMode="never"
        style={[styles.pageScroll, { backgroundColor: themePalette.canvas }]}
        onEndReached={onEndReached}
        onEndReachedThreshold={onEndReachedThreshold ?? 0.45}
        showsVerticalScrollIndicator={false}
      />
    ) : (
      <ScrollView
        refreshControl={refreshControl}
        contentContainerStyle={[
          styles.page,
          compact && styles.pageCompact,
          contentStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentInsetAdjustmentBehavior="automatic"
        nestedScrollEnabled
        style={[styles.pageScroll, { backgroundColor: themePalette.canvas }]}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    );

  return (
    <KeyboardAvoidingView
      style={styles.keyboardAvoiding}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <SafeAreaView
        style={[styles.safe, {backgroundColor: themePalette.canvas}]}
      >
        {user ? (
          <Animated.View
            style={[
              styles.appHeader,
              {
                backgroundColor: themePalette.surface,
                borderBottomColor: themePalette.border,
              },
              {
                opacity: entrance,
                transform: [
                  {
                    translateY: entrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [reduceMotion ? 0 : -10, 0],
                    }),
                  },
                  {
                    scale: entrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [reduceMotion ? 1 : 0.985, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Open navigation menu"
              onPress={() => openDrawer(route.name)}
              activeOpacity={0.82}
              style={[
                styles.menuButton,
                {
                  borderColor: themePalette.border,
                  backgroundColor: themePalette.paleBlue,
                },
              ]}
            >
              <Feather
                name="menu"
                size={21}
                color={themePalette.primaryDark}
              />
            </TouchableOpacity>
            <View style={styles.brandBlock}>
              <View style={styles.roleRow}>
                <View
                  style={[
                    styles.roleDot,
                    {backgroundColor: themePalette.primary},
                  ]}
                />
                <Text
                  style={[styles.roleLabel, {color: themePalette.primary}]}
                >
                  {translateText(
                    language,
                    isWorker ? 'WORKER' : 'CUSTOMER',
                  )}{' '}
                  PORTAL
                </Text>
              </View>
              <Text
                style={[styles.brand, {color: themePalette.ink}]}
                numberOfLines={1}
              >
                {translateText(
                  language,
                  screenTitles[route.name] || 'CarWash',
                )}
              </Text>
            </View>
            {headerAction ?? (
              <View
                style={[
                  styles.avatar,
                  {
                    borderColor: themePalette.border,
                    backgroundColor: themePalette.paleBlue,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.avatarText,
                    {color: themePalette.primaryDark},
                  ]}
                >
                  {initials || 'CW'}
                </Text>
              </View>
            )}
          </Animated.View>
        ) : null}
        <Animated.View
          style={[
            styles.pageMotion,
            {
              opacity: entrance,
              transform: [
                {
                  translateY: entrance.interpolate({
                    inputRange: [0, 1],
                    outputRange: [reduceMotion ? 0 : 16, 0],
                  }),
                },
                {
                  scale: entrance.interpolate({
                    inputRange: [0, 1],
                    outputRange: [reduceMotion ? 1 : 0.975, 1],
                  }),
                },
              ],
            },
          ]}
        >
          {pageContent}
        </Animated.View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
};

export const PageTitle = ({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  return (
    <View style={styles.titleBlock}>
      <Text style={[styles.title, { color: themePalette.ink }]}>
        {translateText(language, title)}
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: themePalette.muted }]}>
          {translateText(language, subtitle)}
        </Text>
      ) : null}
    </View>
  );
};

type MobileTextFieldProps = TextInputProps & {
  invalid?: boolean;
  error?: string;
  label?: string | null;
};

export const TextField = (props: MobileTextFieldProps) => {
  const { palette: themePalette, language } = useMobileSettings();
  const {focusProgress, animateFocus} = useInputFocusProgress();
  const [passwordVisible, setPasswordVisible] = React.useState(false);
  const {
    style,
    invalid,
    error,
    label,
    onFocus,
    onBlur,
    ...inputProps
  } = props;
  const visibleLabel =
    label === null ? '' : label || inputProps.accessibilityLabel || inputProps.placeholder;
  return (
    <View style={styles.inputContainerV2}>
    {visibleLabel ? (
      <Text style={[styles.fieldLabel, {color: themePalette.ink}]}>
        {translateText(language, visibleLabel)}
      </Text>
    ) : null}

    {/* Input and focus ring share the same positioning parent */}
    <View style={styles.inputWrapper}>
      <TextInput
        placeholderTextColor={themePalette.muted}
        selectionColor={themePalette.primary}
        {...inputProps}
        secureTextEntry={
          inputProps.secureTextEntry ? !passwordVisible : inputProps.secureTextEntry
        }
        underlineColorAndroid="transparent"
        blurOnSubmit={props.multiline ? false : props.blurOnSubmit}
        onFocus={event => {
          animateFocus(true);
          onFocus?.(event);
        }}
        onBlur={event => {
          animateFocus(false);
          onBlur?.(event);
        }}
        aria-invalid={invalid}
        placeholder={
          props.placeholder
            ? translateText(language, props.placeholder)
            : props.placeholder
        }
        style={[
          styles.input,
          props.multiline && styles.multiline,
          {
            color: themePalette.ink,
            borderColor: themePalette.border,
            backgroundColor: themePalette.surfaceMuted,
          },
          invalid && {
            borderColor: themePalette.danger,
            backgroundColor: themePalette.dangerSoft,
          },
          style,
        ]}
      />

      {inputProps.secureTextEntry ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
          onPress={() => setPasswordVisible(visible => !visible)}
          style={{position: 'absolute', right: 10, top: 11, height: 34, width: 34, alignItems: 'center', justifyContent: 'center'}}
        >
          <Feather
            name={passwordVisible ? 'eye-off' : 'eye'}
            size={19}
            color={themePalette.muted}
          />
        </TouchableOpacity>
      ) : null}

      <Animated.View
        pointerEvents="none"
        style={[
          styles.inputFocusRing,
          props.multiline && styles.multilineFocusRing,
          {
            borderColor: themePalette.primary,
            opacity: focusProgress,
          },
        ]}
      />
    </View>

    <FormFieldError message={error} />
  </View>
  );
};

export const FormFieldError = ({message}: {message?: string}) => {
  const {language} = useMobileSettings();
  React.useEffect(() => {
    if (message) showGlobalError(translateText(language, message));
  }, [language, message]);
  return null;
};

const useInputFocusProgress = () => {
  const reduceMotion = useReducedMotion();
  const focusProgress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(
    () => () => focusProgress.stopAnimation(),
    [focusProgress],
  );
  const animateFocus = (focused: boolean) => {
    if (reduceMotion) {
      focusProgress.setValue(focused ? 1 : 0);
      return;
    }
    focusProgress.stopAnimation();
    Animated.timing(focusProgress, {
      toValue: focused ? 1 : 0,
      duration: motion.duration.press,
      easing: motion.easing.standard,
      useNativeDriver: true,
    }).start();
  };
  return {focusProgress, animateFocus};
};

export const SearchFilterBar = ({
  value,
  onChangeText,
  placeholder,
  onFilterPress,
  filterAccessibilityLabel,
  hasActiveFilters,
  onSortPress,
  sortAccessibilityLabel,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onFilterPress: () => void;
  filterAccessibilityLabel: string;
  hasActiveFilters: boolean;
  onSortPress?: () => void;
  sortAccessibilityLabel?: string;
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  const {focusProgress, animateFocus} = useInputFocusProgress();
  return (
  <View style={styles.searchFilterBar}>
    <View style={styles.searchFieldContainer}>
      <View
        style={[
          styles.searchField,
          {
            borderColor: themePalette.border,
            backgroundColor: themePalette.surface,
          },
        ]}
      >
        <Feather name="search" size={17} color={themePalette.muted} />
        <TextInput
          accessibilityLabel={translateText(language, placeholder)}
          placeholder={translateText(language, placeholder)}
          placeholderTextColor={themePalette.muted}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => animateFocus(true)}
          onBlur={() => animateFocus(false)}
          returnKeyType="search"
          style={[styles.searchFieldInput, {color: themePalette.ink}]}
        />
        {value ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => onChangeText('')}
            hitSlop={8}
            style={styles.searchClearButton}
          >
            <Feather name="x" size={15} color={themePalette.muted} />
          </TouchableOpacity>
        ) : null}
      </View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.searchFocusRing,
          {borderColor: themePalette.primary, opacity: focusProgress},
        ]}
      />
    </View>
    {onSortPress ? (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={sortAccessibilityLabel ?? 'Sort entries'}
        onPress={onSortPress}
        activeOpacity={0.82}
        style={[
          styles.searchFilterButton,
          {backgroundColor: themePalette.surface, borderWidth: 1, borderColor: themePalette.border},
        ]}
      >
        <Feather name="arrow-down" size={17} color={themePalette.ink} />
      </TouchableOpacity>
    ) : null}
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={filterAccessibilityLabel}
      onPress={onFilterPress}
      activeOpacity={0.82}
      style={[
        styles.searchFilterButton,
        {backgroundColor: themePalette.primary},
      ]}
    >
      <Feather name="sliders" size={17} color={themePalette.white} />
      
      {hasActiveFilters ? <View style={styles.searchFilterDot} /> : null}
    </TouchableOpacity>
  </View>
  );
};

export const ActionButton = ({
  title,
  onPress,
  disabled,
  loading = false,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: TouchableOpacityProps['onPress'];
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const action = useLoadingPress(onPress, loading, disabled);
  const scale = React.useRef(new Animated.Value(1)).current;
  const buttonTextColor =
    variant === 'secondary'
      ? themePalette.ink
      : themePalette.isDark
      ? themePalette.canvas
      : themePalette.white;
  const primaryButtonColor = themePalette.isDark
    ? themePalette.primaryDark
    : themePalette.primary;
  React.useEffect(() => () => scale.stopAnimation(), [scale]);
  const animateScale = (toValue: number) => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    scale.stopAnimation();
    Animated.spring(scale, {
      toValue,
      ...motion.spring.press,
      useNativeDriver: true,
    }).start();
  };
  return (
  <AnimatedTouchableOpacity
    accessibilityRole="button"
    accessibilityState={{
      disabled: action.isDisabled,
      busy: action.isLoading,
    }}
    onPress={action.onPress}
    disabled={action.isDisabled}
    activeOpacity={0.82}
    onPressIn={() => animateScale(0.98)}
    onPressOut={() => animateScale(1)}
    style={[
      styles.button,
      {
        backgroundColor: primaryButtonColor,
        borderColor: primaryButtonColor,
      },
      variant === 'secondary' && [
        styles.buttonSecondary,
        {
          borderColor: themePalette.border,
          backgroundColor: themePalette.surface,
        },
      ],
      variant === 'danger' && [
        styles.buttonDanger,
        {
          borderColor: themePalette.danger,
          backgroundColor: themePalette.danger,
        },
      ],
      action.isDisabled && styles.buttonDisabled,
      {transform: [{scale}]},
      style,
    ]}
  >
    {action.isLoading ? (
      <View style={styles.actionLoadingContent}>
        <MotionAwareActivityIndicator color={buttonTextColor} />
        <Text style={[styles.buttonText, {color: buttonTextColor}]}>
          {translateText(language, title)}
        </Text>
      </View>
    ) : (
      <Text style={[styles.buttonText, {color: buttonTextColor}]}>
        {translateText(language, title)}
      </Text>
    )}
  </AnimatedTouchableOpacity>
  );
};

export const GlobalAlertBottomSheet = () => {
  const {palette: themePalette} = useMobileSettings();
  const [alert, setAlert] = React.useState<GlobalAlertRequest | null>(null);

  React.useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      GLOBAL_ALERT_EVENT,
      (request: GlobalAlertRequest) => setAlert(request),
    );
    return () => subscription.remove();
  }, []);

  return (
    <BottomSheet
      visible={Boolean(alert)}
      setVisible={visible => {
        if (!visible) setAlert(null);
      }}
    >
      <>
        {alert ? (
          <View
              style={[
                styles.alertSheet,
                {backgroundColor: themePalette.surface},
              ]}
          >
              <View style={styles.alertSheetHeader}>
                <View
                  style={[
                    styles.alertSheetIcon,
                    {backgroundColor: themePalette.primarySoft},
                  ]}
                >
                  <Feather
                    name={
                      alert.buttons.some(button => button.style === 'destructive')
                        ? 'alert-triangle'
                        : 'info'
                    }
                    size={22}
                    color={
                      alert.buttons.some(button => button.style === 'destructive')
                        ? themePalette.danger
                        : themePalette.primary
                    }
                  />
                </View>
                <Text style={[styles.alertSheetTitle, {color: themePalette.ink}]}>
                  {alert.title}
                </Text>
            </View>
              {alert.message ? (
                <Text
                  style={[styles.alertSheetMessage, {color: themePalette.muted}]}
                >
                  {alert.message}
                </Text>
              ) : null}
              <View style={styles.alertSheetActions}>
                {alert.buttons.map((button, index) => (
                  <ActionButton
                    key={`${button.text}-${index}`}
                    title={button.text}
                    variant={
                      button.style === 'cancel'
                        ? 'secondary'
                        : button.style === 'destructive'
                        ? 'danger'
                        : 'primary'
                    }
                    onPress={() => {
                      setAlert(null);
                      button.onPress?.();
                    }}
                  />
                ))}
              </View>
          </View>
        ) : null}
      </>
    </BottomSheet>
  );
};

export const UploadActionButton = ({
  title,
  onPress,
  disabled,
  loading = false,
  variant: _variant = 'primary',
  style,
}: {
  title: string;
  onPress: TouchableOpacityProps['onPress'];
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const action = useLoadingPress(onPress, loading, disabled);
  const scale = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => () => scale.stopAnimation(), [scale]);

  const animateScale = (toValue: number) => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }

    scale.stopAnimation();
    Animated.spring(scale, {
      toValue,
      ...motion.spring.press,
      useNativeDriver: true,
    }).start();
  };

  return (
    <AnimatedTouchableOpacity
      accessibilityRole="button"
      accessibilityState={{
        disabled: action.isDisabled,
        busy: action.isLoading,
      }}
      onPress={action.onPress}
      disabled={action.isDisabled}
      activeOpacity={0.82}
      onPressIn={() => animateScale(0.98)}
      onPressOut={() => animateScale(1)}
      style={[
        styles.button,
        {
          backgroundColor: themePalette.surface,
          borderWidth: 0.7,
          borderColor: themePalette.primary,
          borderRadius: 6,
        },
        action.isDisabled && styles.buttonDisabled,
        { transform: [{ scale }] },
        style,
      ]}
    >
      {action.isLoading ? (
        <MotionAwareActivityIndicator color={themePalette.primary} />
      ) : (
        <Feather name="upload" size={18} color={themePalette.primary} />
      )}
      <Text
        style={[
          styles.buttonText,
          { color: themePalette.primary },
        ]}
      >
        {translateText(language, title)}
      </Text>
    </AnimatedTouchableOpacity>
  );
};

export const IconActionButton = ({
  accessibilityLabel,
  icon,
  onPress,
  badge = false,
  disabled = false,
  loading = false,
  variant = 'secondary',
  style,
}: {
  accessibilityLabel: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  onPress: TouchableOpacityProps['onPress'];
  badge?: boolean;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
}) => {
  const {palette: themePalette, language} = useMobileSettings();
  const action = useLoadingPress(onPress, loading, disabled);
  const reduceMotion = useReducedMotion();
  const scale = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => () => scale.stopAnimation(), [scale]);
  const animateScale = (toValue: number) => {
    if (reduceMotion || action.isDisabled) {
      scale.setValue(1);
      return;
    }
    scale.stopAnimation();
    Animated.spring(scale, {
      toValue,
      ...motion.spring.press,
      useNativeDriver: true,
    }).start();
  };
  const iconColor =
    variant === 'danger' ? themePalette.danger : themePalette.primaryDark;
  const buttonColors =
    variant === 'primary'
      ? {
          backgroundColor: themePalette.primarySoft,
          borderColor: themePalette.primarySoft,
        }
      : variant === 'danger'
      ? {
          backgroundColor: themePalette.dangerSoft,
          borderColor: themePalette.dangerSoft,
        }
      : {
          backgroundColor: themePalette.surface,
          borderColor: themePalette.border,
        };
  return (
    <AnimatedTouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={translateText(language, accessibilityLabel)}
      accessibilityState={{
        disabled: action.isDisabled,
        busy: action.isLoading,
      }}
      disabled={action.isDisabled}
      onPress={action.onPress}
      activeOpacity={1}
      onPressIn={() => animateScale(0.96)}
      onPressOut={() => animateScale(1)}
      hitSlop={6}
      style={[
        styles.iconActionButton,
        buttonColors,
        action.isDisabled && styles.iconActionButtonDisabled,
        {transform: [{scale}]},
        style,
      ]}
    >
      {action.isLoading ? (
        <MotionAwareActivityIndicator color={iconColor} />
      ) : (
        <Feather name={icon} size={19} color={iconColor} />
      )}
      {badge ? (
        <View
          pointerEvents="none"
          style={[
            styles.iconActionBadge,
            {
              backgroundColor: themePalette.success,
              borderColor: buttonColors.backgroundColor,
            },
          ]}
        />
      ) : null}
    </AnimatedTouchableOpacity>
  );
};

export type FilterSheetGroup = {
  key: string;
  title: string;
  value: string;
  defaultValue: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
};

export const FilterBottomSheet = ({
  visible,
  setVisible,
  title,
  subtitle,
  groups,
  onApply,
  onReset,
}: {
  visible: boolean;
  setVisible: (visible: boolean) => void;
  title: string;
  subtitle: string;
  groups: FilterSheetGroup[];
  onApply: () => void;
  onReset?: () => void;
}) => {
  const { language, palette: themePalette } = useMobileSettings();
  return (
  <BottomSheet visible={visible} setVisible={setVisible}>
    <View
      style={[
        styles.filterSheet,
        { backgroundColor: themePalette.surface },
      ]}
    >
      <View style={styles.sheetHandleContainer}>
        <View
          style={[
            styles.sheetHandle,
            {backgroundColor: themePalette.borderStrong},
          ]}
        />
      </View>
      <View style={styles.filterSheetHeader}>
        <View
          style={[
            styles.filterSheetIcon,
            { backgroundColor: themePalette.paleBlue },
          ]}
        >
          <Feather
            name="sliders"
            size={18}
            color={themePalette.primary}
          />
        </View>
        <View style={styles.filterSheetTitleGroup}>
          <Text
            style={[
              styles.filterSheetTitle,
              { color: themePalette.ink },
            ]}
          >
            {translateText(language, title)}
          </Text>
          <Text
            style={[
              styles.filterSheetSubtitle,
              { color: themePalette.muted },
            ]}
          >
            {translateText(language, subtitle)}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close filters"
          onPress={() => setVisible(false)}
          style={[
            styles.filterCloseButton,
            { backgroundColor: themePalette.canvas },
          ]}
        >
          <Feather name="x" size={18} color={themePalette.ink} />
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.filterGroupsScroll}
        contentContainerStyle={styles.filterGroupsContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
      >
        {groups.map(group => (
          <View key={group.key} style={styles.filterGroup}>
            <Text
              style={[
                styles.filterSectionLabel,
                { color: themePalette.muted },
              ]}
            >
              {translateText(language, group.title.toUpperCase())}
            </Text>
            <View style={styles.filterOptions}>
              {group.options.map(option => {
                const selected = group.value === option.value;
                return (
                  <TouchableOpacity
                    key={option.value || 'all'}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => group.onChange(option.value)}
                    style={[
                      styles.filterOption,
                      {
                        borderColor: themePalette.border,
                        backgroundColor: themePalette.surface,
                      },
                      selected && [
                        styles.filterOptionSelected,
                        {
                          borderColor: themePalette.primary,
                          backgroundColor: themePalette.paleBlue,
                        },
                      ],
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterOptionText,
                        { color: themePalette.ink },
                        selected && [
                          styles.filterOptionTextSelected,
                          { color: themePalette.primaryDark },
                        ],
                      ]}
                    >
                      {translateText(language, option.label)}
                    </Text>
                    <Feather
                      name={selected ? 'check-circle' : 'circle'}
                      size={19}
                      color={
                        selected ? themePalette.primary : themePalette.muted
                      }
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.filterActions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Reset filters"
          onPress={() => {
            groups.forEach(group => group.onChange(group.defaultValue));
            onReset?.();
            setVisible(false);
          }}
          style={[
            styles.filterActionButton,
            styles.filterResetButton,
            {
              backgroundColor: themePalette.surface,
              borderColor: themePalette.border,
            },
          ]}
        >
          <Feather name="rotate-ccw" size={16} color={themePalette.muted} />
          <Text
            style={[
              styles.filterActionText,
              {color: themePalette.ink},
            ]}
          >
            {translateText(language, 'Reset')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Apply filters"
          onPress={() => {
            onApply();
            setVisible(false);
          }}
          style={[
            styles.filterActionButton,
            styles.filterApplyButton,
            {
              backgroundColor: themePalette.primary,
              borderColor: themePalette.primary,
            },
          ]}
        >
          <Feather name="check" size={17} color={themePalette.white} />
          <Text style={[styles.filterActionText, {color: themePalette.white}]}>
            {translateText(language, 'Apply filters')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  </BottomSheet>
  );
};

export const InfoMessage = ({
  text,
  variant = 'info',
}: {
  text: string;
  variant?: 'info' | 'error' | 'success';
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const entrance = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (variant === 'error') {
      showGlobalError(translateText(language, text));
    }
  }, [language, text, variant]);
  React.useEffect(() => {
    if (reduceMotion) {
      entrance.setValue(1);
      return;
    }
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: motion.duration.component,
      easing: motion.easing.enter,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, reduceMotion]);
  if (variant === 'error') return null;
  const messageBackground =
    variant === 'success'
      ? themePalette.successSoft
      : themePalette.primarySoft;
  const textColor =
    variant === 'success'
      ? themePalette.success
      : themePalette.primaryDark;
  const iconName =
    variant === 'success' ? 'check-circle' : 'droplet';
  return (
  <Animated.View
    accessibilityRole="text"
    style={[
      styles.message,
      {backgroundColor: messageBackground},
      variant === 'success' && styles.messageSuccess,
      {
        opacity: entrance,
        transform: [
          {
            translateY: entrance.interpolate({
              inputRange: [0, 1],
              outputRange: [6, 0],
            }),
          },
        ],
      },
    ]}
  >
    <Feather
      accessible={false}
      name={iconName}
      size={16}
      color={textColor}
    />
    <Text
      style={[
        styles.messageText,
        {color: textColor},
        variant === 'success' && styles.messageSuccessText,
      ]}
    >
      {translateText(language, text)}
    </Text>
  </Animated.View>
  );
};

export const LoadingMessage = ({ text = 'Loading...' }: { text?: string }) => {
  const { palette: themePalette, language } = useMobileSettings();
  return (
    <View style={styles.loading}>
      <MotionAwareActivityIndicator color={themePalette.primary} />
      <Text style={[styles.muted, { color: themePalette.muted }]}>
        {translateText(language, text)}
      </Text>
    </View>
  );
};

export const AppShimmer = ({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) => {
  const theme = useMobilePalette();
  const reduceMotion = useReducedMotion();
  React.useEffect(() => {
    if (reduceMotion) return;
    return subscribeToShimmer();
  }, [reduceMotion]);

  return (
    <View
      style={[styles.shimmer, { backgroundColor: theme.skeleton }, style]}
      accessible={false}
    >
      {!reduceMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.shimmerHighlight,
            {
              backgroundColor: theme.skeletonHighlight,
              transform: [
                {
                  translateX: sharedShimmerProgress.interpolate({
                    inputRange: [-1, 1],
                    outputRange: [-180, 240],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
    </View>
  );
};

export const SkeletonCard = ({index = 0}: {index?: number}) => {
  const theme = useMobilePalette();
  const reduceMotion = useReducedMotion();
  const entrance = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduceMotion) {
      entrance.setValue(1);
      return;
    }
    const animation = Animated.timing(entrance, {
      toValue: 1,
      delay: Math.min(index, 4) * 32,
      duration: motion.duration.component,
      easing: motion.easing.enter,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, index, reduceMotion]);
  return (
    <Animated.View
      style={[
        styles.skeletonCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
        {
          opacity: entrance,
          transform: [
            {
              translateY: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
          ],
        },
      ]}
    >
      <AppShimmer style={styles.skeletonCardShimmer} />
      <View style={styles.skeletonHeadingRow}>
        <View style={[styles.skeletonAvatar, { backgroundColor: theme.skeleton }]} />
        <View style={styles.skeletonCopy}>
          <View style={[styles.skeletonHeading, { backgroundColor: theme.skeleton }]} />
          <View style={[styles.skeletonShortLine, { backgroundColor: theme.skeleton }]} />
        </View>
      </View>
      <View style={[styles.skeletonLine, { backgroundColor: theme.skeleton }]} />
      <View style={[styles.skeletonShortLine, { backgroundColor: theme.skeleton }]} />
    </Animated.View>
  );
};

export const SkeletonList = ({ rows = 3 }: { rows?: number }) => (
  <View
    accessibilityRole="progressbar"
    accessibilityLabel="Loading content"
    style={styles.skeletonList}
  >
    {Array.from({length: rows}, (_, index) => (
      <SkeletonCard key={index} index={index} />
    ))}
  </View>
);


export const SkeletonProfile = () => (
  <View style={styles.skeletonList}>
    <SkeletonCard index={0} />
    <SkeletonCard index={1} />
  </View>
);

export const SkeletonDashboard = () => (
  <View style={styles.skeletonList}>
    <View style={styles.skeletonStats}>
      {Array.from({ length: 4 }, (_, index) => (
        <AppShimmer key={index} style={styles.skeletonStat} />
      ))}
    </View>
    <SkeletonCard index={1} />
    <SkeletonCard index={2} />
  </View>
);

export const LoadingSkeleton = SkeletonList;

const useListItemEntrance = (entranceIndex?: number) => {
  const reduceMotion = useReducedMotion();
  const shouldAnimate =
    entranceIndex !== undefined && entranceIndex >= 0 && entranceIndex < 6;
  const entranceRef = React.useRef<Animated.Value | null>(null);
  if (!entranceRef.current) {
    entranceRef.current = new Animated.Value(
      shouldAnimate && !reduceMotion ? 0 : 1,
    );
  }
  const entrance = entranceRef.current;
  const hasEntered = React.useRef(!shouldAnimate || reduceMotion);

  React.useEffect(() => {
    if (reduceMotion || !shouldAnimate) {
      entrance.setValue(1);
      hasEntered.current = true;
      return;
    }
    if (hasEntered.current) return;

    const animation = Animated.timing(entrance, {
      toValue: 1,
      delay: Math.max(0, entranceIndex ?? 0) * 32,
      duration: motion.duration.component,
      easing: motion.easing.enter,
      useNativeDriver: true,
    });
    animation.start(({finished}) => {
      if (finished) hasEntered.current = true;
    });
    return () => animation.stop();
  }, [entrance, entranceIndex, reduceMotion, shouldAnimate]);

  return {entrance, reduceMotion};
};

export const ListItemEntrance = ({
  index,
  children,
  style,
}: PropsWithChildren<{
  index: number;
  style?: StyleProp<ViewStyle>;
}>) => {
  const {entrance} = useListItemEntrance(index);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: entrance,
          transform: [
            {
              translateY: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

export const Card = ({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) => {
  const theme = useMobilePalette();
  return (
    <View
      style={[
        styles.card,
        style,
        styles.cardSurface,
        theme.isDark && styles.cardSurfaceDark,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
      ]}
    >
      {children}
    </View>
  );
};

export const ListItemTouchableOpacity = ({
  accessibilityLabel,
  onPress,
  children,
  style,
  entranceIndex,
}: PropsWithChildren<{
  accessibilityLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  entranceIndex?: number;
}>) => {
  const {entrance, reduceMotion} = useListItemEntrance(entranceIndex);
  const scale = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => () => scale.stopAnimation(), [scale]);
  const animateScale = (toValue: number) => {
    if (reduceMotion) return;
    scale.stopAnimation();
    Animated.spring(scale, {
      toValue,
      ...motion.spring.press,
      useNativeDriver: true,
    }).start();
  };
  return (
    <Animated.View
      style={[
        {
          opacity: entrance,
          transform: [
            {
              translateY: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
            {scale},
          ],
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        activeOpacity={0.9}
        onPressIn={() => animateScale(0.99)}
        onPressOut={() => animateScale(1)}
        style={[styles.listItemTouchableOpacity, style]}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

export const DetailsSheet = ({
  visible,
  setVisible,
  title,
  children,
}: PropsWithChildren<{
  visible: boolean;
  setVisible: (visible: boolean) => void;
  title: string;
}>) => {
  const { palette: themePalette, language } = useMobileSettings();
  if (!visible) return null;
  return (
    <BottomSheet visible setVisible={setVisible}>
      <View
        style={[
          styles.detailsSheet,
          {backgroundColor: themePalette.surface},
        ]}
      >
        <View style={styles.sheetHandleContainer}>
          <View
            style={[
              styles.sheetHandle,
              {backgroundColor: themePalette.borderStrong},
            ]}
          />
        </View>
        <View style={styles.detailsSheetHeader}>
          <View
            style={[
              styles.detailsSheetHeaderIcon,
              {backgroundColor: themePalette.paleBlue},
            ]}
          >
            <Feather
              name="file-text"
              size={17}
              color={themePalette.primary}
            />
          </View>
          <Text
            style={[
              styles.detailsSheetTitle,
              {color: themePalette.ink},
            ]}
            numberOfLines={2}
          >
            {translateText(language, title)}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close details"
            onPress={() => setVisible(false)}
            style={[
              styles.detailsSheetClose,
              { backgroundColor: themePalette.canvas },
            ]}
          >
            <Feather name="x" size={19} color={themePalette.ink} />
          </TouchableOpacity>
        </View>
        <ScrollView
          style={styles.detailsSheetScroll}
          contentContainerStyle={styles.detailsSheetContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>
    </BottomSheet>
  );
};

export const colors = palette;

const styles = StyleSheet.create({
  keyboardAvoiding: {flex: 1},
  safe: { flex: 1, backgroundColor: '#F2F6F3' },
  pageMotion: { flex: 1 },
  pageScroll: {flex: 1},
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    marginHorizontal: spacing.lg,
    marginTop: spacing.xxs,
    marginBottom: spacing.xxs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E4ECE8',
    borderRadius: radius.lg,
  },
  menuButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#D8E7E1',
    backgroundColor: '#EDF6F1',
  },
  brandBlock: { flex: 1, marginLeft: spacing.md, gap: spacing.xxs },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roleDot: {
    width: 6,
    height: 6,
    borderRadius: 2,
    backgroundColor: palette.primary,
  },
  brand: {
    fontSize: typography.bodyEmphasis,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: palette.ink,
  },
  roleLabel: {
    fontSize: typography.caption,
    fontWeight: '800',
    letterSpacing: 1,
    color: palette.primary,
  },
  page: {
    flexGrow: 1,
    padding: spacing.lg,
    paddingBottom: 120,
    gap: spacing.md,
  },
  pageCompact: {
    paddingHorizontal: spacing.md,
  },
  pageHeader: { width: '100%', gap: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#D7E6DF',
    backgroundColor: '#EDF6F1',
  },
  avatarText: {
    fontSize: typography.body,
    fontWeight: '800',
    color: palette.primaryDark,
  },
  titleBlock: { gap: spacing.xs, marginBottom: spacing.xs },
  title: {
    fontSize: typography.display,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: palette.ink,
  },
  subtitle: {
    fontSize: typography.body,
    lineHeight: 20,
    color: palette.muted,
  },
  drawerOverlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(17, 35, 48, 0.42)',
  },
  drawerScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  drawer: {
    width: '84%',
    maxWidth: 350,
    height: '100%',
    paddingTop: 52,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: palette.white,
    borderTopRightRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  drawerAvatar: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: palette.paleBlue,
  },
  drawerAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.primaryDark,
  },
  drawerIdentity: {flex: 1, minWidth: 0, gap: 4},
  drawerRole: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  drawerName: {fontSize: 16, fontWeight: '800', color: palette.ink},
  drawerEmail: { fontSize: 12, color: palette.muted },
  closeButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: palette.canvas,
  },
  drawerSection: {
    marginBottom: 12,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: palette.muted,
  },
  drawerItems: {flex: 1, minHeight: 0},
  drawerItemsContent: {gap: spacing.sm, paddingBottom: spacing.md},
  drawerItem: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  drawerItemIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  drawerSubItemIcon: {width: 34, height: 34},
  drawerSubItem: {marginLeft: 12, paddingLeft: 8},
  drawerSubmenuAnimated: {gap: 6, overflow: 'hidden'},
  drawerItemActive: { backgroundColor: palette.paleBlue },
  drawerItemText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: palette.ink,
  },
  drawerItemTextActive: { color: palette.primaryDark, fontWeight: '800' },
  signOut: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: 'auto',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: palette.dangerSoft,
  },
  signOutText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    color: palette.ink,
    backgroundColor: '#FAFCFB',
    fontSize: 14,
  },
  inputContainer: {position: 'relative'},
  fieldGroup: {gap: 6},
  fieldLabel: {marginBottom: 6, fontSize: 12, lineHeight: 18, fontWeight: '700'},
  fieldError: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  inputFocusRing: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    height: 52,
    borderWidth: 2,
    borderRadius: 8,
  },
  multilineFocusRing: { height: 88 },
  multiline: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonSecondary: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  buttonDanger: { backgroundColor: palette.danger },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: palette.surface, fontSize: 16, fontWeight: '800' },
  actionLoadingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: palette.paleBlue,
  },
  messageSuccess: { backgroundColor: '#E8F5EE' },
  messageText: {
    flex: 1,
    color: palette.primaryDark,
    fontSize: 14,
    lineHeight: 20,
  },
  messageSuccessText: { color: palette.success },
  loading: {
    minHeight: 52,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  skeletonList: { gap: 10 },
  skeletonCard: {
    position: 'relative',
    overflow: 'hidden',
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#E1E9EE',
    backgroundColor: palette.white,
  },
  skeletonHeading: {
    width: '48%',
    height: 16,
    borderRadius: radius.sm,
    backgroundColor: '#E8EEF2',
  },
  skeletonHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 2,
  },
  skeletonAvatar: {
    width: 38,
    height: 38,
    borderRadius: 8,
  },
  skeletonCopy: { flex: 1, gap: 8 },
  skeletonCardShimmer: {
    ...StyleSheet.absoluteFill,
    opacity: 0.32,
  },
  shimmer: {
    overflow: 'hidden',
    borderRadius: radius.sm,
  },
  shimmerHighlight: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    left: -90,
    width: 70,
    opacity: 0.72,
    borderRadius: 8,
  },
  skeletonStats: { flexDirection: 'row', gap: 8 },
  skeletonStat: { flex: 1, height: 82, borderRadius: 8 },
  skeletonLine: {
    width: '88%',
    height: 12,
    borderRadius: 8,
    backgroundColor: '#EEF2F5',
  },
  skeletonShortLine: { width: '62%' },
  muted: { color: palette.muted, fontSize: 14 },
  card: {
    backgroundColor: palette.surface,
    padding: spacing.md,
    gap: spacing.md,
  },
  cardSurface: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: palette.secondary,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 4},
    elevation: 1,
  },
  cardSurfaceDark: {shadowColor: '#000000'},
  listItemTouchableOpacity: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  stateContainer: {
    flex: 1,
    minHeight: 320,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  stateIcon: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  stateTitle: {
    marginTop: 18,
    textAlign: 'center',
    fontSize: typography.title,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  stateMessage: {
    marginTop: 8,
    maxWidth: 330,
    textAlign: 'center',
    fontSize: typography.body,
    lineHeight: 22,
  },
  stateAction: {
    minHeight: 48,
    marginTop: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: radius.md,
  },
  stateActionText: { fontSize: 14, fontWeight: '800' },
  detailsSheet: {
    maxHeight: '100%',
    minHeight: 180,
    gap: 14,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 28,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: palette.white,
  },
  sheetHandleContainer: {
    alignItems: 'center',
    paddingTop: 2,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  errorSheet: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    gap: 10,
  },
  errorSheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#991B1B',
  },
  errorSheetRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    padding: 10,
  },
  errorSheetText: {
    flex: 1,
    color: '#7F1D1D',
    lineHeight: 20,
  },
  alertSheet: {
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  alertSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  alertSheetIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  alertSheetTitle: {
    flex: 1,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
  },
  alertSheetMessage: {
    fontSize: 14,
    lineHeight: 20,
  },
  alertSheetActions: {gap: 10},
  segmentedTabs: {
    width: '100%',
    flexDirection: 'row',
    maxHeight: 48,
    gap: 6,
    padding: 4,
    borderRadius: 8,
    backgroundColor: '#EDF2F5',
  },
  segmentedTabsContent: {
    flexDirection: 'row',
  },
  segmentedTab: {
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
  },
  segmentedTabWrapper: {flex: 1},
  segmentedTabActive: {
    shadowColor: '#183F49',
    shadowOpacity: 0.14,
    shadowRadius: 5,
    shadowOffset: {width: 0, height: 2},
    elevation: 2,
  },
  segmentedTabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  detailsSheetDark: { backgroundColor: '#FFFFFF' },
  detailsSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailsSheetHeaderIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  detailsSheetTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: palette.ink,
  },
  detailsSheetTitleDark: { color: '#182331' },
  detailsSheetClose: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: palette.canvas,
  },
  detailsSheetCloseDark: { backgroundColor: '#F4F7FA' },
  detailsSheetScroll: { flexShrink: 1 },
  detailsSheetContent: { gap: 14, paddingBottom: 20, paddingTop: 2 },
  filterSheet: {
    maxHeight: '100%',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: palette.white,
  },
  filterGroupsScroll: {
    flexShrink: 1,
    maxHeight: ' 94%',
  },
  filterGroupsContent: {gap: 14, paddingBottom: 2},
  filterSheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterSheetIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: palette.paleBlue,
  },
  filterSheetTitleGroup: { flex: 1, gap: 4 },
  filterSheetTitle: { fontSize: 18, fontWeight: '800', color: palette.ink },
  filterSheetSubtitle: { fontSize: 12, lineHeight: 16, color: palette.muted },
  filterCloseButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: palette.canvas,
  },
  filterGroup: { gap: 8 },
  filterSectionLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
    color: palette.muted,
  },
  filterOptions: { gap: 8 },
  filterOption: {
    minHeight:  40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
    backgroundColor: palette.white,
  },
  filterOptionSelected: {
    borderColor: palette.primary,
    backgroundColor: palette.paleBlue,
  },
  filterOptionText: { fontSize: 14, fontWeight: '600', color: palette.ink },
  filterOptionTextSelected: { color: palette.primaryDark, fontWeight: '800' },
  filterActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  filterActionButton: {
    minHeight:  40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 8,
  },
  filterActionText: {fontSize: 14, fontWeight: '800'},
  filterResetButton: {flex: 1},
  filterApplyButton: {flex: 1.35, borderColor: palette.primary},
  searchFilterBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchFieldContainer: {flex: 1, minWidth: 0, position: 'relative'},
  searchField: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
    backgroundColor: palette.white,
  },
  searchFocusRing: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 2,
    borderRadius: 8,
  },
  searchFieldInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    padding: 0,
    color: palette.ink,
    fontSize: 14,
  },
  searchClearButton: {
    width: 26,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchFilterButton: {
    minWidth: 48,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: palette.primary,
  },
  searchFilterButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.white,
  },
  searchFilterDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
    backgroundColor: palette.white,
  },
  iconActionButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
  },
  iconActionBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 10,
    height: 10,
    borderWidth: 2,
    borderRadius: 5,
  },
  iconActionButtonDisabled: {opacity: 0.48},
  inputContainerV2: {
  position: 'relative',
},

inputWrapper: {
  position: 'relative',
},
});
