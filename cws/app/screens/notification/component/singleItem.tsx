import React from 'react';
import {TouchableOpacity, Text, View} from 'react-native';
import {createStyles} from '../notifcation.styles';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {scale} from '../../../theme/scale';
import {colors} from '../../../theme/colors';
import {renderMarginBottom} from '../../../utils/ui-utils';
import type {AppNotification} from '../../../store/notification.api';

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
  const styles = createStyles(unRead);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${notification.title}. ${notification.body}`}
      onPress={onPress}
      style={styles.notificationContainer}>
      <View style={styles.iconContainer}>
        <MaterialCommunityIcons
          name="archive-cancel-outline"
          size={scale(24)}
          color={colors.gray}
        />
      </View>
      <View style={styles.textContainer}>
        <View style={styles.notificationHeader}>
          <Text style={styles.notificationTitle} numberOfLines={1}>
            {notification.title}
          </Text>
          <Text style={styles.notificationTime}>
            {new Date(notification.createdAt).toLocaleString()}
          </Text>
          {unRead && <View style={styles.badge} />}
        </View>
        {renderMarginBottom(4)}
        <Text
          style={styles.notificationText}
          ellipsizeMode="tail"
          numberOfLines={5}>
          {notification.body}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

export default SingleItem;
