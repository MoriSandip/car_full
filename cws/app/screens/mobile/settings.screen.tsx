import React from 'react';
import {  StyleSheet,  } from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {
  Card,
  Page,
  PageTitle,
} from '../../components/mobile/ui';
import { useMobileSettings } from '../../settings/mobile-settings';
import { requestApiConfirmation } from '../../store/request-ui';
import { useLogoutMutation } from '../../store/auth.api';
import { logout } from '../../store/store';
import {useLoadingPress} from '../../components/mobile/use-loading-press';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';

const SettingsScreen = () => {
  const {
    language,
    themeMode,
    palette,
    setLanguage,
    setThemeMode,
    t,
  } = useMobileSettings();
  const [logoutMutation] = useLogoutMutation();

  const handleLogout = async () => {
    const confirmed = await requestApiConfirmation('logout');
    if (!confirmed) return;
    try {
      await logoutMutation().unwrap();
    } finally {
      await logout();
    }
  };
  const logoutAction = useLoadingPress(handleLogout);

  return (
    <Page contentStyle={styles.page}>
      <PageTitle title={t('settings')} subtitle="Personalize your CarWash app." />

      <Card style={styles.card}>
        <View style={styles.sectionHeading}>
          <View style={[styles.iconBox, { backgroundColor: palette.paleBlue }]}>
            <Feather name="sun" size={18} color={palette.primary} />
          </View>
          <View style={styles.sectionCopy}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              {t('appearance')}
            </Text>
            <Text style={[styles.sectionSubtitle, { color: palette.muted }]}>
              {t('appearanceSubtitle')}
            </Text>
          </View>
        </View>
        <View style={styles.optionRow}>
          {(['light', 'dark'] as const).map(option => (
            <TouchableOpacity
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: themeMode === option }}
              onPress={() => setThemeMode(option)}
              style={[
                styles.option,
                {
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                },
                themeMode === option && {
                  borderColor: palette.primary,
                  backgroundColor: palette.paleBlue,
                },
              ]}
            >
              <Feather
                name={option === 'light' ? 'sun' : 'moon'}
                size={17}
                color={
                  themeMode === option ? palette.primary : palette.muted
                }
              />
              <Text
                style={[
                  styles.optionText,
                  themeMode === option && { color: palette.primaryDark },
                  { color: palette.muted },
                ]}
              >
                {option === 'light' ? t('lightTheme') : t('darkTheme')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card style={styles.card}>
        <View style={styles.sectionHeading}>
          <View style={[styles.iconBox, { backgroundColor: palette.paleBlue }]}>
            <Feather name="globe" size={18} color={palette.primary} />
          </View>
          <View style={styles.sectionCopy}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              {t('language')}
            </Text>
            <Text style={[styles.sectionSubtitle, { color: palette.muted }]}>
              {t('languageSubtitle')}
            </Text>
          </View>
        </View>
        <View style={styles.optionRow}>
          {(['en', 'hi'] as const).map(option => (
            <TouchableOpacity
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: language === option }}
              onPress={() => setLanguage(option)}
              style={[
                styles.option,
                {
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                },
                language === option && {
                  borderColor: palette.primary,
                  backgroundColor: palette.paleBlue,
                },
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  language === option && { color: palette.primaryDark },
                  { color: palette.muted },
                ]}
              >
                {option === 'en' ? t('english') : t('hindi')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card style={styles.card}>
        <View style={styles.sectionHeading}>
          <View
            style={[
              styles.iconBox,
              { backgroundColor: palette.dangerSoft },
            ]}
          >
            <Feather name="log-out" size={18} color={palette.danger} />
          </View>
          <View style={styles.sectionCopy}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              {t('account')}
            </Text>
            <Text style={[styles.sectionSubtitle, { color: palette.muted }]}>
              {t('signOutSubtitle')}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{
            disabled: logoutAction.isDisabled,
            busy: logoutAction.isLoading,
          }}
          disabled={logoutAction.isDisabled}
          onPress={logoutAction.onPress}
          activeOpacity={0.8}
          style={styles.signOut}
        >
          <Text style={styles.signOutText}>
            {t('signOut')}
          </Text>
          {logoutAction.isLoading ? (
            <MotionAwareActivityIndicator color="#FFFFFF" />
          ) : (
            <Feather name="chevron-right" size={18} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </Card>
    </Page>
  );
};

const styles = StyleSheet.create({
  page: { paddingTop: 18 },
  card: { gap: 14 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  sectionCopy: { flex: 1, gap: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionSubtitle: { fontSize: 12, lineHeight: 18 },
  optionRow: { flexDirection: 'row', gap: 10 },
  option: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
  },
  optionText: { fontSize: 14, fontWeight: '700' },
  signOut: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  signOutPressed: { opacity: 0.72 },
  signOutText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});

export default SettingsScreen;
