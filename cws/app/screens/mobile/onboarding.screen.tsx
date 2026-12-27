import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import type {ImageSourcePropType} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Feather from 'react-native-vector-icons/Feather';
import {SafeAreaView} from 'react-native-safe-area-context';
import {
  ThemedText as Text,
  ThemedTouchableOpacity as TouchableOpacity,
  ThemedView as View,
} from '../../components/mobile/themed';
import {motion, useReducedMotion} from '../../components/mobile/motion';
import {useMobileSettings} from '../../settings/mobile-settings';
import assets from '../../assets';

type OnboardingSlide = {
  image: ImageSourcePropType;
  imageLabel: string;
  eyebrow: string;
  title: string;
  copy: string;
};

const slides: OnboardingSlide[] = [
  {
    image: assets.onboardWash,
    imageLabel: 'A car getting washed at home',
    eyebrow: 'CAR CARE, MADE EASY',
    title: 'A spotless car, without the detour',
    copy: 'Book a trusted wash and let our team bring the shine to your doorstep.',
  },
  {
    image: assets.onboardSchedule,
    imageLabel: 'A wash team arriving at a booked location',
    eyebrow: 'YOUR TIME, YOUR SLOT',
    title: 'Your wash, right on schedule',
    copy: 'Choose a convenient time and follow your booking from arrival to finish.',
  },
  {
    image: assets.ferrari,
    imageLabel: 'A polished red car',
    eyebrow: 'THE FINISH YOU DESERVE',
    title: 'Come back to a car that shines',
    copy: 'Keep your cars, services and wash history together in one simple place.',
  },
];

