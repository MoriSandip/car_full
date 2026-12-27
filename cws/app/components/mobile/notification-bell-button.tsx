import React, {useEffect} from 'react';
import {AppState} from 'react-native';
import {IconActionButton} from './ui';
import {useGetNotificationsQuery} from '../../store/notification.api';

export const NotificationBellButton = ({
  onPress,
}: {
  onPress: () => void;
}) => {
  const {data, refetch} = useGetNotificationsQuery({page: 1, limit: 1});

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        refetch();
      }
    });
    return () => subscription.remove();
  }, [refetch]);

  const hasUnreadNotifications = (data?.data.unreadCount ?? 0) > 0;

  return (
    <IconActionButton
      accessibilityLabel={
        hasUnreadNotifications
          ? 'Open notifications, new notifications'
          : 'Open notifications'
      }
      icon="bell"
      badge={hasUnreadNotifications}
      onPress={onPress}
    />
  );
};
