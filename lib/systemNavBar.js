// lib/systemNavBar.js
//
// Themes the Android system navigation bar for edge-to-edge.
//
// Under edge-to-edge the system bars are TRANSPARENT and our app background
// draws behind them, so there is no nav-bar background to set — NavigationBar
// .setBackgroundColorAsync is a no-op that only logs the "not supported with
// edge-to-edge enabled" warning, so it's removed. The BUTTON (icon) style IS
// still supported, and that's all we need: light icons on dark, dark on light.
//
// expo-navigation-bar is a native module; the call is guarded so a build that
// doesn't yet include it simply no-ops instead of crashing.

import { Platform } from 'react-native';

export async function applySystemNavBar(colors, isDark) {
  if (Platform.OS !== 'android') return;
  try {
    // Dynamic require so a missing module can't break the bundle/runtime.
    const NavigationBar = require('expo-navigation-bar');
    // Light buttons (icons) on dark mode, dark buttons on light mode, so the
    // nav-bar icons stay visible against our background showing through.
    if (NavigationBar.setButtonStyleAsync) {
      await NavigationBar.setButtonStyleAsync(isDark ? 'light' : 'dark').catch(() => {});
    }
  } catch {
    // Module not present in this build yet — nav-bar icons theme after a rebuild.
  }
}
