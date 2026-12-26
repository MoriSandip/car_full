import { StyleSheet } from 'react-native';
import { mobileTheme } from '../../theme/mobile-theme';

const styles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxHeight: '88%',
    borderTopLeftRadius: mobileTheme.radius.md,
    borderTopRightRadius: mobileTheme.radius.md,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  dim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
});

export default styles;
