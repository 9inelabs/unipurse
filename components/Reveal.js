import Animated, { Easing, FadeInUp } from 'react-native-reanimated';

// Stagger step between sections, in ms. Section index 0 starts almost
// immediately; each following index is delayed another STEP ms so a screen
// reveals top-to-bottom instead of popping in all at once.
const STEP = 70;
const BASE_DELAY = 40;

/**
 * Wrap a screen section to have it fade + slide up into place on mount,
 * staggered by `index` relative to its siblings.
 *
 * Usage:
 *   <Reveal index={0}><Header /></Reveal>
 *   <Reveal index={1}><HeroCard /></Reveal>
 *   <Reveal index={2}><CirclesSection /></Reveal>
 */
export default function Reveal({ index = 0, style, children }) {
  return (
    <Animated.View
      style={style}
      entering={FadeInUp.duration(420)
        .delay(BASE_DELAY + index * STEP)
        .easing(Easing.out(Easing.cubic))}
    >
      {children}
    </Animated.View>
  );
}
