
import React from 'react';
import {
  ImageBackground,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Feather from 'react-native-vector-icons/Feather';
import {SafeAreaView} from 'react-native-safe-area-context';
import {
  ThemedText as Text,
  ThemedTouchableOpacity as TouchableOpacity,
  ThemedView as View,
} from '../../components/mobile/themed';
import {useMobileSettings} from '../../settings/mobile-settings';
import assets from '../../assets';

const OnboardingScreen = ({onComplete}: {onComplete: () => void}) => {
  const {palette} = useMobileSettings();
  const {height} = useWindowDimensions();

  const heroHeight = Math.min(390, Math.max(270, height * 0.43));

  const styles = createStyles(palette);

  return (
    <LinearGradient
      colors={[
        palette.primarySoft,
        palette.primarySoft,
        palette.primarySoft,
      ]}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={styles.root}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={palette.primarySoft}
      />

      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <View style={styles.brand}>
            <View style={styles.logoMark}>
              <Feather name="droplet" size={24} color="#FFFFFF" />
            </View>

            <View>
              <Text style={styles.brandName}>
                Car<Text style={styles.brandAccent}>Wash</Text>
              </Text>
              <Text style={styles.brandCaption}>
                CLEAN • SHINE • DRIVE
              </Text>
            </View>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding"
            onPress={onComplete}
            style={styles.skipButton}>
            <Text style={styles.skipText}>Skip</Text>
            <Feather
              name="chevron-right"
              size={18}
              color={palette.primaryDark}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.heading}>
          <Text style={styles.title}>
            Premium
            <Text style={styles.titleAccent}> Car Wash</Text>
            {'\n'}Services
          </Text>

          <Text style={styles.subtitle}>
            At your convenience
          </Text>

          <View style={styles.titleUnderline} />
        </View>

        <View style={[styles.heroFrame, {height: heroHeight}]}>
          <ImageBackground
            source={assets.onboardWash}
            resizeMode="cover"
            imageStyle={styles.heroImage}
            style={styles.heroImageContainer}
            accessibilityRole="image"
            accessibilityLabel="Professional detailer washing a blue car">

            <View style={styles.imageTag}>
              <Feather
                name="droplet"
                size={14}
                color={palette.primary}
              />
              <Text style={styles.imageTagText}>
                At your doorstep
              </Text>
            </View>
          </ImageBackground>
        </View>

        <View style={styles.features}>
          <Feature
            icon="droplet"
            title="Eco-Friendly"
            subtitle="Wash"
            palette={palette}
          />

          <View style={styles.featureDivider} />

          <Feature
            icon="clock"
            title="Fast & Easy"
            subtitle="Service"
            palette={palette}
          />

          <View style={styles.featureDivider} />

          <Feature
            icon="shield"
            title="Trusted &"
            subtitle="Reliable"
            palette={palette}
          />
        </View>

        <View style={styles.bottom}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Get started"
            onPress={onComplete}
            activeOpacity={0.86}
            style={styles.action}>
            <Text style={styles.actionText}>Get Started</Text>

            <View style={styles.actionIcon}>
              <Feather
                name="chevron-right"
                size={23}
                color="#FFFFFF"
              />
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
};

const Feature = ({
  icon,
  title,
  subtitle,
  palette,
}: {
  icon: string;
  title: string;
  subtitle: string;
  palette: any;
}) => {
  const styles = createStyles(palette);

  return (
    <View style={styles.feature}>
      <View style={styles.featureIcon}>
        <Feather
          name={icon}
          size={23}
          color={palette.primary}
        />
      </View>

      <Text style={styles.featureTitle}>{title}</Text>
      <Text style={styles.featureSubtitle}>{subtitle}</Text>
    </View>
  );
};

const createStyles = (palette: any) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },

    safe: {
      flex: 1,
      paddingHorizontal: 22,
      paddingTop: 8,
      paddingBottom: 12,
    },

    topRow: {
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },

    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
    },

    logoMark: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: palette.primaryDark,
      alignItems: 'center',
      justifyContent: 'center',
    },

    brandName: {
      color: palette.primaryDark,
      fontSize: 23,
      lineHeight: 25,
      fontWeight: '900',
      letterSpacing: -0.8,
    },

    brandAccent: {
      color: palette.primary,
    },

    brandCaption: {
      color: palette.primaryDark,
      marginTop: 3,
      fontSize: 8,
      fontWeight: '900',
      letterSpacing: 1.7,
    },

    skipButton: {
      minHeight: 40,
      paddingHorizontal: 13,
      borderRadius: 22,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },

    skipText: {
      color: palette.primaryDark,
      fontSize: 13,
      fontWeight: '800',
    },

    heading: {
      paddingTop: 20,
      paddingHorizontal: 4,
      paddingBottom: 15,
    },

    title: {
      color: palette.primaryDark,
      fontSize: 35,
      lineHeight: 37,
      fontWeight: '900',
      letterSpacing: -1.1,
    },

    titleAccent: {
      color: palette.primary,
    },

    subtitle: {
      color: palette.primaryDark,
      marginTop: 8,
      fontSize: 15,
      fontWeight: '600',
    },

    titleUnderline: {
      width: 42,
      height: 4,
      borderRadius: 3,
      backgroundColor: palette.primary,
      marginTop: 12,
    },

    heroFrame: {
      width: '100%',
      borderRadius: 25,
      overflow: 'hidden',
      backgroundColor: palette.primarySoft,
      shadowColor: palette.primaryDark,
      shadowOpacity: 0.17,
      shadowRadius: 16,
      shadowOffset: {width: 0, height: 8},
      elevation: 7,
    },

    heroImageContainer: {
      flex: 1,
      justifyContent: 'flex-end',
    },

    heroImage: {
      overflow: 'hidden',
    },

    imageTag: {
      alignSelf: 'flex-start',
      margin: 13,
      paddingHorizontal: 12,
      minHeight: 34,
      borderRadius: 18,
      backgroundColor: palette.primarySoft,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },

    imageTagText: {
      color: palette.primaryDark,
      fontSize: 11,
      fontWeight: '800',
    },

    features: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      marginTop: 17,
      paddingVertical: 8,
    },

    feature: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },

    featureIcon: {
      width: 48,
      height: 48,
      borderRadius: 17,
      backgroundColor: palette.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
      shadowColor: palette.primaryDark,
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: {width: 0, height: 3},
      elevation: 2,
    },

    featureTitle: {
      color: palette.primaryDark,
      fontSize: 10,
      lineHeight: 13,
      fontWeight: '900',
      textAlign: 'center',
    },

    featureSubtitle: {
      color: palette.primaryDark,
      fontSize: 10,
      lineHeight: 13,
      fontWeight: '700',
      textAlign: 'center',
    },

    featureDivider: {
      width: 1,
      height: 45,
      backgroundColor: palette.primaryDark,
      opacity: 0.2,
    },

    bottom: {
      marginTop: 'auto',
      paddingTop: 13,
    },

    action: {
      minHeight: 58,
      paddingLeft: 25,
      paddingRight: 8,
      borderRadius: 32,
      backgroundColor: palette.primaryDark,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      shadowColor: palette.primaryDark,
      shadowOpacity: 0.18,
      shadowRadius: 10,
      shadowOffset: {width: 0, height: 5},
      elevation: 5,
    },

    actionText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '900',
    },

    actionIcon: {
      width: 43,
      height: 43,
      borderRadius: 22,
      backgroundColor: palette.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

export default OnboardingScreen;
