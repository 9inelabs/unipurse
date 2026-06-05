// components/PremiumCapModal.js
//
// Branded modal for tier-cap blocked actions (contribute over cap, join
// over cap, etc). Slides up from bottom with backdrop fade. Shows a
// breakdown of the math (used / cap / overage) and two actions: Dismiss
// + Upgrade to Tier 2.
//
// Usage:
//   <PremiumCapModal
//     visible={modal.visible}
//     onDismiss={() => setModal({ visible: false })}
//     onUpgrade={() => navigation.navigate('VerificationStatus')}
//     title="Monthly limit reached"
//     body="This contribution would push you over your Tier 1 monthly limit."
//     rows={[
//       { label: 'Used this month', value: '₦95,000' },
//       { label: 'Monthly limit',   value: '₦100,000' },
//       { label: 'This action',     value: '₦10,000', tone: 'danger' },
//     ]}
//   />

import { useEffect, useRef, useMemo } from 'react';
import {
  View, Text, Modal, Pressable, StyleSheet, Animated, Easing, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

export default function PremiumCapModal({
  visible,
  title = 'Monthly limit reached',
  body,
  rows = [],
  upgradeLabel = 'Upgrade to Tier 2',
  dismissLabel = 'OK, got it',
  onUpgrade,
  onDismiss,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(60)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1, duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0, duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      opacity.setValue(0);
      slide.setValue(60);
    }
  }, [visible, opacity, slide]);

  const close = (after) => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 60, duration: 180, useNativeDriver: true }),
    ]).start(() => {
      onDismiss && onDismiss();
      if (after) after();
    });
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => close()}>
      <Animated.View style={[styles.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          {
            paddingBottom: Math.max(insets.bottom, 12) + 14,
            transform: [{ translateY: slide }],
          },
        ]}
      >
        <View style={styles.handle} />

        {/* Icon — soft amber tile with a shield-alert glyph */}
        <View style={styles.iconWrap}>
          <Feather name="shield-off" size={22} color={colors.amberD} />
        </View>

        <Text style={styles.title}>{title}</Text>
        {body ? <Text style={styles.body}>{body}</Text> : null}

        {/* Breakdown card */}
        {rows.length > 0 && (
          <View style={styles.breakdown}>
            {rows.map((row, i) => (
              <View
                key={i}
                style={[
                  styles.row,
                  i < rows.length - 1 && styles.rowBorder,
                ]}
              >
                <Text style={styles.rowLabel}>{row.label}</Text>
                <Text
                  style={[
                    styles.rowValue,
                    row.tone === 'danger' && { color: colors.red },
                    row.tone === 'muted' && { color: colors.ink3 },
                  ]}
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Note explaining the path forward */}
        <View style={styles.note}>
          <Feather name="info" size={13} color={colors.ink3} style={{ marginTop: 1 }} />
          <Text style={styles.noteText}>
            Tier 2 verification removes monthly limits. Upgrade to access higher-value
            circles and unlimited transactions.
          </Text>
        </View>

        {/* Actions */}
        <Pressable
          onPress={() => close(onUpgrade)}
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
        >
          <Feather name="arrow-up-right" size={16} color={colors.onGreen} />
          <Text style={styles.primaryText}>{upgradeLabel}</Text>
        </Pressable>

        <Pressable
          onPress={() => close()}
          style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.secondaryText}>{dismissLabel}</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 22,
  },
  handle: {
    alignSelf: 'center', width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.borderS, marginBottom: 18,
  },
  iconWrap: {
    alignSelf: 'center',
    width: 56, height: 56, borderRadius: 18,
    backgroundColor: colors.amberSub,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: fonts.heading, fontSize: 22, color: colors.ink,
    letterSpacing: -0.5, textAlign: 'center',
  },
  body: {
    marginTop: 6,
    fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink2,
    textAlign: 'center', lineHeight: 19, letterSpacing: -0.2,
    paddingHorizontal: 8,
  },

  /* Breakdown card */
  breakdown: {
    backgroundColor: colors.elev,
    borderRadius: 14,
    marginTop: 16,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  rowLabel: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, letterSpacing: -0.2,
  },
  rowValue: {
    fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink, letterSpacing: -0.2,
  },

  /* Note */
  note: {
    marginTop: 12,
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    paddingHorizontal: 8,
  },
  noteText: {
    flex: 1,
    fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3,
    lineHeight: 16, letterSpacing: -0.1,
  },

  /* Buttons */
  primaryBtn: {
    marginTop: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 54, borderRadius: 16,
    backgroundColor: colors.green,
  },
  // Text/icon on the bright green accent → onGreen
  primaryText: {
    fontFamily: fonts.bodyBold, fontSize: 15.5, color: colors.onGreen, letterSpacing: -0.3,
  },
  secondaryBtn: {
    marginTop: 8,
    height: 52, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: {
    fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink2, letterSpacing: -0.2,
  },
});
