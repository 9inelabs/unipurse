import { useEffect, useMemo } from 'react';
import { View, StyleSheet, StatusBar } from 'react-native';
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
import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

export default function Splash({ navigation }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const logoScale = useSharedValue(0.6);
  const logoOpacity = useSharedValue(0);
  const wordmarkOpacity = useSharedValue(0);
  const wordmarkY = useSharedValue(16);
  const glowScale = useSharedValue(0.85);
  const glowOpacity = useSharedValue(0);
  const ringScale = useSharedValue(0.7);
  const ringOpacity = useSharedValue(0);

  useEffect(() => {
    // Outer ring — sweeps in first
    ringOpacity.value = withTiming(1, { duration: 700 });
    ringScale.value = withSpring(1, { mass: 1, damping: 16, stiffness: 80 });

    // Logo — scales up with spring physics
    logoOpacity.value = withDelay(150, withTiming(1, { duration: 500 }));
    logoScale.value = withDelay(
      150,
      withSpring(1, { mass: 1, damping: 12, stiffness: 90 })
    );

    // Glow pulse — continuous, starts after logo settles
    glowOpacity.value = withDelay(400, withTiming(0.35, { duration: 700 }));
    glowScale.value = withDelay(
      400,
      withRepeat(
        withSequence(
          withTiming(1.15, {
            duration: 1400,
            easing: Easing.inOut(Easing.quad),
          }),
          withTiming(0.95, {
            duration: 1400,
            easing: Easing.inOut(Easing.quad),
          })
        ),
        -1,
        false
      )
    );

    // Wordmark slides up + fades in
    wordmarkOpacity.value = withDelay(600, withTiming(1, { duration: 600 }));
    wordmarkY.value = withDelay(
      600,
      withSpring(0, { damping: 14, stiffness: 100 })
    );

    // Route after 2.4s
    const timer = setTimeout(async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        navigation.replace(session ? 'PinLogin' : 'Onboarding');
      } catch (e) {
        // Fall back to onboarding if session check fails
        navigation.replace('Onboarding');
      }
    }, 2400);

    return () => clearTimeout(timer);
  }, []);

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }],
    opacity: logoOpacity.value,
  }));

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: glowScale.value }],
    opacity: glowOpacity.value,
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.value,
    transform: [{ translateY: wordmarkY.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  return (
    <View style={styles.container}>
      {/* Edge-to-edge: bar is transparent over our background — set icon style
          only; `backgroundColor` is unsupported and would warn. */}
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.center}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View style={[styles.glow, glowStyle]} />
        <Animated.Image
          source={require('../assets/logo.png')}
          style={[styles.logo, logoStyle]}
        />
      </View>
      <Animated.Text style={[styles.wordmark, wordmarkStyle]}>
        UniPurse
      </Animated.Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 240,
    height: 240,
  },
  ring: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 1.5,
    borderColor: colors.green,
    borderStyle: 'dashed',
    opacity: 0.4,
  },
  glow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.green,
  },
  logo: {
    width: 96,
    height: 96,
    resizeMode: 'contain',
  },
  wordmark: {
    position: 'absolute',
    bottom: '38%',
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.5,
  },
});
