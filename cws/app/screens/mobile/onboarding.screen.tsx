import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,

  StatusBar,
  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedPressable as Pressable } from '../../components/mobile/themed';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Feather from 'react-native-vector-icons/Feather';
import { useMobileSettings } from '../../settings/mobile-settings';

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
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    fade.setValue(0);
    translate.setValue(18);
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.timing(translate, {
        toValue: 0,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fade, index, translate]);

  const slide = slides[index];

  return (
    <LinearGradient
      colors={[palette.primary, palette.primaryDark]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.root}
    >
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <View style={styles.brand}>
            <Text style={styles.brandMark}>CW</Text>
            <Text style={styles.brandName}>CarWash</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onComplete}
            style={styles.skip}
          >
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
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
              <Feather name={slide.icon} size={40} color={palette.white} />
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
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              index === slides.length - 1 ? onComplete() : setIndex(index + 1)
            }
            style={({ pressed }) => [
              styles.action,
              pressed && styles.actionPressed,
            ]}
          >
            <Text style={[styles.actionText, { color: palette.primary }]}>
              {index === slides.length - 1
                ? t('getStarted')
                : t('continue')}
            </Text>
            <Feather name="arrow-right" size={19} color={palette.primary} />
          </Pressable>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: {
    width: 38,
    height: 38,
    lineHeight: 38,
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
  },
  brandName: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  skip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  skipText: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.78)' },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  iconRing: {
    width: 156,
    height: 156,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  iconInner: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  title: {
    marginTop: 34,
    maxWidth: 340,
    textAlign: 'center',
    fontSize: 30,
    lineHeight: 37,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: '#FFFFFF',
  },
  copy: {
    marginTop: 12,
    maxWidth: 350,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 23,
    color: 'rgba(255,255,255,0.78)',
  },
  bottom: { gap: 18 },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  dotActive: { width: 24, backgroundColor: '#FFFFFF' },
  action: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  actionPressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  actionText: { fontSize: 15, fontWeight: '800' },
});

export default OnboardingScreen;
