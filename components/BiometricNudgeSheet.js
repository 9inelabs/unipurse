// components/BiometricNudgeSheet.js
//
// Premium slide-up sheet that nudges the user to set up biometric login.
// Visuals modeled on components/PremiumCapModal.js (RN Modal + Animated:
// backdrop fade + translateY slide with Easing.out(cubic), rounded top, handle
// bar, safe-area aware).
//
// PURE PRESENTATIONAL — it holds no eligibility/timer/enable logic. The only
// thing it reads is the device's biometric capability, and that is purely to
// render the correct icon + CTA label ("Enable Face ID" vs "Enable Fingerprint")
// via biometricLabel() from lib/biometricAuth.js.
//
// Props:
//   visible   : boolean — show/hide
//   onEnable  : () => void — primary CTA (close + go to the enable flow)
//   onDismiss : () => void — secondary "Not now" / backdrop (just close)

import { useEffect, useRef, useMemo, useState } from 'react';
import {
  View, Text, Modal, Pressable, StyleSheet, Animated, Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { getBiometricCapability, biometricLabel } from '../lib/biometricAuth';

export default function BiometricNudgeSheet({ visible, onEnable, onDismiss }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(60)).current;

  // Capability is read ONLY to render the right glyph + CTA label.
  const [types, setTypes] = useState([]);
  useEffect(() => {
    let cancelled = false;
    if (visible) {
      getBiometricCapability().then((cap) => {
        if (!cancelled) setTypes(cap?.types || []);
      });
    }
    return () => { cancelled = true; };
  }, [visible]);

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

  // Animate out, then fire exactly one handler (onEnable or onDismiss).
  const close = (cb) => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 60, duration: 180, useNativeDriver: true }),
    ]).start(() => {
      cb && cb();
    });
  };

  const label = biometricLabel(types); // "Face ID" / "Touch ID" / "Fingerprint" / "Biometrics"
  const isFace = label.toLowerCase().includes('face');
  const iconName = isFace ? 'face-recognition' : 'fingerprint';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={() => close(onDismiss)}
    >
      <Animated.View style={[styles.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close(onDismiss)} />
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

        {/* Icon — soft green tile with the biometric glyph */}
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name={iconName} size={26} color={colors.green} />
        </View>

        <Text style={styles.title}>Sign in faster</Text>
        <Text style={styles.body}>
          {`Use ${label} to unlock UniPurse next time — no PIN to type.`}
        </Text>

        {/* Primary CTA — "Enable Face ID" / "Enable Fingerprint" */}
        <Pressable
          onPress={() => close(onEnable)}
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
        >
          <MaterialCommunityIcons name={iconName} size={18} color={colors.onGreen} />
          <Text style={styles.primaryText}>{`Enable ${label}`}</Text>
        </Pressable>

        {/* Subtle secondary — comes back on the next tick */}
        <Pressable
          onPress={() => close(onDismiss)}
          style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.secondaryText}>Not now</Text>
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
    backgroundColor: colors.greenSub,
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

  /* Buttons */
  primaryBtn: {
    marginTop: 20,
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
