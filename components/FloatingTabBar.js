// components/FloatingTabBar.js
//
// Custom bottom tab bar that uses your designed PNG frames EXACTLY.
// Each PNG is a complete tab item (icon + label baked in, plus the green
// notch/glow on the active ones). This component:
//   - picks the right PNG per (focused?, theme)
//   - renders each at a fixed WIDTH with its NATURAL aspect ratio, bottom-aligned
//     (so the icon/label cores line up and the active notch rises to the top)
//   - styles the bar per theme (white + hairline in light, dark rounded in dark)
//   - keeps content above the Android nav bar via the safe-area inset
//
// TWO KNOBS to tune the look (these are the only numbers you should ever touch):
const ICON_WIDTH = 77;          // display width of each tab image. Bigger = bigger icons+labels.
const BAR_CONTENT_HEIGHT = 80;  // height of the bar (NOT counting the safe-area inset).

import React from 'react';
import { View, Image, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@react-navigation/native';

// Frame -> tab mapping is already baked into these filenames (Claude Code renamed them).
// active-light / active-dark were identical, so there's one *-active.png per tab.
const ICONS = {
  Home: {
    active:        require('../assets/tabbar/icons/home-active.png'),
    inactiveLight: require('../assets/tabbar/icons/home-inactive-light.png'),
    inactiveDark:  require('../assets/tabbar/icons/home-inactive-dark.png'),
  },
  Circles: {
    active:        require('../assets/tabbar/icons/circles-active.png'),
    inactiveLight: require('../assets/tabbar/icons/circles-inactive-light.png'),
    inactiveDark:  require('../assets/tabbar/icons/circles-inactive-dark.png'),
  },
  Activity: {
    active:        require('../assets/tabbar/icons/activity-active.png'),
    inactiveLight: require('../assets/tabbar/icons/activity-inactive-light.png'),
    inactiveDark:  require('../assets/tabbar/icons/activity-inactive-dark.png'),
  },
  Profile: {
    active:        require('../assets/tabbar/icons/profile-active.png'),
    inactiveLight: require('../assets/tabbar/icons/profile-inactive-light.png'),
    inactiveDark:  require('../assets/tabbar/icons/profile-inactive-dark.png'),
  },
};

// Renders one frame at ICON_WIDTH wide, height derived from its real dimensions
// (this is what keeps the active/taller frames from blowing up).
function TabImage({ source }) {
  const src = Image.resolveAssetSource(source);
  const height = src && src.width ? ICON_WIDTH * (src.height / src.width) : ICON_WIDTH;
  return (
    <Image source={source} style={{ width: ICON_WIDTH, height }} resizeMode="contain" />
  );
}

export default function FloatingTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  // `dark` comes from React Navigation's theme, which your dark-mode setup drives.
  // If the tab bar ever doesn't follow the in-app toggle, swap this line for your
  // app's own theme hook, e.g.  const { dark } = useAppTheme();
  const { dark } = useTheme();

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
        const set = ICONS[route.name];
        if (!set) return null; // ignore any route that isn't one of the 4 tabs

        const focused = state.index === index;
        const source = focused
          ? set.active
          : dark
          ? set.inactiveDark
          : set.inactiveLight;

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
            accessibilityLabel={route.name}
            style={styles.tab}
          >
            <TabImage source={source} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',        // bottom-align: cores line up, active notch rises
    justifyContent: 'space-around',
    width: '100%',
    overflow: 'visible',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});