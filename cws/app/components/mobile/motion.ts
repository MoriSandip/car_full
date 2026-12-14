import {useEffect, useSyncExternalStore} from 'react';
import {AccessibilityInfo, Easing} from 'react-native';

export const motion = {
  duration: {
    press: 140,
    component: 220,
    screen: 300,
    dismissal: 200,
    shimmer: 1250,
  },
  easing: {
    enter: Easing.out(Easing.cubic),
    exit: Easing.in(Easing.cubic),
    standard: Easing.inOut(Easing.cubic),
    linear: Easing.linear,
  },
  spring: {
    press: {stiffness: 360, damping: 24, mass: 0.7},
    tab: {stiffness: 280, damping: 22, mass: 0.7},
  },
} as const;

export const stackTransition = {
  open: {
    animation: 'timing' as const,
    config: {
      duration: motion.duration.screen,
      easing: motion.easing.enter,
    },
  },
  close: {
    animation: 'timing' as const,
    config: {
      duration: motion.duration.dismissal,
      easing: motion.easing.exit,
    },
  },
};

let reducedMotion = false;
let initialized = false;
const listeners = new Set<() => void>();

const notify = (enabled: boolean) => {
  reducedMotion = enabled;
  listeners.forEach(listener => listener());
};

const initialize = () => {
  if (initialized) return;
  initialized = true;
  AccessibilityInfo.addEventListener(
    'reduceMotionChanged',
    notify,
  );
  AccessibilityInfo.isReduceMotionEnabled()
    .then(notify)
    .catch(() => {
      console.warn('Reduced-motion preference could not be read.');
    });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => reducedMotion;

export const useReducedMotion = () => {
  useEffect(() => {
    initialize();
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
};
