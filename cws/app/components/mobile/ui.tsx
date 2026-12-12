import React, { PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  ListRenderItem,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import { BottomSheet } from '../bottomSheet/BottomSheet';
import {
  NavigationProp,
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
  isCompanyRouteEnabled,
  routeCompanyFeatures,
} from '../../utils/company-features';
import { mobileTheme } from '../../theme/mobile-theme';
import { useMobileSettings } from '../../settings/mobile-settings';
import { translateText } from '../../settings/translations';

const palette = mobileTheme.colors;

type PageProps<T> = PropsWithChildren<{
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement;
  headerAction?: React.ReactNode;
  listData?: T[];
  renderListItem?: ListRenderItem<T>;
  listKeyExtractor?: (item: T, index: number) => string;
  listFooter?: React.ReactElement | null;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  onEndReached?: () => void;
  onEndReachedThreshold?: number;
}>;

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
      <Pressable
        accessibilityRole="button"
        onPress={() => NetInfo.refresh()}
        style={({ pressed }) => [
          styles.stateAction,
          { backgroundColor: themePalette.primary },
          pressed && styles.stateActionPressed,
        ]}
      >
        <Text
          style={[styles.stateActionText, { color: themePalette.white }]}
        >
          {t('retry')}
        </Text>
      </Pressable>
    </View>
  );
};

const customerDrawerItems: DrawerItem[] = [
  { label: 'Home', route: 'CustomerMain', icon: 'home' },
  { label: 'My bookings', route: 'CustomerBookings', icon: 'calendar' },
  { label: 'Cleaning status', route: 'CustomerStatus', icon: 'activity' },
  { label: 'Memberships', route: 'CustomerMemberships', icon: 'award' },
  { label: 'Society', route: 'CustomerSociety', icon: 'home' },
  { label: 'Flat', route: 'CustomerFlat', icon: 'grid' },
  { label: 'Car', route: 'CustomerCar', icon: 'truck' },
  {
    label: 'Payment history',
    route: 'CustomerTransactions',
    icon: 'credit-card',
  },
  { label: 'My wallet', route: 'CustomerWallet', icon: 'dollar-sign' },
  {label: 'Company', route: 'CustomerCompany', icon: 'briefcase'},
  {
    label: 'Complaints & Support',
    route: 'CustomerSupport',
    icon: 'life-buoy',
  },
];

const workerDrawerItems: DrawerItem[] = [
  { label: 'Home', route: 'WorkerMain', icon: 'home' },
  {
    label: 'Attendance report',
    route: 'WorkerAttendanceReport',
    icon: 'clipboard',
  },
  {
    label: 'Cash transactions',
    route: 'WorkerCashTransactions',
    icon: 'dollar-sign',
  },
  { label: 'My profile', route: 'WorkerProfile', icon: 'user' },
  {label: 'Company', route: 'WorkerCompany', icon: 'briefcase'},
  { label: 'Leave & payslips', route: 'WorkerLeavePayroll', icon: 'briefcase' },
];

type DrawerItem = {
  label: string;
  route: ScreenName;
  icon: string;
};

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
  CustomerBooking: 'Book a wash',
  CustomerProfile: 'Profile',
  CustomerCompany: 'Company',
  CustomerBookings: 'My bookings',
  CustomerTransactions: 'Payment history',
  CustomerWallet: 'My wallet',
  CustomerSupport: 'Complaints & Support',
  CustomerStatus: 'Cleaning status',
  CustomerMemberships: 'Memberships',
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
  WorkerLeavePayroll: 'Leave & payslips',
};

