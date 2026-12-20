import {useCallback, useEffect, useRef, useState} from 'react';
import {GestureResponderEvent} from 'react-native';

type PressHandler = (event: GestureResponderEvent) => unknown;

const isPromiseLike = (value: unknown): value is PromiseLike<unknown> => {
  if (
    (typeof value !== 'object' || value === null) &&
    typeof value !== 'function'
  ) {
    return false;
  }
  return 'then' in value && typeof value.then === 'function';
};

export const useLoadingPress = (
  onPress: PressHandler | undefined,
  loading = false,
  disabled = false,
) => {
  const [isRunning, setIsRunning] = useState(false);
  const isRunningRef = useRef(false);
  const isMountedRef = useRef(false);
  const isLoading = loading || isRunning;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled || isLoading || isRunningRef.current || !onPress) return;

      const result = onPress(event);
      if (!isPromiseLike(result)) return;

      isRunningRef.current = true;
      setIsRunning(true);
      Promise.resolve(result).finally(() => {
        isRunningRef.current = false;
        if (isMountedRef.current) setIsRunning(false);
      });
    },
    [disabled, isLoading, onPress],
  );

  return {
    onPress: handlePress,
    isLoading,
    isDisabled: disabled || isLoading,
  };
};
