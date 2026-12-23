import React, {createContext, useCallback, useContext, useRef, useState, type ReactNode} from 'react';
import {Animated, StyleSheet, Text} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, font, radius, spacing} from '../theme';
import {Icon, type IconName} from '../components/ui/Icon';

type ToastTone = 'info' | 'success' | 'error';

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  show: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_ICON: Record<ToastTone, IconName> = {
  info: 'info',
  success: 'check',
  error: 'alert',
};

const TONE_COLOR: Record<ToastTone, string> = {
  info: colors.info,
  success: colors.success,
  error: colors.danger,
};

export function ToastProvider({children}: {children: ReactNode}) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      if (timer.current) clearTimeout(timer.current);
      setToast({id: Date.now(), message, tone});
      opacity.setValue(0);
      Animated.timing(opacity, {toValue: 1, duration: 180, useNativeDriver: true}).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, {toValue: 0, duration: 220, useNativeDriver: true}).start(() =>
          setToast(null),
        );
      }, 3200);
    },
    [opacity],
  );

  return (
    <ToastContext.Provider value={{show}}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {opacity, bottom: insets.bottom + 88, borderColor: `${TONE_COLOR[toast.tone]}55`},
          ]}
        >
          <Icon name={TONE_ICON[toast.tone]} size={16} color={TONE_COLOR[toast.tone]} />
          <Text style={styles.text} numberOfLines={3}>
            {toast.message}
          </Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    zIndex: 50,
  },
  text: {color: colors.text, fontSize: font.sizes.body, flex: 1},
});
