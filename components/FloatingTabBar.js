// components/FloatingTabBar.js
//
// Custom bottom tab bar. Icons are single-color SVG vector glyphs (no text, no
// glow baked in) — color, the text label, and the active state are all handled
// here in code. The SVGs use fill="currentColor", so passing `color` to each
// imported SVG component tints the whole glyph (via react-native-svg-transformer,
// already wired up in metro.config.js).
//
// One knob to tune:
const ICON_SIZE = 24;           // glyph height in px (width follows each glyph's ratio)
const BAR_CONTENT_HEIGHT = 60;  // bar height NOT counting the safe-area inset

import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@react-navigation/native';
import { fonts } from '../theme/fonts';

// Vector glyphs — imported as components via react-native-svg-transformer.
import HomeIcon from '../assets/tabbar/icons/home.svg';
import CirclesIcon from '../assets/tabbar/icons/circles.svg';
import ActivityIcon from '../assets/tabbar/icons/activity.svg';
import ProfileIcon from '../assets/tabbar/icons/profile.svg';

const ICONS = {
  Home: HomeIcon,
  Circles: CirclesIcon,
  Activity: ActivityIcon,
  Profile: ProfileIcon,
};

export default function FloatingTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  // `dark` comes from React Navigation's theme, which the app's dark-mode setup
  // drives. This keeps the bar in sync with the in-app Light/Dark/System toggle.
  const { dark } = useTheme();

  // Theme-aware active/inactive tints. Neon green on white is too low-contrast,
  // so light mode uses the darker green for the active state.
  const ACTIVE = dark ? '#74ff5e' : '#3aa82a';
  const INACTIVE = dark ? '#6f6f6a' : '#9b9b9b';

  return (
    <View
      style={[
        styles.bar,
        {
          height: BAR_CONTENT_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom, // lift content above the Android nav bar
          backgroundColor: dark ? '#161616' : '#ffffff',
          borderTopLeftRadius: dark ? 24 : 0,
          borderTopRightRadius: dark ? 24 : 0,
          borderTopWidth: dark ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: '#ededed',
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const Icon = ICONS[route.name];
        if (!Icon) return null; // ignore any route that isn't one of the 4 tabs

        const focused = state.index === index;
        const tint = focused ? ACTIVE : INACTIVE;

        // Label: respect an explicit title/tabBarLabel if the navigator sets one,
        // otherwise fall back to the route name (Home / Circles / Activity / Profile).
        const { options } = descriptors[route.key];
        const label = options.tabBarLabel ?? options.title ?? route.name;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={typeof label === 'string' ? label : route.name}
            style={styles.tab}
          >
            <Icon color={tint} width={ICON_SIZE} height={ICON_SIZE} />
            <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    overflow: 'visible',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    letterSpacing: -0.2,
  },
});
