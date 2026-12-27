import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NavigationProp} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {createStyles} from './notifcation.styles';
import SingleItem from './component/singleItem';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../../store/notification.api';
import {useMobilePalette} from '../../theme/mobile-theme';
import {useAppSelector} from '../../store/hooks';
import {showGlobalError} from '../../components/mobile/ui';
import type {NavigatorParamList} from '../../navigators/navigation-route';
import {getNotificationDestination} from '../../notifications/navigation';

const NotificationScreen = () => {
  const theme = useMobilePalette();
  const styles = createStyles(theme);
  const navigation = useNavigation<NavigationProp<NavigatorParamList>>();
  const role = useAppSelector(state => state.auth.user?.role || '');
  const [page, setPage] = useState(1);
  const {data, isLoading, isFetching, isError, refetch} =
    useGetNotificationsQuery({page, limit: 30});
  const [notifications, setNotifications] = useState<
    NonNullable<typeof data>['data']['notifications']
  >([]);
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, {isLoading: isMarkingAll}] =
    useMarkAllNotificationsReadMutation();
  const notificationData = data?.data;
  const unreadCount = notificationData?.unreadCount ?? 0;

  useEffect(() => {
    if (!notificationData?.notifications) return;
    setNotifications(current => {
      if (page === 1) return notificationData.notifications;
      const seen = new Set(current.map(notification => notification._id));
      return [
        ...current,
        ...notificationData.notifications.filter(
          notification => !seen.has(notification._id),
        ),
      ];
    });
  }, [notificationData, page]);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    const isWorker = role === 'WORKER';
    navigation.reset({
      index: 0,
      routes: [
        {
          name: isWorker ? 'WorkerMain' : 'CustomerMain',
          params: {
            screen: isWorker ? 'WorkerDashboard' : 'CustomerDashboard',
          },
        },
      ],
    });
  };

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleBack}
          style={styles.backButton}>
          <MaterialCommunityIcons
            name="chevron-left"
            size={28}
            color={theme.ink}
          />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>Stay up to date with your account</Text>
        </View>
        {unreadCount > 0 ? (
          <View style={styles.unreadCount}>
            <Text style={styles.unreadCountText}>{unreadCount} new</Text>
          </View>
        ) : null}
      </View>

      {unreadCount > 0 ? (
        <TouchableOpacity
          accessibilityRole="button"
          disabled={isMarkingAll}
          onPress={() => {
            markAllRead()
              .unwrap()
              .catch(() =>
                  showGlobalError('Could not mark notifications as read.'),
              );
          }}
          style={styles.markAllRead}>
          {isMarkingAll ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <MaterialCommunityIcons
              name="check-all"
              size={18}
              color={theme.primary}
            />
          )}
          <Text style={styles.markAllReadText}>
            {isMarkingAll ? 'Marking...' : 'Mark all as read'}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.main}>
        <FlatList
          data={notifications}
          keyExtractor={item => item._id}
          renderItem={({item}) => (
            <SingleItem
              notification={item}
              unRead={!item.readAt}
              onPress={() => {
                if (!item.readAt) {
                  markRead(item._id)
                    .unwrap()
                    .catch(() =>
                      showGlobalError(
                        'Could not mark this notification as read.',
                      ),
                    );
                }
                const destination = getNotificationDestination(
                  role,
                  item.referenceType,
                );
                if (destination.name === 'WorkerMain') {
                  navigation.navigate(destination.name, destination.params);
                } else {
                  navigation.navigate(destination.name);
                }
              }}
            />
          )}
          refreshing={isFetching && !isLoading}
          onRefresh={() => {
            if (page === 1) refetch();
            else {
              setNotifications([]);
              setPage(1);
            }
          }}
          onEndReached={() => {
            if (
              !isFetching &&
              (notificationData?.meta?.totalPages ?? 0) > page
            ) {
              setPage(current => current + 1);
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            isFetching && page > 1 ? (
              <ActivityIndicator
                color={theme.primary}
                style={styles.listFooter}
              />
            ) : undefined
          }
          ListEmptyComponent={
            isLoading ? (
              <ActivityIndicator
                color={theme.primary}
                style={styles.emptyLoader}
              />
            ) : (
              <View style={styles.emptyState}>
                <View style={styles.emptyIcon}>
                  <MaterialCommunityIcons
                    name={isError ? 'alert-circle-outline' : 'bell-outline'}
                    size={28}
                    color={theme.primary}
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  {isError ? 'Could not load notifications' : 'All caught up'}
                </Text>
                <Text style={styles.emptyMessage}>
                  {isError
                    ? 'Pull down to retry.'
                    : 'You have no notifications right now.'}
                </Text>
              </View>
            )
          }
          contentContainerStyle={
            notifications.length ? styles.listContent : styles.emptyContent
          }
          showsVerticalScrollIndicator={false}
        />
      </View>
    </SafeAreaView>
  );
};

export default NotificationScreen;
