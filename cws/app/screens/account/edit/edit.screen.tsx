import React from 'react';
import { TouchableOpacity, ScrollView, Text, View } from 'react-native';
import assets from '../../../assets';
import HeaderComponent from '../../../components/header/component';
import RemoteImage from '../../../components/mobile/RemoteImage';
import { createStyles } from './edit.styles';
import { renderMarginBottom } from '../../../utils/ui-utils';
import InputComponent from '../../../components/input/component';
import Button from '../../../components/button/component';
import Feather from 'react-native-vector-icons/Feather';
import { scale } from '../../../theme/scale';
import { colors } from '../../../theme/colors';
import { useEdit } from './edit.hook';
import {showGlobalError} from '../../../components/mobile/ui';
import {useLoadingPress} from '../../../components/mobile/use-loading-press';
import MotionAwareActivityIndicator from '../../../components/mobile/motion-aware-activity-indicator';

const EditScreen = () => {
  const styles = createStyles();
  const { person } = assets;
  const { photo, selectImage, clearImage } = useEdit();
  const selectImageAction = useLoadingPress(() => selectImage());
  const source = photo?.uri ? { uri: photo?.uri } : person;
  return (
    <View style={styles.container}>
      <HeaderComponent title="Edit Profile" hasBack />
      <ScrollView style={styles.main}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{
            disabled: selectImageAction.isDisabled,
            busy: selectImageAction.isLoading,
          }}
          disabled={selectImageAction.isDisabled}
          onPress={selectImageAction.onPress}
          style={styles.profileContainer}
        >
          <RemoteImage
            source={source}
            style={styles.profileImage}
            onError={
              photo?.uri
                ? event =>
                    showGlobalError(
                      event.nativeEvent.error || 'Image source is unavailable.',
                    )
                : undefined
            }
          />
          <View style={styles.editContainer}>
            {selectImageAction.isLoading ? (
              <MotionAwareActivityIndicator color={colors.gray} />
            ) : (
              <Feather name="edit-3" size={scale(12)} color={colors.gray} />
            )}
          </View>
          {renderMarginBottom(6)}
          <Text style={styles.title}>John Doe</Text>
        </TouchableOpacity>
        {photo?.uri ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={clearImage}
            style={styles.removePhotoButton}
          >
            <Feather name="x-circle" size={scale(16)} color={colors.red} />
            <Text style={styles.removePhotoText}>Remove selected photo</Text>
          </TouchableOpacity>
        ) : null}
        <InputComponent placeholder="John" />
        <InputComponent placeholder="Doe" />
        <InputComponent placeholder="john@example.com" />
        <InputComponent placeholder="+0000" />
        {renderMarginBottom(28)}
        <Button text="Save" />
      </ScrollView>
    </View>
  );
};

export default EditScreen;
