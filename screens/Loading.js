import { useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

const LOADING_DURATION = 2500; // ms before going to the success screen

export default function LoadingScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Continuously spin the ring
    Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Pretend the backend is creating the account, then move on
    const timer = setTimeout(() => {
      navigation.replace('AccountCreated');
    }, LOADING_DURATION);

    return () => clearTimeout(timer);
  }, []);

  // Map 0→1 onto 0deg→360deg for the rotation transform
  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.spinnerWrap}>
          {/* Static outer ring for depth */}
          <View style={styles.outerRing} />
          {/* The actual spinning ring */}
          <Animated.View
            style={[styles.spinnerRing, { transform: [{ rotate: spin }] }]}
          />
        </View>

        <Text style={styles.title}>Setting up your account…</Text>
        <Text style={styles.subtitle}>This will only take a moment</Text>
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
    paddingHorizontal: 24,
  },
  spinnerWrap: {
    width: 130,
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 36,
  },
  outerRing: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 1,
    borderColor: colors.greenSub,
  },
  spinnerRing: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 6,
    // Most of the ring is light green; one quarter is the dark green that spins
    borderColor: colors.greenSub,
    borderTopColor: colors.green,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
  },
});
