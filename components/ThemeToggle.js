// components/ThemeToggle.js
//
// Quick Light/Dark toggle for the Home header. Tapping sets an EXPLICIT theme
// (overriding 'system'). The icon reflects the current theme: a moon when light
// (tap → dark), a sun when dark (tap → light). Shares the same theme state as
// the Profile selector.

import { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';

export default function ThemeToggle({ style }) {
  const { colors, isDark, toggle } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable
      onPress={toggle}
      hitSlop={8}
      style={[styles.btn, style]}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <Feather name={isDark ? 'sun' : 'moon'} size={16} color={colors.ink} />
    </Pressable>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
