
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  StatusBar,
  StyleSheet,
} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Feather from 'react-native-vector-icons/Feather';
import { useMobileSettings } from '../../settings/mobile-settings';
import {motion, useReducedMotion} from '../../components/mobile/motion';

const slides = [
  {
    icon: 'droplet',
    title: 'Car care, without the chaos',
    copy:
      'Book trusted washing services, choose a convenient slot and track every visit.',
  },
  {
    icon: 'calendar',
    title: 'Everything stays on schedule',
    copy:
      'Clear booking updates, payment status and service progress in one calm flow.',
  },
  {
    icon: 'shield',
    title: 'A secure, simple experience',
    copy:
      'Your account, work assignments and app preferences stay organized and protected.',
  },
] as const;

const OnboardingScreen = ({ onComplete }: { onComplete: () => void }) => {
  const { palette, t } = useMobileSettings();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    if (reduceMotion) {
      fade.setValue(1);
      translate.setValue(0);
      return;
    }
    fade.setValue(0);
    translate.setValue(18);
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

  const slide = slides[index];

  return (
    <LinearGradient
      colors={['#F4F7FB', '#EAF1F8']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.root}
    >
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <View style={styles.brand}>
            <Text style={styles.brandMark}>CW</Text>
            <Text style={styles.brandName}>CarWash</Text>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            onPress={onComplete}
            style={styles.skipButton}
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </View>

        <Animated.View
          style={[
            styles.content,
            {
              opacity: fade,
              transform: [{ translateY: translate }],
            },
          ]}
        >
          <View style={styles.iconRing}>
            <View style={styles.iconInner}>
              <Feather name={slide.icon} size={46} color="#12618D" />
            </View>
            <View style={styles.iconBadge}>
              <Feather name="sparkles" size={17} color="#FFFFFF" />
            </View>
          </View>

          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.copy}>{slide.copy}</Text>
        </Animated.View>

        <View style={styles.bottom}>
          <View style={styles.dots}>
            {slides.map((_, dotIndex) => (
              <View
                key={dotIndex}
                style={[
                  styles.dot,
                  dotIndex === index && styles.dotActive,
                ]}
              />
            ))}
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            onPress={() =>
              index === slides.length - 1 ? onComplete() : setIndex(index + 1)
            }
            activeOpacity={0.82}
            style={styles.action}
          >
            <Text style={styles.actionText}>
              {index === slides.length - 1
                ? t('getStarted')
                : t('continue')}
            </Text>
            <Feather name="arrow-right" size={19} color="#FFFFFF" />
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
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 42,
    height: 42,
    lineHeight: 42,
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#123D65',
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '900',
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#123D65',
    letterSpacing: -0.4,
  },
  skipButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  iconRing: {
    width: 190,
    height: 190,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: '#E2F1FA',
    borderWidth: 1,
    borderColor: '#D2E7F3',
  },
  iconInner: {
    width: 116,
    height: 116,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    elevation: 5,
    shadowColor: '#174B6B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.10,
    shadowRadius: 12,
  },
  iconBadge: {
    position: 'absolute',
    right: 28,
    bottom: 27,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#269BC2',
    borderWidth: 3,
    borderColor: '#E2F1FA',
  },
  title: {
    marginTop: 38,
    maxWidth: 340,
    textAlign: 'center',
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: '#142B45',
  },
  copy: {
    marginTop: 14,
    maxWidth: 340,
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 24,
    color: '#64748B',
  },
  bottom: {
    gap: 22,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#CBD5E1',
  },
  dotActive: {
    width: 26,
    backgroundColor: '#12618D',
  },
  action: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderRadius: 16,
    backgroundColor: '#000',
   
  },
  actionText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

export default OnboardingScreen;
