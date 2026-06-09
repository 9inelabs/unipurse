// lib/push.js
//
// Device push notifications via expo-notifications.
//
// Flow:
//   1. On a physical device, request notification permission.
//   2. Get the Expo push token (needs the EAS projectId).
//   3. Save it to the `push_tokens` table for the signed-in user. The admin
//      dashboard's send-broadcast Edge Function reads this table to deliver
//      broadcasts as device push notifications — even when the app is closed.
//
// This is independent of the in-app notification center (NotificationsScreen),
// which keeps reading the `notifications` table as before.
//
// push_tokens columns (verified against the live DB):
//   id, user_id, expo_push_token, platform, created_at, updated_at

import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { supabase } from './supabase';

const ANDROID_CHANNEL_ID = 'default';

// Foreground presentation: show the banner/list + play a sound even when the
// app is open, so broadcasts aren't silently swallowed while in use.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Default',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#74FF5E',
  });
}

// Requests permission + returns the Expo push token string, or null when it
// can't be obtained (simulator, permission denied, missing projectId, error).
// Never throws — push is best-effort and must not block app startup.
export async function registerForPushNotificationsAsync() {
  if (!Device.isDevice) {
    console.log('[push] not a physical device — skipping push registration');
    return null;
  }

  await ensureAndroidChannel();

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    console.log('[push] notification permission not granted');
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    console.log('[push] missing EAS projectId — cannot get Expo push token');
    return null;
  }

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    return token;
  } catch (e) {
    console.error('[push] getExpoPushTokenAsync failed:', e);
    return null;
  }
}

// Persist the token for the user. We don't assume the table's unique
// constraint: look up an existing row for (user_id, token) and update it,
// otherwise insert. A changed token simply inserts a new row, so multiple
// devices per user are preserved (the dashboard sends to all of them).
async function saveToken(userId, token) {
  if (!userId || !token) return;
  const platform = Platform.OS;
  try {
    const { data: existing, error: selErr } = await supabase
      .from('push_tokens')
      .select('id')
      .eq('user_id', userId)
      .eq('expo_push_token', token)
      .maybeSingle();
    if (selErr) throw selErr;

    if (existing?.id) {
      await supabase
        .from('push_tokens')
        .update({ platform, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
    } else {
      await supabase
        .from('push_tokens')
        .insert({ user_id: userId, expo_push_token: token, platform });
    }
  } catch (e) {
    // Fail-safe: a token save failure must never break the app.
    console.error('[push] saveToken failed:', e);
  }
}

// Hook: registers the token for the current user (and again on auth changes),
// and wires the tap-response listener to route into the app.
//   - navigationRef: a @react-navigation container ref used to navigate when a
//     notification is tapped.
export function usePushNotifications(navigationRef) {
  const responseListener = useRef(null);

  useEffect(() => {
    let mounted = true;

    // Create the Android channel at startup — independent of permission or token
    // registration — so the FIRST incoming push already lands on a HIGH-importance
    // channel and shows a heads-up banner. Android 8+ silently suppresses heads-up
    // banners without one. Best-effort; never blocks startup.
    ensureAndroidChannel();

    const registerForUser = async (userId) => {
      const token = await registerForPushNotificationsAsync();
      if (mounted && token && userId) await saveToken(userId, token);
    };

    // Register for the already-signed-in user on launch...
    supabase.auth.getUser().then(({ data }) => {
      if (mounted && data?.user) registerForUser(data.user.id);
    });

    // ...and whenever auth state changes (e.g. after login).
    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) registerForUser(session.user.id);
    });

    // Tapping a notification opens the in-app notification center, or a
    // deeplink target if the payload carries one (data.screen / data.target_screen).
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response?.notification?.request?.content?.data || {};
        const target = data.screen || data.target_screen;
        if (!navigationRef?.isReady?.()) return;
        if (target) navigationRef.navigate(target, data.params || {});
        else navigationRef.navigate('Notifications');
      }
    );

    return () => {
      mounted = false;
      authSub?.subscription?.unsubscribe?.();
      responseListener.current?.remove?.();
    };
  }, [navigationRef]);
}
