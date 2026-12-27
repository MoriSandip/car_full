import {StyleSheet} from 'react-native';
import {colors} from '../../theme/colors';
import {scale} from '../../theme/scale';
import {FontSize} from '../../theme/font-size';

export const createStyles = () =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.black,
      borderRadius: Math.min(scale(14), 8),
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: scale(14),
      minHeight: scale(48),
    },
    containerBlack: {backgroundColor: colors.black},
    text: {
      color: colors.white,
      fontSize: FontSize.FONT_16Px,
      fontWeight: '700',
    },
    textWhite: {color: colors.white},
  });
