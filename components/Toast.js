// components/Toast.js
//
// Tiny imperative toast for premium UX. Use instead of Alert.alert for
// non-critical informational moments ("Coming soon", "Copied to clipboard", etc).
//
// Usage:
//   import { useToast } from './components/Toast';
//   const { show } = useToast();
//   show({ title: 'Coming soon', body: 'We're building this.' });
//
// Mount the provider once near the root of the app:
//   <ToastProvider>{...app...}</ToastProvider>
//
// DARK-MODE NOTE: The toast card is an intentional dark pill
// (rgba(20,20,20,0.95)) with white text in BOTH light and dark themes.
// This is a deliberate design choice — the dark floating pill reads well
// as an overlay in any context. Only the shadow (removed per pattern) was
// changed; the pill literal and white text are preserved as-is.

import { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '../theme/fonts';

const ToastContext = createContext({ show: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-20)).current;
  const dismissTimer = useRef(null);
  const insets = useSafeAreaInsets();

  const dismiss = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -20, duration: 220, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [opacity, translateY]);

  const show = useCallback(({ title, body, duration = 2400 }) => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setToast({ title, body });
    opacity.setValue(0);
    translateY.setValue(-20);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    dismissTimer.current = setTimeout(dismiss, duration);
  }, [opacity, translateY, dismiss]);

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.wrap,
            { top: insets.top + 12, opacity, transform: [{ translateY }] },
          ]}
        >
          <View style={styles.card}>
            <Text style={styles.title}>{toast.title}</Text>
            {toast.body ? <Text style={styles.body}>{toast.body}</Text> : null}
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

// Static styles — the dark pill is intentional in both themes; no color
// tokens needed here. Shadow removed per dark-mode pattern.
const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 9999,
  },
  card: {
    backgroundColor: 'rgba(20, 20, 20, 0.95)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
  },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: '#fff',
    letterSpacing: -0.2,
  },
  body: {
    marginTop: 3,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: -0.1,
  },
});
