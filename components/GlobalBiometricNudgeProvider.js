// components/GlobalBiometricNudgeProvider.js
//
// Drives the recurring "set up biometrics" nudge. Follows the Toast.js provider
// pattern: a context provider mounted high in the tree that renders a sheet
// (BiometricNudgeSheet) above all screens.
//
// Eligibility gate — ALL must be true to EVER show:
//   (a) authenticated — a Supabase session exists
//   (b) signup complete — has_completed_signup() RPC returns true
//   (c) new user — profiles.created_at is within the last 7 days
//   (d) hasEverSetUpBiometrics() is false
//   (e) isBiometricLoginEnabled() is false
// (a)/(b)/(c) are fetched ONCE when a session becomes active and cached.
// (d)/(e) are RE-CHECKED on every tick and whenever the app returns to the
// foreground, so the moment the user enables biometrics the nudge stops for good.
//
// Timing: first show ~10s after becoming eligible, then every 5 minutes. The
// timer pauses while a sheet is open and while the app is backgrounded
// (AppState). Two sheets never stack.
//
// Lifecycle: tied to auth via onAuthStateChange (+ a getSession check on mount).
// The loop only runs while signed in and is torn down on sign-out.

import {
  createContext, useContext, useEffect, useRef, useState, useCallback,
} from 'react';
import { AppState } from 'react-native';

import { supabase } from '../lib/supabase';
import { hasEverSetUpBiometrics, isBiometricLoginEnabled } from '../lib/biometricAuth';
import BiometricNudgeSheet from './BiometricNudgeSheet';

const FIRST_DELAY_MS = 10_000;       // first nudge ~10s after eligible
const INTERVAL_MS = 300_000;         // then every 5 minutes
const NEW_USER_WINDOW_DAYS = 7;      // "new user" = created within 7 days

const BiometricNudgeContext = createContext({});

export function useBiometricNudge() {
  return useContext(BiometricNudgeContext);
}

export function GlobalBiometricNudgeProvider({ navigationRef, children }) {
  const [visible, setVisible] = useState(false);

  // Refs let the timer/auth/appstate callbacks read live state without stale
  // closures or re-subscribing.
  const visibleRef = useRef(false);       // mirror of `visible`
  const startedRef = useRef(false);       // loop active (session + base eligible)
  const startingRef = useRef(false);      // guard against double-start races
  const baseEligibleRef = useRef(false);  // cached (a)/(b)/(c)
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Permanently stop the loop (e.g. they enabled biometrics, or signed out).
  const stopLoop = useCallback(() => {
    startedRef.current = false;
    clearTimer();
  }, [clearTimer]);

  // One tick: re-check (d)/(e), then either stop (already set up) or show.
  // Does NOT schedule the next tick — the loop is paused while the sheet is
  // open; the next tick is scheduled when the sheet closes.
  const runTick = useCallback(async () => {
    timerRef.current = null;
    if (!startedRef.current) return;
    if (AppState.currentState !== 'active') return; // resume on foreground
    if (visibleRef.current) return;                 // resume on close

    const [ever, enabled] = await Promise.all([
      hasEverSetUpBiometrics(),
      isBiometricLoginEnabled(),
    ]);
    if (ever || enabled) { stopLoop(); return; }    // never show again

    visibleRef.current = true;
    setVisible(true);
  }, [stopLoop]);

  const scheduleNext = useCallback((delay) => {
    clearTimer();
    timerRef.current = setTimeout(() => { runTick(); }, delay);
  }, [clearTimer, runTick]);

  // Fetch the one-time gate facts (a)/(b)/(c). Never throws.
  const computeBaseEligible = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) return false; // (a)

      // (b) signup complete
      const { data: done, error: e1 } = await supabase.rpc('has_completed_signup');
      if (e1 || done !== true) return false;

      // (c) new user — created within the window
      const { data: prof, error: e2 } = await supabase
        .from('profiles')
        .select('created_at')
        .eq('id', userId)
        .single();
      if (e2 || !prof?.created_at) return false;

      const created = new Date(prof.created_at).getTime();
      if (!Number.isFinite(created)) return false;
      const ageDays = (Date.now() - created) / 86_400_000;
      return ageDays >= 0 && ageDays <= NEW_USER_WINDOW_DAYS;
    } catch {
      return false;
    }
  }, []);

  // Secondary / backdrop → just close, then re-arm for the next interval.
  const handleDismiss = useCallback(() => {
    visibleRef.current = false;
    setVisible(false);
    if (startedRef.current && AppState.currentState === 'active') {
      scheduleNext(INTERVAL_MS);
    }
  }, [scheduleNext]);

  // Primary CTA → close, go to the existing enable flow (SecuritySettings
  // confirms the PIN), and keep the loop alive: the next tick re-checks (d)/(e)
  // and will stop the loop itself once biometrics are actually enabled.
  const handleEnable = useCallback(() => {
    visibleRef.current = false;
    setVisible(false);
    if (navigationRef?.isReady?.()) {
      navigationRef.navigate('SecuritySettings');
    }
    if (startedRef.current && AppState.currentState === 'active') {
      scheduleNext(INTERVAL_MS);
    }
  }, [scheduleNext, navigationRef]);

  // Auth + AppState lifecycle. Stable callbacks → effectively mounts once.
  useEffect(() => {
    let mounted = true;

    const startForSession = async () => {
      if (startedRef.current || startingRef.current) return;
      startingRef.current = true;
      const base = await computeBaseEligible();
      startingRef.current = false;
      if (!mounted) return;
      baseEligibleRef.current = base;
      if (base) {
        startedRef.current = true;
        scheduleNext(FIRST_DELAY_MS);
      } else {
        stopLoop();
      }
    };

    const reset = () => {
      stopLoop();
      baseEligibleRef.current = false;
      visibleRef.current = false;
      setVisible(false);
    };

    // Initial check on mount.
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (mounted && data?.session) startForSession();
    })();

    // React to sign-in / sign-out.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        if (!startedRef.current) startForSession();
      } else {
        reset();
      }
    });

    // Pause on background; on foreground re-check (d)/(e) and resume.
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (startedRef.current && baseEligibleRef.current && !visibleRef.current) {
          (async () => {
            const [ever, enabled] = await Promise.all([
              hasEverSetUpBiometrics(),
              isBiometricLoginEnabled(),
            ]);
            if (!mounted) return;
            if (ever || enabled) stopLoop();
            else scheduleNext(FIRST_DELAY_MS);
          })();
        }
      } else {
        clearTimer();
      }
    });

    return () => {
      mounted = false;
      clearTimer();
      authListener?.subscription?.unsubscribe?.();
      appSub?.remove?.();
    };
  }, [computeBaseEligible, scheduleNext, stopLoop, clearTimer]);

  return (
    <BiometricNudgeContext.Provider value={{}}>
      {children}
      <BiometricNudgeSheet
        visible={visible}
        onEnable={handleEnable}
        onDismiss={handleDismiss}
      />
    </BiometricNudgeContext.Provider>
  );
}
