// components/CelebrationSuccess.js
//
// One reusable, classy success screen: an animated check that springs in,
// a tasteful confetti burst in brand colours, a congratulatory headline +
// subtext, and a continue button. Pure-JS (Animated) — no Lottie, no native
// modules, so it runs in the current build without a rebuild.
//
// Usage:
//   <CelebrationSuccess
//     title={'Account created\nSuccessfully'}
//     accent="Family Circle"            // optional green accent line under the title
//     subtitle="Start Saving Now."
//     buttonLabel="Go to Dashboard"
//     onPress={handleContinue}
//   >
//     {/* optional extra content (e.g. a stats card) */}
//   </CelebrationSuccess>

import { useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from './PrimaryButton';

// Brand-led palette: greens + neon accent, with a few amber/blue sprinkles.
// Confetti colors are intentionally literal — they are decorative and stay
// fixed across both themes.
const CONFETTI_COLORS = [
  '#74ff5e', '#74ff5e', '#74ff5e', '#1fbf75', '#3aa82a',
  '#ffb423', '#339dff',
];
const PIECE_COUNT = 26;

// Build the per-piece animation parameters once. Values are deterministic per
// mount (generated in a ref) so re-renders don't reshuffle the burst.
function buildPieces() {
  const pieces = [];
  for (let i = 0; i < PIECE_COUNT; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    pieces.push({
      key: i,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 6 + Math.round(Math.random() * 6),     // 6–12 px
      round: Math.random() > 0.5,                   // mix dots + squares
      dx: dir * (30 + Math.random() * 150),         // horizontal spread
      pop: 40 + Math.random() * 120,                // initial upward pop
      fall: 280 + Math.random() * 260,              // final fall distance
      spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 540),
      delay: Math.round(Math.random() * 240),
      duration: 1500 + Math.round(Math.random() * 700),
    });
  }
  return pieces;
}

function ConfettiPiece({ piece, driver }) {
  const translateY = driver.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, -piece.pop, piece.fall],
  });
  const translateX = driver.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, piece.dx * 0.35, piece.dx],
  });
  const rotate = driver.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', `${piece.spin}deg`],
  });
  const opacity = driver.interpolate({
    inputRange: [0, 0.1, 0.8, 1],
    outputRange: [0, 1, 1, 0],
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: piece.size,
        height: piece.size,
        borderRadius: piece.round ? piece.size / 2 : 2,
        backgroundColor: piece.color,
        opacity,
        transform: [{ translateY }, { translateX }, { rotate }],
      }}
    />
  );
}

function ConfettiBurst() {
  const pieces = useRef(buildPieces()).current;
  // One Animated.Value per piece so each can carry its own delay/duration.
  const drivers = useRef(pieces.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const anims = pieces.map((p, i) =>
      Animated.timing(drivers[i], {
        toValue: 1,
        duration: p.duration,
        delay: p.delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      })
    );
    Animated.parallel(anims).start();
  }, [pieces, drivers]);

  return (
    <View pointerEvents="none" style={styles.confettiOrigin}>
      {pieces.map((p, i) => (
        <ConfettiPiece key={p.key} piece={p} driver={drivers[i]} />
      ))}
    </View>
  );
}

// styles is a module-level constant for layout-only values that don't
// reference colors — avoids re-creating it on every render.
const styles = StyleSheet.create({
  confettiOrigin: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBlock: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
  },
  ringOuter: { width: 180, height: 180, borderRadius: 90 },
  ringMid: { width: 150, height: 150, borderRadius: 75 },
  checkCircle: {
    width: 116,
    height: 116,
    borderRadius: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  childrenWrap: { width: '100%', marginTop: 22 },
  buttonWrap: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
});

export default function CelebrationSuccess({
  title,
  accent,
  subtitle,
  buttonLabel = 'Continue',
  onPress,
  children,
}) {
  const { colors } = useTheme();
  const dynStyles = useMemo(() => makeStyles(colors), [colors]);

  // Check springs in with a subtle overshoot; rings fade/scale in behind it.
  const scale = useRef(new Animated.Value(0)).current;
  const ringOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();
    Animated.timing(ringOpacity, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [scale, ringOpacity]);

  return (
    <SafeAreaView style={dynStyles.container} edges={['top', 'bottom']}>
      <View style={dynStyles.content}>
        <View style={styles.heroBlock}>
          {/* Confetti bursts from behind the check */}
          <ConfettiBurst />

          {/* Concentric rings + animated check */}
          <Animated.View style={[dynStyles.ring, styles.ringOuter, { opacity: Animated.multiply(ringOpacity, 0.25) }]} />
          <Animated.View style={[dynStyles.ring, styles.ringMid, { opacity: Animated.multiply(ringOpacity, 0.5) }]} />
          <Animated.View style={[dynStyles.checkCircle, styles.checkCircle, { transform: [{ scale }] }]}>
            <Feather name="check" size={52} color={colors.onGreen} />
          </Animated.View>
        </View>

        <Text style={dynStyles.title}>{title}</Text>
        {accent ? <Text style={dynStyles.accent}>{accent}</Text> : null}
        {subtitle ? <Text style={dynStyles.subtitle}>{subtitle}</Text> : null}

        {children ? <View style={styles.childrenWrap}>{children}</View> : null}
      </View>

      <View style={styles.buttonWrap}>
        <PrimaryButton label={buttonLabel} onPress={onPress} />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  ring: {
    position: 'absolute',
    borderColor: colors.greenD,
    borderWidth: 1,
  },
  checkCircle: {
    backgroundColor: colors.green,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 27,
    color: colors.ink,
    letterSpacing: -0.9,
    textAlign: 'center',
    lineHeight: 33,
  },
  accent: {
    marginTop: 2,
    fontFamily: fonts.heading,
    fontSize: 27,
    color: colors.green,
    letterSpacing: -0.9,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 12,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
});
