import { useEffect, useRef, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

// Icon-circle color presets. Add more as needed.
// These are intentionally literal inline tints — they are semantic accent
// colors that must remain distinguishable in both themes.
const TINTS = {
  green: { bg: 'rgba(116,255,94,0.18)', fg: '#2f6b1a' },
  amber: { bg: '#FAEEDA', fg: '#854F0B' },
  red:   { bg: 'rgba(244,113,113,0.16)', fg: '#e74545' },
  blue:  { bg: 'rgba(59,130,246,0.14)', fg: '#1568cc' },
};

/**
 * A premium replacement for Alert.alert.
 *
 * Usage:
 *   <PremiumAlert
 *     visible={open}
 *     onRequestClose={() => setOpen(false)}
 *     icon="user-check"            // any Feather icon name (optional)
 *     iconTint="green"             // green | amber | red | blue
 *     title="Number already registered"
 *     message="An account already exists…"
 *     buttons={[
 *       { label: 'Go to Login', variant: 'primary', onPress: ... },
 *       { label: 'Cancel', variant: 'secondary', onPress: ... },
 *     ]}
 *   />
 *
 * Buttons render top-to-bottom in array order. variant:
 *   'primary'      → filled green pill
 *   'secondary'    → ghost text button (default if variant omitted)
 *   'destructive'  → soft red button
 */
export default function PremiumAlert({
  visible,
  onRequestClose,
  icon = 'alert-circle',
  iconTint = 'green',
  title,
  message,
  buttons = [],
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      scale.setValue(0.92);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          friction: 7,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, scale, opacity]);

  const tint = TINTS[iconTint] || TINTS.green;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onRequestClose}
    >
      {/* Backdrop — tapping outside the card dismisses */}
      <Pressable style={styles.backdrop} onPress={onRequestClose}>
        {/* Inner Pressable swallows taps so the card itself doesn't dismiss */}
        <Pressable style={styles.cardWrap} onPress={() => {}}>
          <Animated.View style={[styles.card, { opacity, transform: [{ scale }] }]}>
            {icon ? (
              <View style={[styles.iconCircle, { backgroundColor: tint.bg }]}>
                <Feather name={icon} size={26} color={tint.fg} />
              </View>
            ) : null}

            {title ? <Text style={styles.title}>{title}</Text> : null}
            {message ? <Text style={styles.message}>{message}</Text> : null}

            <View style={styles.buttons}>
              {buttons.map((b, i) => {
                const isPrimary = b.variant === 'primary';
                const isDestructive = b.variant === 'destructive';
                return (
                  <Pressable
                    key={i}
                    onPress={b.onPress}
                    style={({ pressed }) => [
                      isPrimary
                        ? styles.primaryBtn
                        : isDestructive
                        ? styles.destructiveBtn
                        : styles.secondaryBtn,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={
                        isPrimary
                          ? styles.primaryText
                          : isDestructive
                          ? styles.destructiveText
                          : styles.secondaryText
                      }
                    >
                      {b.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,20,18,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 380,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 20,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -0.6,
    marginBottom: 8,
  },
  message: {
    fontFamily: fonts.bodyRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink2,
    textAlign: 'center',
    marginBottom: 22,
  },
  buttons: {
    width: '100%',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: colors.green,
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Primary button text sits on the bright green accent → onGreen
  primaryText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.onGreen,
    letterSpacing: -0.3,
  },
  secondaryBtn: {
    borderRadius: 50,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink2,
    letterSpacing: -0.2,
  },
  destructiveBtn: {
    backgroundColor: 'rgba(244,113,113,0.12)',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destructiveText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.red,
    letterSpacing: -0.3,
  },
});
