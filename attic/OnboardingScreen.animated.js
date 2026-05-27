// ⚠️ PARKED FOR LATER — DO NOT IMPORT
//
// This is the animated version of the Onboarding screen with the orbital design.
// Uses react-native-reanimated which is not currently installed.
//
// To re-enable, see attic/Splash.js for the full rehydration steps.
// ────────────────────────────────────────────────────────────────────────────

import { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
  withRepeat,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import PrimaryButton from '../components/PrimaryButton';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

const ORBIT_SIZE = 300;
const OUTER_R = 130;
const INNER_R = 90;
const AVATAR_SIZE = 52;
const SHIELD_SIZE = 78;

const MEMBERS = [
  { id: 'OA', angle: -90,  r: OUTER_R,      bg: '#74ff5e', textColor: '#0f1011' },
  { id: 'FK', angle: -30,  r: OUTER_R,      bg: '#f59e0b', textColor: '#ffffff' },
  { id: 'CT', angle: 35,   r: OUTER_R,      bg: '#3b82f6', textColor: '#ffffff' },
  { id: 'EM', angle: 92,   r: OUTER_R - 8,  bg: '#fef3c7', textColor: '#0f1011' },
  { id: '+8', angle: 180,  r: OUTER_R + 8,  bg: '#ffffff', textColor: '#0f1011' },
];

function polarToXY(angleDeg, radius) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(rad) * radius, y: Math.sin(rad) * radius };
}

function OrbitAvatar({ member, delay, bobOffset }) {
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);
  const bobY = useSharedValue(0);

  useEffect(() => {
    scale.value = withDelay(delay, withSpring(1, { damping: 11, stiffness: 130 }));
    opacity.value = withDelay(delay, withTiming(1, { duration: 400 }));
    bobY.value = withDelay(
      delay + 600,
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 1500 + bobOffset * 120, easing: Easing.inOut(Easing.quad) }),
          withTiming(4, { duration: 1500 + bobOffset * 120, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        true
      )
    );
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: bobY.value }],
    opacity: opacity.value,
  }));

  const { x, y } = polarToXY(member.angle, member.r);
  const leftPos = ORBIT_SIZE / 2 + x - AVATAR_SIZE / 2;
  const topPos = ORBIT_SIZE / 2 + y - AVATAR_SIZE / 2;

  return (
    <Animated.View
      style={[
        styles.avatar,
        {
          backgroundColor: member.bg,
          left: leftPos,
          top: topPos,
          borderColor: member.bg === '#ffffff' ? '#e0e0e0' : 'transparent',
          borderWidth: member.bg === '#ffffff' ? 1 : 0,
        },
        animStyle,
      ]}
    >
      <Text style={[styles.avatarText, { color: member.textColor }]}>{member.id}</Text>
    </Animated.View>
  );
}

