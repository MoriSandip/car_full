import React from 'react';
import {TouchableOpacity, Text, View} from 'react-native';
import {createStyles} from '../notifcation.styles';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {scale} from '../../../theme/scale';
import type {AppNotification} from '../../../store/notification.api';
import {useMobilePalette} from '../../../theme/mobile-theme';

interface ISingleItemProps {
  unRead: boolean;
  notification: AppNotification;
  onPress: () => void;
}
const SingleItem = ({
  unRead = true,
  notification,
  onPress,
}: ISingleItemProps) => {
  const theme = useMobilePalette();
  const styles = createStyles(theme, unRead);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${notification.title}. ${notification.body}`}
      accessibilityHint="Open related item"
      activeOpacity={0.78}
      onPress={onPress}
      style={styles.notificationContainer}>
      <View style={styles.iconContainer}>
        <MaterialCommunityIcons
          name="bell-outline"
          size={scale(22)}
          color={unRead ? theme.primary : theme.muted}
        />
      </View>
      <View style={styles.textContainer}>
        <View style={styles.notificationHeader}>
          <Text style={styles.notificationTitle} numberOfLines={1}>
            {notification.title}
          </Text>
          {unRead && <View style={styles.badge} />}
        </View>
        <View style={styles.notificationMeta}>
          <Text style={styles.notificationTime}>
            {new Date(notification.createdAt).toLocaleString()}
          </Text>
        </View>
        <Text
          style={styles.notificationText}
          ellipsizeMode="tail"
          numberOfLines={3}>
          {notification.body}
        </Text>
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={scale(20)}
        color={theme.muted}
        style={styles.chevron}
      />
    </TouchableOpacity>
  );
};

export default SingleItem;
