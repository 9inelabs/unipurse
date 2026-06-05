import { useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../lib/supabase';
import { lightColors } from '../theme/palettes';

const INTRO_DURATION_MS = 4000;
const INTRO_SOURCE = require('../assets/intro.mp4');

export default function IntroAnimation({ navigation }) {
  // Intro is intentionally LIGHT-ONLY — never themed to dark.
  const colors = lightColors;
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const timerRef = useRef(null);

  // expo-video uses a player hook; configure it to autoplay, muted, no controls.
  const player = useVideoPlayer(INTRO_SOURCE, (p) => {
    p.loop = false;
    p.muted = true;     // intro has no sound; setting muted avoids
                        // any chance of an audio ducking glitch.
    p.play();
  });

  useEffect(() => {
    timerRef.current = setTimeout(async () => {
      // Decide where to go next based on auth AND whether signup actually finished.
      //
      //  • Session + signup complete (PIN set) → PinLogin  (real returning user)
      //  • Session + signup NOT complete        → abandoned mid-signup: sign out,
      //                                            send back to Onboarding (clean slate)
      //  • No session + has seen onboarding      → Login
      //  • No session + first time               → Onboarding (first-time user)
      //
      // Why this matters: a Supabase session is created at OTP verification —
      // long before BVN/NIN/profile/PIN. So "session exists" does NOT mean the
      // user finished signing up. The only reliable "done" signal is a PIN that
      // was set on the final step, which has_completed_signup() checks server-side.
      let nextRoute = 'Onboarding';
      try {
        const { data: { session } } = await supabase.auth.getSession();

        if (session) {
          const { data: complete, error: rpcError } =
            await supabase.rpc('has_completed_signup');

          if (rpcError) {
            // Couldn't confirm completion (e.g. transient network). Fail safe to
            // PinLogin so a genuine returning user isn't bounced out. If they're
            // actually mid-signup, the Sign Up button on PinLogin lets them escape.
            console.error('[IntroAnimation] completion check failed:', rpcError);
            nextRoute = 'PinLogin';
          } else if (complete === true) {
            nextRoute = 'PinLogin';
          } else {
            // Half-finished signup — do NOT strand them on PinLogin.
            await supabase.auth.signOut();
            nextRoute = 'Onboarding';
          }
        } else {
          const seen = await AsyncStorage.getItem('hasSeenOnboarding');
          if (seen === 'true') nextRoute = 'Login';
        }
      } catch (e) {
        console.error('[IntroAnimation] routing decision failed:', e);
      }
      navigation.replace(nextRoute);
    }, INTRO_DURATION_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [navigation]);

  return (
    <View style={styles.root}>
      {/* Force dark status-bar icons — this screen is always light. */}
      <StatusBar style="dark" />
      <VideoView
        style={styles.video}
        player={player}
        contentFit="contain"
        nativeControls={false}
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  video: {
    width: '100%',
    height: '100%',
  },
});