export const MobileDrawerProvider = ({ children }: PropsWithChildren) => {
  const [drawerVisible, setDrawerVisible] = React.useState(false);
  const [activeRoute, setActiveRoute] = React.useState('');
  const navigation = useNavigation<NavigationProp<NavigatorParamList>>();
  const user = useAppSelector(state => state.auth.user);
  const { palette: themePalette, language } = useMobileSettings();
  const {data: featureResponse} = useGetMyCompanyFeaturesQuery(undefined, {
    skip: !user,
  });
  const features = featureResponse?.data.features;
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
  const allDrawerItems =
    user?.role === 'CUSTOMER'
      ? customerDrawerItems
      : isWorker
      ? workerDrawerItems
      : [];
  const drawerItems = allDrawerItems.filter(item => {
    const requiredFeatures = routeCompanyFeatures(item.route);
    return (
      requiredFeatures.length === 0 ||
      Boolean(features && isCompanyRouteEnabled(features, item.route))
    );
  });
  const initials = user?.name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');
  const resetCustomerStack = (
    screenName:
      | 'CustomerBookings'
      | 'CustomerStatus'
      | 'CustomerMemberships'
      | 'CustomerSociety'
      | 'CustomerFlat'
      | 'CustomerCar'
      | 'CustomerTransactions'
      | 'CustomerWallet'
      | 'CustomerSupport'
      | 'CustomerCompany',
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
      | 'WorkerCompany',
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
      case 'CustomerMemberships':
        resetCustomerStack('CustomerMemberships');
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
      case 'WorkerCompany':
        resetWorkerStack('WorkerCompany');
        break;
    }
  };
  const navigateFromDrawer = (screenName: ScreenName) => {
    setDrawerVisible(false);
    if (isCurrentDrawerDestination(screenName, activeRoute)) return;
    requestAnimationFrame(() => navigateTo(screenName));
  };
  const isActiveDrawerItem = (screenName: ScreenName) =>
    isCurrentDrawerDestination(screenName, activeRoute);

  return (
    <DrawerContext.Provider
      value={routeName => {
        setActiveRoute(routeName);
        setDrawerVisible(true);
      }}
    >
      {children}
      <Modal
        visible={drawerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerVisible(false)}
      >
        <View style={styles.drawerOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close navigation menu"
            onPress={() => setDrawerVisible(false)}
            style={styles.drawerScrim}
          />
          <View
            style={[
              styles.drawer,
              { backgroundColor: themePalette.surface },
            ]}
          >
            <View style={styles.drawerHeader}>
              <View
                style={[
                  styles.drawerAvatar,
                  { backgroundColor: themePalette.paleBlue },
                ]}
              >
                <Text
                  style={[
                    styles.drawerAvatarText,
                    { color: themePalette.primaryDark },
                  ]}
                >
                  {initials || 'CW'}
                </Text>
              </View>
              <View style={styles.drawerIdentity}>
                <Text
                  style={[
                    styles.drawerName,
                    { color: themePalette.ink },
                  ]}
                  numberOfLines={1}
                >
                  {translateText(language, user?.name || 'CarWash user')}
                </Text>
                <Text
                  style={[
                    styles.drawerEmail,
                    { color: themePalette.muted },
                  ]}
                  numberOfLines={1}
                >
                  {user?.email || ''}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close navigation menu"
                onPress={() => setDrawerVisible(false)}
                style={[
                  styles.closeButton,
                  { backgroundColor: themePalette.canvas },
                ]}
              >
                <Feather name="x" size={20} color={themePalette.ink} />
              </Pressable>
            </View>
            <Text
              style={[
                styles.drawerSection,
                { color: themePalette.muted },
              ]}
            >
              {translateText(language, 'YOUR ACCOUNT')}
            </Text>
            <View style={styles.drawerItems}>
              {drawerItems.map(item => (
                <Pressable
                  accessibilityRole="button"
                  key={item.route}
                  onPress={() => navigateFromDrawer(item.route)}
                  style={({ pressed }) => [
                    styles.drawerItem,
                    isActiveDrawerItem(item.route) && [
                      styles.drawerItemActive,
                      { backgroundColor: themePalette.paleBlue },
                    ],
                    pressed && [
                      styles.drawerItemPressed,
                      { backgroundColor: themePalette.canvas },
                    ],
                  ]}
                >
                  <Feather
                    name={item.icon}
                    size={18}
                    color={themePalette.primary}
                  />
                  <Text
                    style={[
                      styles.drawerItemText,
                      { color: themePalette.ink },
                      isActiveDrawerItem(item.route) && [
                        styles.drawerItemTextActive,
                        { color: themePalette.primaryDark },
                      ],
                    ]}
                  >
                    {translateText(language, item.label)}
                  </Text>
                  <Feather
                    name="chevron-right"
                    size={17}
                    color={themePalette.muted}
                  />
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setDrawerVisible(false);
                logout();
              }}
              style={[
                styles.signOut,
                { backgroundColor: themePalette.dangerSoft },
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
            </Pressable>
          </View>
        </View>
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
  const user = useAppSelector(state => state.auth.user);
  const { palette: themePalette, language } = useMobileSettings();
  const { isConnected } = useNetInfo();
  const isWorker = user?.role === 'WORKER';
  const initials = user?.name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');

  const hasList = Boolean(listData && renderListItem);
  const pageContent =
    isConnected === false ? (
      <NoInternetState />
    ) : hasList ? (
      <FlatList
        data={listData}
        renderItem={renderListItem}
        keyExtractor={listKeyExtractor}
        ListHeaderComponent={<View style={styles.pageHeader}>{children}</View>}
        ListFooterComponent={listFooter ?? undefined}
        ListEmptyComponent={
          isLoading ? (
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
        contentContainerStyle={[styles.page, contentStyle]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        bounces
        overScrollMode="never"
        style={{ backgroundColor: themePalette.canvas }}
        onEndReached={onEndReached}
        onEndReachedThreshold={onEndReachedThreshold ?? 0.45}
        showsVerticalScrollIndicator={false}
      />
    ) : (
      <ScrollView
        refreshControl={refreshControl}
        contentContainerStyle={[styles.page, contentStyle]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: themePalette.canvas }}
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
        style={[styles.safe, { backgroundColor: themePalette.canvas }]}
      >
      {user ? (
        <View
          style={[
            styles.appHeader,
            {
              backgroundColor: themePalette.surface,
              borderBottomColor: themePalette.border,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open navigation menu"
            onPress={() => openDrawer(route.name)}
            style={({ pressed }) => [
              styles.menuButton,
              {
                borderColor: themePalette.border,
                backgroundColor: themePalette.paleBlue,
              },
              pressed && styles.headerButtonPressed,
            ]}
          >
            <Feather
              name="menu"
              size={21}
              color={themePalette.primaryDark}
            />
          </Pressable>
          <View style={styles.brandBlock}>
            <View style={styles.roleRow}>
              <View
                style={[
                  styles.roleDot,
                  { backgroundColor: themePalette.primary },
                ]}
              />
              <Text
                style={[
                  styles.roleLabel,
                  { color: themePalette.primary },
                ]}
              >
                {translateText(
                  language,
                  isWorker ? 'WORKER' : 'CUSTOMER',
                )}{' '}
                PORTAL
              </Text>
            </View>
            <Text
              style={[styles.brand, { color: themePalette.ink }]}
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
                  { color: themePalette.primaryDark },
                ]}
              >
                {initials || 'CW'}
              </Text>
            </View>
          )}
        </View>
      ) : null}
      {pageContent}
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
};

export const TextField = (props: MobileTextFieldProps) => {
  const { palette: themePalette, language } = useMobileSettings();
  const { style, invalid, error, ...inputProps } = props;
  return (
    <View style={styles.fieldGroup}>
      <TextInput
        placeholderTextColor={themePalette.muted}
        {...inputProps}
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
      {error ? (
        <Text style={[styles.fieldError, { color: themePalette.danger }]}>
          {translateText(language, error)}
        </Text>
      ) : null}
    </View>
  );
};

export const SearchFilterBar = ({
  value,
  onChangeText,
  placeholder,
  onFilterPress,
  filterAccessibilityLabel,
  hasActiveFilters,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onFilterPress: () => void;
  filterAccessibilityLabel: string;
  hasActiveFilters: boolean;
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  return (
  <View style={styles.searchFilterBar}>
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
        returnKeyType="search"
        style={[
          styles.searchFieldInput,
          { color: themePalette.ink },
        ]}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          hitSlop={8}
          style={styles.searchClearButton}
        >
          <Feather name="x" size={15} color={themePalette.muted} />
        </Pressable>
      ) : null}
    </View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={filterAccessibilityLabel}
      onPress={onFilterPress}
      style={[
        styles.searchFilterButton,
        { backgroundColor: themePalette.primary },
      ]}
    >
      <Feather name="sliders" size={17} color={themePalette.white} />
      <Text style={styles.searchFilterButtonText}>
        {translateText(language, 'Filter')}
      </Text>
      {hasActiveFilters ? <View style={styles.searchFilterDot} /> : null}
    </Pressable>
  </View>
  );
};

export const ActionButton = ({
  title,
  onPress,
  disabled,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: PressableProps['onPress'];
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
}) => {
  const { palette: themePalette, language } = useMobileSettings();
  return (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={disabled}
    style={({ pressed }) => [
      styles.button,
      { backgroundColor: themePalette.primary },
      variant === 'secondary' && [
        styles.buttonSecondary,
        {
          borderColor: themePalette.border,
          backgroundColor: themePalette.surface,
        },
      ],
      variant === 'danger' && [
        styles.buttonDanger,
        { backgroundColor: themePalette.danger },
      ],
      disabled && styles.buttonDisabled,
      pressed && !disabled && styles.buttonPressed,
      style,
    ]}
  >
    <Text
      style={[
        styles.buttonText,
        variant === 'secondary' && [
          styles.buttonSecondaryText,
          { color: themePalette.ink },
        ],
        { color: themePalette.white },
      ]}
    >
      {translateText(language, title)}
    </Text>
  </Pressable>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close filters"
          onPress={() => setVisible(false)}
          style={[
            styles.filterCloseButton,
            { backgroundColor: themePalette.canvas },
          ]}
        >
          <Feather name="x" size={18} color={themePalette.ink} />
        </Pressable>
      </View>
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
                <Pressable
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
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <View style={styles.filterActions}>
        <ActionButton
          title="Reset"
          variant="secondary"
          onPress={() => {
            groups.forEach(group => group.onChange(group.defaultValue));
            onReset?.();
            setVisible(false);
          }}
          style={styles.filterResetButton}
        />
        <ActionButton
          title="Apply filter"
          onPress={() => {
            onApply();
            setVisible(false);
          }}
          style={styles.filterApplyButton}
        />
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
  const background =
    variant === 'error'
      ? themePalette.dangerSoft
      : variant === 'success'
      ? themePalette.successSoft
      : themePalette.primarySoft;
  const textColor =
    variant === 'error'
      ? themePalette.danger
      : variant === 'success'
      ? themePalette.success
      : themePalette.primaryDark;
  return (
  <View
    accessibilityRole={variant === 'error' ? 'alert' : 'text'}
    style={[
      styles.message,
      variant === 'error' && styles.messageError,
      variant === 'success' && styles.messageSuccess,
      { backgroundColor: background },
    ]}
  >
    <Text
      style={[
        styles.messageText,
        variant === 'error' && styles.messageErrorText,
        variant === 'success' && styles.messageSuccessText,
        { color: textColor },
      ]}
    >
      {translateText(language, text)}
    </Text>
  </View>
  );
};

export const LoadingMessage = ({ text = 'Loading...' }: { text?: string }) => {
  const { palette: themePalette, language } = useMobileSettings();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={themePalette.primary} />
      <Text style={[styles.muted, { color: themePalette.muted }]}>
        {translateText(language, text)}
      </Text>
    </View>
  );
};

export const LoadingSkeleton = ({ rows = 3 }: { rows?: number }) => {
  const { palette: themePalette } = useMobileSettings();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading content"
      style={styles.skeletonList}
    >
      {Array.from({ length: rows }, (_, index) => (
        <View
          key={index}
          style={[
            styles.skeletonCard,
            {
              backgroundColor: themePalette.surface,
              borderColor: themePalette.border,
            },
          ]}
        >
          <View
            style={[
              styles.skeletonHeading,
              { backgroundColor: themePalette.border },
            ]}
          />
          <View
            style={[
              styles.skeletonLine,
              { backgroundColor: themePalette.surfaceMuted },
            ]}
          />
          <View
            style={[
              styles.skeletonLine,
              styles.skeletonShortLine,
              { backgroundColor: themePalette.surfaceMuted },
            ]}
          />
        </View>
      ))}
    </View>
  );
};

export const Card = ({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) => {
  const { palette: themePalette } = useMobileSettings();
  return (
    <View
      style={[
        styles.card,
        style,
        styles.cardSurface,
        {
          backgroundColor: themePalette.surface,
          borderColor: themePalette.border,
        },
      ]}
    >
      {children}
    </View>
  );
};

export const ListItemPressable = ({
  accessibilityLabel,
  onPress,
  children,
  style,
}: PropsWithChildren<{
  accessibilityLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}>) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    onPress={onPress}
    style={({ pressed }) => [
      styles.listItemPressable,
      pressed && styles.listItemPressed,
      style,
    ]}
  >
    {children}
  </Pressable>
);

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
          { backgroundColor: themePalette.surface },
        ]}
      >
        <View style={styles.detailsSheetHeader}>
          <Text
            style={[
              styles.detailsSheetTitle,
              { color: themePalette.ink },
            ]}
            numberOfLines={2}
          >
            {translateText(language, title)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close details"
            onPress={() => setVisible(false)}
            style={[
              styles.detailsSheetClose,
              { backgroundColor: themePalette.canvas },
            ]}
          >
            <Feather name="x" size={19} color={themePalette.ink} />
          </Pressable>
        </View>
        <ScrollView
          style={styles.detailsSheetScroll}
          contentContainerStyle={styles.detailsSheetContent}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          automaticallyAdjustKeyboardInsets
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
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E4ECE8',
    borderRadius: 12,
  },
  menuButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D8E7E1',
    backgroundColor: '#EDF6F1',
  },
  headerButtonPressed: { opacity: 0.75 },
  brandBlock: { flex: 1, marginLeft: 12, gap: 2 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  roleDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: palette.primary,
  },
  brand: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: palette.ink,
  },
  roleLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    color: palette.primary,
  },
  avatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7E6DF',
    backgroundColor: '#EDF6F1',
  },
  avatarText: { fontSize: 13, fontWeight: '800', color: palette.primaryDark },
  page: {
    flexGrow: 1,
    padding: 14,
    paddingBottom: 120,
    gap: 10,
  },
  pageHeader: { width: '100%', gap: 12 },
  titleBlock: { gap: 4, marginBottom: 4 },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: palette.ink,
  },
  subtitle: { fontSize: 13, lineHeight: 19, color: palette.muted },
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
    paddingTop: 54,
    paddingHorizontal: 20,
    paddingBottom: 26,
    backgroundColor: palette.white,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 32,
  },
  drawerAvatar: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: palette.paleBlue,
  },
  drawerAvatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.primaryDark,
  },
  drawerIdentity: { flex: 1, gap: 3 },
  drawerName: { fontSize: 15, fontWeight: '800', color: palette.ink },
  drawerEmail: { fontSize: 12, color: palette.muted },
  closeButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: palette.canvas,
  },
  drawerSection: {
    marginBottom: 10,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: palette.muted,
  },
  drawerItems: { gap: 6 },
  drawerItem: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  drawerItemPressed: { backgroundColor: palette.canvas },
  drawerItemActive: { backgroundColor: palette.paleBlue },
  drawerItemText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: palette.ink,
  },
  drawerItemTextActive: { color: palette.primaryDark, fontWeight: '800' },
  signOut: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 'auto',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#FFF5F4',
  },
  signOutText: { fontSize: 14, fontWeight: '700', color: palette.danger },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
    paddingHorizontal: 15,
    color: palette.ink,
    backgroundColor: '#FAFCFB',
    fontSize: 15,
  },
  fieldGroup: { gap: 5 },
  fieldError: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  multiline: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  button: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonSecondary: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  buttonDanger: { backgroundColor: palette.danger },
  buttonDisabled: { opacity: 0.5 },
  buttonPressed: { opacity: 0.82 },
  buttonText: { color: palette.surface, fontSize: 15, fontWeight: '800' },
  buttonSecondaryText: { color: palette.ink },
  message: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: palette.paleBlue,
  },
  messageError: { backgroundColor: '#FDECEA' },
  messageSuccess: { backgroundColor: '#E8F5EE' },
  messageText: { color: palette.primaryDark, fontSize: 13, lineHeight: 18 },
  messageErrorText: { color: palette.danger },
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
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E9EE',
    backgroundColor: palette.white,
  },
  skeletonHeading: {
    width: '48%',
    height: 15,
    borderRadius: 8,
    backgroundColor: '#E8EEF2',
  },
  skeletonLine: {
    width: '88%',
    height: 11,
    borderRadius: 7,
    backgroundColor: '#EEF2F5',
  },
  skeletonShortLine: { width: '62%' },
  muted: { color: palette.muted, fontSize: 14 },
  card: {
    backgroundColor: palette.surface,
    padding: 15,
    gap: 9,
  },
  cardSurface: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DFE8E3',
  },
  listItemPressable: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  listItemPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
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
    borderRadius: 12,
  },
  stateTitle: {
    marginTop: 18,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  stateMessage: {
    marginTop: 8,
    maxWidth: 330,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 21,
  },
  stateAction: {
    minHeight: 46,
    marginTop: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  stateActionPressed: { opacity: 0.82 },
  stateActionText: { fontSize: 14, fontWeight: '800' },
  detailsSheet: {
    maxHeight: '92%',
    minHeight: 180,
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: palette.white,
  },
  detailsSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailsSheetTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    color: palette.ink,
  },
  detailsSheetClose: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: palette.canvas,
  },
  detailsSheetScroll: { flexShrink: 1 },
  detailsSheetContent: { gap: 12, paddingBottom: 8 },
  filterSheet: {
    gap: 14,
    padding: 20,
    paddingBottom: 30,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: palette.white,
  },
  filterSheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterSheetIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: palette.paleBlue,
  },
  filterSheetTitleGroup: { flex: 1, gap: 3 },
  filterSheetTitle: { fontSize: 17, fontWeight: '800', color: palette.ink },
  filterSheetSubtitle: { fontSize: 11, lineHeight: 16, color: palette.muted },
  filterCloseButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: palette.canvas,
  },
  filterGroup: { gap: 7 },
  filterSectionLabel: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.9,
    color: palette.muted,
  },
  filterOptions: { gap: 7 },
  filterOption: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    backgroundColor: palette.white,
  },
  filterOptionSelected: {
    borderColor: palette.primary,
    backgroundColor: palette.paleBlue,
  },
  filterOptionText: { fontSize: 13, fontWeight: '600', color: palette.ink },
  filterOptionTextSelected: { color: palette.primaryDark, fontWeight: '800' },
  filterActions: { flexDirection: 'row', gap: 9, marginTop: 3 },
  filterResetButton: { flex: 1 },
  filterApplyButton: { flex: 1.5 },
  searchFilterBar: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  searchField: {
    flex: 1,
    minWidth: 0,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    backgroundColor: palette.white,
  },
  searchFieldInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    padding: 0,
    color: palette.ink,
    fontSize: 13,
  },
  searchClearButton: {
    width: 26,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchFilterButton: {
    minWidth: 88,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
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
    borderRadius: 3,
    backgroundColor: palette.white,
  },
});
