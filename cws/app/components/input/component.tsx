import React from 'react';
import {Image, Pressable, TextInput, View, useColorScheme} from 'react-native';
import {createStyles} from './input.styles';
import {colors} from '../../theme/colors';
import assets from '../../assets';
import {IInputProps} from './input.props';

const InputComponent = ({
  onChangeText,
  secureTextEntry,
  placeholder,
  isSecure,
  onSecurePress,
  keyboardType,
  leftAction,
  containerStyle,
}: IInputProps) => {
  const isDark = useColorScheme() === 'dark';
  const styles = createStyles(isDark);
  const {eye} = assets;

  return (
    <View
      style={[
        styles.container,
        containerStyle,
      ]}
    >
      {leftAction}
      <TextInput
        placeholder={placeholder}
        style={[
          styles.input,
        ]}
        placeholderTextColor={isDark ? '#A8B1BE' : colors.placeholder}
        selectionColor="#E96C2C"
        secureTextEntry={secureTextEntry}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
      />
      {isSecure && (
        <Pressable onPress={onSecurePress}>
          <Image source={eye} style={styles.eye} resizeMode="contain" />
        </Pressable>
      )}
    </View>
  );
};

export default InputComponent;