export default function OnboardingScreen({ navigation }) {
  const outerCircleScale = useSharedValue(0.85);
  const outerCircleOpacity = useSharedValue(0);
  const innerCircleScale = useSharedValue(0.85);
  const innerCircleOpacity = useSharedValue(0);
  const shieldScale = useSharedValue(0);
  const shieldRotate = useSharedValue(-12);
  const shieldGlow = useSharedValue(0.85);
  const titleY = useSharedValue(20);
  const titleOpacity = useSharedValue(0);
  const subtitleOpacity = useSharedValue(0);
  const buttonsY = useSharedValue(24);
  const buttonsOpacity = useSharedValue(0);

  useEffect(() => {
    outerCircleOpacity.value = withTiming(1, { duration: 700 });
    outerCircleScale.value = withSpring(1, { damping: 14, stiffness: 80 });
    innerCircleOpacity.value = withDelay(180, withTiming(1, { duration: 700 }));
    innerCircleScale.value = withDelay(180, withSpring(1, { damping: 14, stiffness: 80 }));
    shieldScale.value = withDelay(350, withSpring(1, { damping: 10, stiffness: 140 }));
    shieldRotate.value = withDelay(350, withSpring(0, { damping: 12, stiffness: 100 }));
    shieldGlow.value = withDelay(
      1500,
      withRepeat(
        withSequence(
          withTiming(1.15, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.95, { duration: 1800, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        true
      )
    );
    titleOpacity.value = withDelay(1300, withTiming(1, { duration: 600 }));
    titleY.value = withDelay(1300, withSpring(0, { damping: 14, stiffness: 100 }));
    subtitleOpacity.value = withDelay(1600, withTiming(1, { duration: 600 }));
    buttonsOpacity.value = withDelay(1900, withTiming(1, { duration: 500 }));
    buttonsY.value = withDelay(1900, withSpring(0, { damping: 14, stiffness: 100 }));
  }, []);

  const outerCircleStyle = useAnimatedStyle(() => ({
    opacity: outerCircleOpacity.value,
    transform: [{ scale: outerCircleScale.value }],
  }));
  const innerCircleStyle = useAnimatedStyle(() => ({
    opacity: innerCircleOpacity.value,
    transform: [{ scale: innerCircleScale.value }],
  }));
  const shieldStyle = useAnimatedStyle(() => ({
    transform: [{ scale: shieldScale.value }, { rotate: `${shieldRotate.value}deg` }],
  }));
  const shieldGlowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: shieldGlow.value }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleY.value }],
  }));
  const subtitleStyle = useAnimatedStyle(() => ({ opacity: subtitleOpacity.value }));
  const buttonsStyle = useAnimatedStyle(() => ({
    opacity: buttonsOpacity.value,
    transform: [{ translateY: buttonsY.value }],
  }));

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.heroSection}>
        <View style={styles.orbitContainer}>
          <Animated.View style={[styles.outerCircle, outerCircleStyle]} />
          <Animated.View style={[styles.innerCircle, innerCircleStyle]} />
          <Animated.View style={[styles.shieldHalo, shieldGlowStyle]} />
          <Animated.View style={[styles.shield, shieldStyle]}>
            <Feather name="shield" size={32} color={colors.ink} />
          </Animated.View>
          {MEMBERS.map((m, idx) => (
            <OrbitAvatar key={m.id} member={m} delay={650 + idx * 130} bobOffset={idx} />
          ))}
        </View>
      </View>

      <View style={styles.textBlock}>
        <Animated.Text style={[styles.title, titleStyle]}>
          Run your Ajo with{'\n'}zero drama
        </Animated.Text>
        <Animated.Text style={[styles.subtitle, subtitleStyle]}>
          Create or join a savings group. Contributions are automatic. Payouts are guaranteed.
        </Animated.Text>
      </View>

      <Animated.View style={[styles.bottomBlock, buttonsStyle]}>
        <PrimaryButton
          label="Get Started"
          onPress={() => navigation.navigate('TwoLayerProtection')}
        />
        <TouchableOpacity
          style={styles.loginLink}
          onPress={() => navigation.navigate('Login')}
          activeOpacity={0.7}
        >
          <Text style={styles.loginText}>
            Already have an account? <Text style={styles.loginAccent}>Log in</Text>
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  heroSection: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 12 },
  orbitContainer: { width: ORBIT_SIZE, height: ORBIT_SIZE, alignItems: 'center', justifyContent: 'center' },
  outerCircle: {
    position: 'absolute',
    width: OUTER_R * 2,
    height: OUTER_R * 2,
    borderRadius: OUTER_R,
    borderWidth: 1.5,
    borderColor: '#d9d9d9',
    borderStyle: 'dashed',
  },
  innerCircle: {
    position: 'absolute',
    width: INNER_R * 2,
    height: INNER_R * 2,
    borderRadius: INNER_R,
    borderWidth: 1.5,
    borderColor: '#e8e8e8',
    borderStyle: 'dashed',
  },
  shieldHalo: {
    position: 'absolute',
    width: SHIELD_SIZE + 30,
    height: SHIELD_SIZE + 30,
    borderRadius: (SHIELD_SIZE + 30) / 2,
    backgroundColor: colors.green || '#74ff5e',
    opacity: 0.2,
  },
  shield: {
    width: SHIELD_SIZE,
    height: SHIELD_SIZE,
    borderRadius: SHIELD_SIZE / 2,
    backgroundColor: colors.green || '#74ff5e',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.green || '#74ff5e',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 10,
  },
  avatar: {
    position: 'absolute',
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 14 },
  textBlock: { paddingHorizontal: 24, paddingBottom: 28, alignItems: 'center' },
  title: {
    fontFamily: fonts.heading,
    fontSize: 32,
    color: colors.ink,
    letterSpacing: -1,
    textAlign: 'center',
    lineHeight: 38,
    marginBottom: 12,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  bottomBlock: { paddingHorizontal: 24, paddingBottom: 32 },
  loginLink: { marginTop: 16, alignSelf: 'center' },
  loginText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
  loginAccent: { fontFamily: fonts.bodySemiBold, color: colors.green || '#74ff5e' },
});