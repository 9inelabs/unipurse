import { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Shimmer placeholder. Renders a rounded gray rectangle with a soft white
 * gradient that sweeps left-to-right on loop. Drop it wherever the final
 * data will eventually go, sized to match.
 *
 * Usage:
 *   <Skeleton width={120} height={16} />
 *   <Skeleton width="100%" height={45} borderRadius={12} />
 *   <Skeleton style={{ width: 36, height: 36, borderRadius: 18 }} />
 */
export default function Skeleton({
  width,
  height,
  borderRadius = 8,
  style,
}) {
  const { isDark } = useTheme();
  // Single shared Animated.Value so the sweep loops smoothly.
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  // Translate the gradient overlay from off-left to off-right
  const translateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-200, 400],
  });

  // Dark mode loads in a darker grey; the sweep is a subtle light glint
  // instead of the bright white used on the light theme.
  const baseColor = isDark ? '#26261f' : '#e5e7eb';
  const sweep = isDark
    ? ['rgba(255,255,255,0)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0)']
    : ['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)'];

  return (
    <View
      style={[
        styles.base,
        { width, height, borderRadius, backgroundColor: baseColor },
        style,
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          { transform: [{ translateX }] },
        ]}
      >
        <LinearGradient
          colors={sweep}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});