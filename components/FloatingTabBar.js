// components/FloatingTabBar.js
//
// Custom tab bar for the material-top-tabs navigator. Sits anchored to the
// bottom edge of the screen with rounded top corners and a soft upward shadow.
// Each tab swaps between two PNGs (active / inactive); active PNGs include
// the label baked in, inactive are icon-only. The active tab also gets a
// soft green chip background as a brand cue.

import { View, Image, Pressable, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';

// Tab icons — one PNG per state, named consistently.
// Active PNGs include the label baked in; inactive are icon-only.
const ICONS = {
  Home:     { active: require('../assets/icons/tab-home-active.png'),     inactive: require('../assets/icons/tab-home-inactive.png') },
  Circles:  { active: require('../assets/icons/tab-circles-active.png'),  inactive: require('../assets/icons/tab-circles-inactive.png') },
  Activity: { active: require('../assets/icons/tab-activity-active.png'), inactive: require('../assets/icons/tab-activity-inactive.png') },
  Profile:  { active: require('../assets/icons/tab-profile-active.png'),  inactive: require('../assets/icons/tab-profile-inactive.png') },
};

export default function FloatingTabBar({ state, descriptors, navigation, position }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  // Bottom safe-area inset is absorbed as internal padding so the bar bleeds
  // to the screen edge but content stays clear of the home indicator.
  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <View pointerEvents="box-none" style={styles.wrapper}>
      <View style={[styles.pill, { paddingBottom: 8 + bottomPadding, backgroundColor: colors.surface }]}>
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isActive = state.index === index;
            const iconSet = ICONS[route.name];

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isActive && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isActive ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                onPress={onPress}
                hitSlop={6}
                style={[styles.tab, isActive && styles.tabActive]}
              >
                {iconSet ? (
                  <Image
                    source={isActive ? iconSet.active : iconSet.inactive}
                    style={isActive ? styles.iconActive : styles.iconInactive}
                    resizeMode="contain"
                  />
                ) : null}
              </Pressable>
            );
          })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Absolute wrapper — anchored to the bottom and side edges.
  // pointerEvents='box-none' so taps outside the pill fall through.
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    // Negative shadow (top edge) — placed here so it casts upward against
    // the scrolling content, not down off the screen.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: Platform.OS === 'android' ? 5 : 0,
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 10,
    // paddingBottom is set inline based on safe-area inset.
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },

  // Inactive tab — icon only.
  tab: {
    flex: 1,
    height: 62,
    borderRadius: 999,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Active tab — soft green chip behind the icon+label PNG.
  tabActive: {
    flex: 1.2,
    backgroundColor: 'rgba(116,255,94,0.18)',
    paddingHorizontal: 10,
  },

  // Inactive PNGs are 195×108 (≈1.81:1). Fixed width, resizeMode='contain'
  // handles the aspect ratio so they don't get squished.
  iconInactive: {
    width: 64,
    height: 56,
  },

  // Active PNGs are 195×129 (≈1.51:1) — slightly taller because they
  // include the baked-in label.
  iconActive: {
    width: 60,
    height: 46,
  },
});