const OnboardingScreen = ({onComplete}: {onComplete: () => void}) => {
  const {palette, t} = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const {height} = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(14)).current;
  const waterMotion = useRef(new Animated.Value(0)).current;
  const slide = slides[index];
  const heroHeight = Math.min(320, Math.max(220, height * 0.36));

  useEffect(() => {
    if (reduceMotion) {
      fade.setValue(1);
      translate.setValue(0);
      return;
    }

    fade.setValue(0);
    translate.setValue(14);
    const animation = Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: motion.duration.screen,
        easing: motion.easing.enter,
        useNativeDriver: true,
      }),
      Animated.timing(translate, {
        toValue: 0,
        duration: motion.duration.screen,
        easing: motion.easing.enter,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [fade, index, reduceMotion, translate]);

  useEffect(() => {
    waterMotion.stopAnimation();
    if (reduceMotion) {
      waterMotion.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(waterMotion, {
          toValue: 1,
          duration: 2200,
          easing: motion.easing.standard,
          useNativeDriver: true,
        }),
        Animated.timing(waterMotion, {
          toValue: 0,
          duration: 2200,
          easing: motion.easing.standard,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, waterMotion]);

  const advance = () => {
    if (index === slides.length - 1) {
      onComplete();
      return;
    }
    setIndex(currentIndex => currentIndex + 1);
  };

  return (
    <LinearGradient
      colors={[palette.canvas, palette.primarySoft]}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={styles.root}
    >
      <StatusBar barStyle={palette.isDark ? 'light-content' : 'dark-content'} />
      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <View style={styles.brand}>
            <View
              style={[
                styles.brandMark,
                {backgroundColor: palette.primaryDark},
              ]}
            >
              <Feather
                name="droplet"
                size={19}
                color={palette.isDark ? palette.canvas : palette.white}
              />
            </View>
            <View>
              <Text style={[styles.brandName, {color: palette.ink}]}>
                CarWash
              </Text>
              <Text style={[styles.brandCaption, {color: palette.muted}]}>
                CARE THAT COMES TO YOU
              </Text>
            </View>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding"
            onPress={onComplete}
            style={[styles.skipButton, {borderColor: palette.border}]}
          >
            <Text style={[styles.skipText, {color: palette.muted}]}>Skip</Text>
          </TouchableOpacity>
        </View>

        <Animated.View
          style={[
            styles.content,
            {opacity: fade, transform: [{translateY: translate}]},
          ]}
        >
          <View
            style={[
              styles.heroFrame,
              {
                height: heroHeight,
                // backgroundColor: palette.primaryDark,
              },
            ]}
          >
            {/* <LinearGradient
              colors={[palette.secondary, palette.primaryDark]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={StyleSheet.absoluteFill}
            /> */}
            <View
              accessible={false}
              style={[
                styles.heroGlow,
                // {backgroundColor: palette.primary},
              ]}
            />
            <View
              accessible={false}
              style={[
                styles.waterDrop,
                styles.waterDropOne,
                {backgroundColor: palette.white},
              ]}
            />
            <View
              accessible={false}
              style={[
                styles.waterDrop,
                styles.waterDropTwo,
                {backgroundColor: palette.primary},
              ]}
            />
            <Animated.Image
              accessible
              accessibilityRole="image"
              accessibilityLabel={slide.imageLabel}
              source={slide.image}
              resizeMode="contain"
              style={[
                styles.heroImage,
                {
                  transform: [
                    {
                      translateY: waterMotion.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, -4],
                      }),
                    },
                  ],
                },
              ]}
            />
            <View
              style={[
                styles.heroBadge,
                {backgroundColor: palette.surface},
              ]}
            >
              <Feather name="droplet" size={14} color={palette.primary} />
              <Text style={[styles.heroBadgeText, {color: palette.ink}]}>
                At your doorstep
              </Text>
            </View>
          </View>

          <View style={styles.copyBlock}>
            <Text style={[styles.eyebrow, {color: palette.primary}]}>
              {slide.eyebrow}
            </Text>
            <Text style={[styles.title, {color: palette.ink}]}>
              {slide.title}
            </Text>
            <Text style={[styles.copy, {color: palette.muted}]}>
              {slide.copy}
            </Text>
          </View>
        </Animated.View>

        <View style={styles.bottom}>
          <View style={styles.progressRow}>
            <View style={styles.dots}>
              {slides.map((item, dotIndex) => (
                <View
                  key={item.eyebrow}
                  accessibilityLabel={
                    dotIndex === index
                      ? `Onboarding page ${dotIndex + 1} of ${slides.length}`
                      : undefined
                  }
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        dotIndex === index
                          ? palette.primary
                          : palette.borderStrong,
                    },
                    dotIndex === index && styles.dotActive,
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.progressText, {color: palette.muted}]}>
              {String(index + 1).padStart(2, '0')} /{' '}
              {String(slides.length).padStart(2, '0')}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              index === slides.length - 1 ? t('getStarted') : t('continue')
            }
            onPress={advance}
            activeOpacity={0.82}
            style={[
              styles.action,
              {backgroundColor: palette.primaryDark},
            ]}
          >
            <Text
              style={[
                styles.actionText,
                {color: palette.isDark ? palette.canvas : palette.white},
              ]}
            >
              {index === slides.length - 1
                ? t('getStarted')
                : t('continue')}
            </Text>
            <Feather
              name="arrow-right"
              size={18}
              color={palette.isDark ? palette.canvas : palette.white}
            />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safe: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
  },
  topRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  brandCaption: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  skipButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 8,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '700',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  heroFrame: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  heroGlow: {
    position: 'absolute',
    width: '72%',
    height: '72%',
    top: '14%',
    alignSelf: 'center',
    borderRadius: 8,
    opacity: 0.22,
  },
  waterDrop: {
    position: 'absolute',
    width: 8,
    height: 12,
    borderRadius: 4,
    opacity: 0.8,
  },
  waterDropOne: {
    top: '19%',
    left: '12%',
    transform: [{rotate: '20deg'}],
  },
  waterDropTwo: {
    right: '12%',
    bottom: '23%',
    transform: [{rotate: '-20deg'}],
  },
  heroImage: {
    width: '94%',
    height: '88%',
  },
  heroBadge: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  copyBlock: {
    paddingTop: 20,
    paddingHorizontal: 2,
  },
  eyebrow: {
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  title: {
    maxWidth: 360,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  copy: {
    marginTop: 8,
    maxWidth: 360,
    fontSize: 14,
    lineHeight: 22,
  },
  bottom: {
    gap: 14,
    paddingTop: 14,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 24,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  action: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 8,
  },
  actionText: {
    fontSize: 16,
    fontWeight: '900',
  },
});

export default OnboardingScreen;
