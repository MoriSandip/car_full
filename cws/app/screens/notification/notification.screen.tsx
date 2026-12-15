import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, FlatList, TouchableOpacity, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NavigationProp} from '@react-navigation/native';
import HeaderComponent from '../../components/header/component';
import {createStyles} from './notifcation.styles';
import SingleItem from './component/singleItem';
import {renderMarginBottom} from '../../utils/ui-utils';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../../store/notification.api';
import {mobileTheme} from '../../theme/mobile-theme';
import {useAppSelector} from '../../store/hooks';
import {NavigatorParamList} from '../../navigators/navigation-route';
import {getNotificationRoute} from '../../notifications/navigation';

const NotificationScreen = () => {
  const styles = createStyles();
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

  useEffect(() => {
    if (!data?.data.notifications) return;
    setNotifications(current => {
      if (page === 1) return data.data.notifications;
      const seen = new Set(current.map(notification => notification._id));
      return [
        ...current,
        ...data.data.notifications.filter(
          notification => !seen.has(notification._id),
        ),
      ];
    });
  }, [data, page]);

  return (
    <View style={styles.container}>
      <HeaderComponent title="Notification" hasBack />
      {Boolean(data?.data.unreadCount) && (
        <TouchableOpacity
          accessibilityRole="button"
          disabled={isMarkingAll}
          onPress={() => {
            markAllRead()
              .unwrap()
              .catch(() =>
                Alert.alert(
                  'Notifications',
                  'Could not mark notifications as read.',
                ),
              );
          }}
          style={styles.markAllRead}>
          <Text style={{color: mobileTheme.colors.primary}}>
            {isMarkingAll ? 'Marking...' : 'Mark all as read'}
          </Text>
        </TouchableOpacity>
      )}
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
                      Alert.alert(
                        'Notifications',
                        'Could not mark this notification as read.',
                      ),
                    );
                }
                navigation.navigate(
                  getNotificationRoute(role, item.referenceType),
                );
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
              data?.data.meta &&
              page < data.data.meta.totalPages
            ) {
              setPage(current => current + 1);
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            isFetching && page > 1 ? (
              <ActivityIndicator color={mobileTheme.colors.primary} />
            ) : undefined
          }
          ListEmptyComponent={
            isLoading ? (
              <ActivityIndicator color={mobileTheme.colors.primary} />
            ) : (
              <Text style={styles.emptyMessage}>
                {isError
                  ? 'Could not load notifications. Pull down to retry.'
                  : 'You have no notifications.'}
              </Text>
            )
          }
          contentContainerStyle={
            !notifications.length ? styles.emptyContent : undefined
          }
        />
        {renderMarginBottom(80)}
      </View>
    </View>
  );
};

export default NotificationScreen;
