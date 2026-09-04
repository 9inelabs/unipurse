import { useRef, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import LottieView from 'lottie-react-native';

import { lightColors } from '../theme/palettes';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

export default function Onboarding({ navigation }) {
  // Onboarding is intentionally LIGHT-ONLY — never themed to dark.
  const colors = lightColors;
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Scale the hero to the device's actual screen height instead of a fixed
  // 500dp — on a shorter/lower-res phone a fixed box ate a much bigger share
  // of the screen and clipped the Lottie, cramping the copy+CTA below it.
  const { height: screenHeight } = useWindowDimensions();
  const heroHeight = Math.min(Math.max(screenHeight * 0.52, 320), 580);

  const animationRef = useRef(null);

  // Kick off the loop when the screen mounts. autoPlay handles most cases,
  // but explicitly playing on mount avoids the rare "started paused" glitch
  // some Android devices show.
  useEffect(() => {
    animationRef.current?.play();
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Force dark status-bar icons — this screen is always light. */}
      <StatusBar style="dark" />
      <View style={styles.content}>
        {/* Animated hero */}
        <Reveal index={0}>
          <View style={[styles.heroWrap, { height: heroHeight }]}>
            <LottieView
              ref={animationRef}
              source={require('../assets/onboarding-hero.json')}
              autoPlay
              loop
              resizeMode="contain"
              style={styles.lottie}
            />
          </View>
        </Reveal>

        {/* Copy */}
        <Reveal index={1}>
          <Text style={styles.title}>Run your Ajo with{'\n'}zero drama</Text>
          <Text style={styles.subtitle}>
            Create or join a savings group. Contributions are automatic. Payouts are guaranteed.
          </Text>
        </Reveal>

        <View style={{ flex: 1 }} />

        {/* CTA */}
        <Pressable
          onPress={() => navigation.navigate('OurPromise')}
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
        >
          <Text style={styles.ctaText}>Get Started</Text>
        </Pressable>

        <Pressable onPress={() => navigation.navigate('Login')} hitSlop={8} style={styles.loginRow}>
          <Text style={styles.loginText}>
            Already have an account? <Text style={styles.loginLink}>Log in</Text>
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 28, paddingTop: 20 },

  heroWrap: {
    // height is set responsively per-device (see heroHeight above)
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  lottie: { width: '150%', height: '150%' },

  title: {
    marginTop: 8, fontFamily: fonts.heading, fontSize: 30, color: colors.ink,
    textAlign: 'center', lineHeight: 38, letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 10, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink2,
    textAlign: 'center', lineHeight: 23, paddingHorizontal: 6,
  },

  cta: {
    height: 56, borderRadius: 18, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  loginRow: { alignItems: 'center', paddingVertical: 16 },
  loginText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
  loginLink: { fontFamily: fonts.bodyBold, color: colors.posText },
});
