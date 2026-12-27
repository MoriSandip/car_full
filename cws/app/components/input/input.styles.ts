import {StyleSheet} from 'react-native';
import {colors} from '../../theme/colors';
import {scale} from '../../theme/scale';
import {FontSize} from '../../theme/font-size';
import {typography} from '../../theme/typography';

export const createStyles = (isDark = false) =>
  StyleSheet.create({
    container: {
      borderWidth: 1,
      borderColor: isDark ? '#303845' : colors.border,
      borderRadius: Math.min(scale(14), 8),
      backgroundColor: isDark ? '#202631' : colors.white,
      paddingVertical: scale(2),
      marginTop: scale(12),
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingRight: scale(10),
      height: scale(52),
      paddingHorizontal: scale(12),
    },
    input: {
      fontSize: FontSize.FONT_14Px,
      color: isDark ? '#F2F4F7' : colors.black,
      fontFamily: typography.regular,
      paddingVertical: scale(12),
      flex: 1,
    },
    eye: {
      height: scale(22),
      width: scale(22),
    },
  });
