// lib/systemNavBar.js
//
// Themes the Android system navigation bar to match the app theme.
//
// expo-navigation-bar is a NATIVE module — it only works after the app is
// rebuilt with it included. Every call is guarded so the CURRENT dev build
// (which does not yet contain the native module) does NOT crash: it simply
// no-ops, and the nav bar starts theming after the next build.

import { Platform } from 'react-native';

export async function applySystemNavBar(colors, isDark) {
  if (Platform.OS !== 'android') return;
  try {
    // Dynamic require so a missing module can't break the bundle/runtime.
    const NavigationBar = require('expo-navigation-bar');
    // Light buttons (icons) on dark mode, dark buttons on light mode.
    if (NavigationBar.setButtonStyleAsync) {
      await NavigationBar.setButtonStyleAsync(isDark ? 'light' : 'dark').catch(() => {});
    }
    // Background color of the nav bar follows the theme background.
    if (NavigationBar.setBackgroundColorAsync) {
      await NavigationBar.setBackgroundColorAsync(colors.bg).catch(() => {});
    }
  } catch {
    // Module not present in this build yet — nav bar themes after next rebuild.
  }
}
