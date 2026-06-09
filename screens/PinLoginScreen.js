import { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { useProfile } from '../lib/useProfile';
import PremiumAlert from '../components/PremiumAlert';
import {
  getBiometricCapability,
  biometricLabel,
  isBiometricLoginEnabled,
  unlockStoredPin,
  clearBiometricLogin,
} from '../lib/biometricAuth';

const PIN_LENGTH = 4;

// Brute-force hardening: after 3 wrong PINs, lock entry for an escalating
// cooldown. Persisted so closing the app can't reset the lock.
const LOCK_FAILS_KEY = 'pinlock_fails';
const LOCK_UNTIL_KEY = 'pinlock_until';
const LOCK_THRESHOLD = 3;
// cooldown for fail #3,4,5,6,7+ (seconds)
const COOLDOWN_STEPS = [30, 60, 120, 300, 600];
function cooldownMsFor(failCount) {
  const idx = Math.min(Math.max(failCount - LOCK_THRESHOLD, 0), COOLDOWN_STEPS.length - 1);
  return COOLDOWN_STEPS[idx] * 1000;
}
function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

// Short phone format: "+234 801 234 3346" → "234 ••• 3346"
function shortMaskPhone(phone) {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, ''); // all numeric
  if (digits.length < 7) return phone;
  const last4 = digits.slice(-4);
  const first3 = digits.startsWith('234') ? '234' : digits.slice(0, 3);
  return `${first3} ••• ${last4}`;
}

function relativeLastSignIn(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today - that) / 86400000);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return `Last Sign-In · TODAY, ${time}`;
  if (diffDays === 1) return `Last Sign-In · YESTERDAY, ${time}`;
  return `Last Sign-In · ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase()}, ${time}`;
}

export default function PinLoginScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();

  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [signUpVisible, setSignUpVisible] = useState(false);
  const [failCount, setFailCount] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const [nowTs, setNowTs] = useState(Date.now());
  const { profile } = useProfile();

  // Biometric login (convenience layer over the PIN).
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioName, setBioName] = useState('Biometrics');
  const [bioBusy, setBioBusy] = useState(false);
  const autoTriedRef = useRef(false); // auto-trigger biometric at most once per mount

  const lockRemaining = lockUntil - nowTs;
  const locked = lockRemaining > 0;

  // Load any persisted lock state on mount.
  useEffect(() => {
    (async () => {
      try {
        const [[, fails], [, until]] = await AsyncStorage.multiGet([LOCK_FAILS_KEY, LOCK_UNTIL_KEY]);
        if (fails) setFailCount(parseInt(fails, 10) || 0);
        if (until) setLockUntil(parseInt(until, 10) || 0);
      } catch {}
    })();
  }, []);

  // Tick once a second while locked so the countdown updates and clears itself.
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [locked]);

  // Animation driver: 0 = resting (CTA visible), 1 = active (keypad visible)
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: keypadOpen ? 1 : 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [keypadOpen, reveal]);

  // Auto-submit when 4 digits entered
  useEffect(() => {
    if (pin.length === PIN_LENGTH && !isLoading) {
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  // Detect biometric login, then auto-trigger it once on mount (unless locked).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [enabled, cap, untilRaw] = await Promise.all([
        isBiometricLoginEnabled(),
        getBiometricCapability(),
        AsyncStorage.getItem(LOCK_UNTIL_KEY),
      ]);
      if (cancelled) return;
      const usable = enabled && cap.available;
      setBioEnabled(usable);
      setBioName(biometricLabel(cap.types));
      const lockedNow = (parseInt(untilRaw, 10) || 0) > Date.now();
      if (usable && !autoTriedRef.current && !lockedNow && !keypadOpen) {
        autoTriedRef.current = true;
        runBiometricUnlock();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenKeypad = () => {
    if (!keypadOpen) setKeypadOpen(true);
  };

  const handleNumberPress = (digit) => {
    if (pin.length >= PIN_LENGTH || isLoading || locked) return;
    setPin((prev) => prev + digit);
    if (error) setError(null);
  };

  const handleBackspace = () => {
    if (isLoading) return;
    setPin((prev) => prev.slice(0, -1));
    if (error) setError(null);
  };

  const clearLock = async () => {
    setFailCount(0);
    setLockUntil(0);
    try { await AsyncStorage.multiRemove([LOCK_FAILS_KEY, LOCK_UNTIL_KEY]); } catch {}
  };

  const registerFailure = async () => {
    const nextFails = failCount + 1;
    setFailCount(nextFails);
    let until = 0;
    if (nextFails >= LOCK_THRESHOLD) {
      until = Date.now() + cooldownMsFor(nextFails);
      setLockUntil(until);
      setNowTs(Date.now());
    }
    try {
      await AsyncStorage.multiSet([
        [LOCK_FAILS_KEY, String(nextFails)],
        [LOCK_UNTIL_KEY, String(until)],
      ]);
    } catch {}
    return nextFails;
  };

  // Shared verification path for BOTH the keypad and biometric unlock: the
  // biometric route simply retrieves the stored PIN and submits it here, so it
  // is never a replacement for verify_pin — just a faster way to supply the PIN.
  const submitPin = async (pinValue, fromBiometric = false) => {
    if (locked || isLoading) return;
    setError(null);
    setIsLoading(true);

    const { data, error: rpcError } = await supabase.rpc('verify_pin', {
      p_pin: pinValue,
    });

    setIsLoading(false);

    if (rpcError) {
      setError('Something went wrong. Please try again.');
      setPin('');
      return;
    }

    if (data === true) {
      await clearLock();
      // DEV ONLY — temporary access-token dump for manual testing. REMOVE BEFORE SHIP.
      if (__DEV__) {
        console.log('ACCESS_TOKEN', (await supabase.auth.getSession()).data.session?.access_token);
      }
      navigation.reset({
        index: 0,
        routes: [{ name: 'Dashboard' }],
      });
      return;
    }

    // Verification failed.
    if (fromBiometric) {
      // The stored PIN is stale (e.g. changed on another device without this
      // one clearing it). Disable biometrics and fall back to the keypad —
      // don't burn a brute-force attempt on the user's own saved PIN.
      await clearBiometricLogin();
      setBioEnabled(false);
      setPin('');
      setKeypadOpen(true);
      setError('Your saved PIN is out of date. Please enter it once.');
      return;
    }

    const nextFails = await registerFailure();
    setPin('');
    const left = LOCK_THRESHOLD - nextFails;
    if (nextFails >= LOCK_THRESHOLD) {
      setError('Too many attempts. Entry is locked for a moment.');
    } else {
      setError(`Incorrect PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
    }
  };

  const handleVerify = () => submitPin(pin, false);

  // Biometric unlock: the gated SecureStore read IS the biometric prompt.
  const runBiometricUnlock = async () => {
    if (locked || isLoading || bioBusy) return;

    // No session → verify_pin can't run; fall back to phone-OTP login.
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      return;
    }

    setBioBusy(true);
    const res = await unlockStoredPin('Log in to UniPurse');
    setBioBusy(false);

    if (res.pin) {
      await submitPin(res.pin, true);
      return;
    }

    if (res.error === 'invalidated' || res.error === 'not_found') {
      // Enrollment changed / key gone → clear, flip off, fall back to keypad.
      await clearBiometricLogin();
      setBioEnabled(false);
      setKeypadOpen(true);
      if (res.error === 'invalidated') {
        setError('Biometrics changed. Please log in with your PIN.');
      }
      return;
    }

    // Cancelled / failed / unavailable → just show the keypad. Keep biometrics
    // enabled so the user can retry with the button.
    setKeypadOpen(true);
  };

  const goToForgotPin = () => {
    // Tap the orange "session active" dot to start the secure PIN reset.
    navigation.navigate('ForgotPin');
  };

  const handleSignUp = () => {
    setSignUpVisible(true);
  };

  const firstName = profile?.first_name || '';
  const lastName = profile?.last_name || '';
  const fullName = `${firstName} ${lastName}`.trim();
  const phoneShort = profile ? shortMaskPhone(profile.phone) : '';
  const photoUrl = profile?.profile_photo_url;
  const lastSignIn = relativeLastSignIn(profile?.last_sign_in_at);

  // CTA fades out + slides slightly down as keypad fades in + slides up.
  const ctaOpacity = reveal.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' });
  const ctaTranslate = reveal.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  const keypadOpacity = reveal.interpolate({ inputRange: [0.3, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const keypadTranslate = reveal.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={[styles.content, { paddingBottom: insets.bottom + 12 }]}>

        {/* Top content is a flexible, centered scroll area so it can never push
            the keypad into the nav bar; the keypad is pinned below it. */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.topScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        {/* TOP BLOCK — logo, headline, subtext, identity card, CTA */}
        <View style={styles.topBlock}>

          {/* Logo — no circle, image renders directly */}
          <View style={styles.logoWrap}>
            <Image
              source={require('../assets/logo.png')}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>

          {/* Headline + subtext */}
          <Text style={styles.headline}>Log in to UniPurse</Text>
          <Text style={styles.subtext}>
            Welcome back, input your PIN to continue
          </Text>

          {/* Identity card */}
          <View style={styles.identityCard}>
            <View style={styles.identityRow}>
              {photoUrl ? (
                <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatarPlaceholder} />
              )}
              <View style={styles.identityText}>
                <Text style={styles.identityName} numberOfLines={1}>
                  {fullName || 'Account'}
                </Text>
                {phoneShort ? (
                  <Text style={styles.identityPhone}>{phoneShort}</Text>
                ) : null}
              </View>
            </View>

            {/* Amber pill — bottom-right of card */}
            {lastSignIn ? (
              <View style={styles.lastSignInRow}>
                <View style={styles.amberPill}>
                  <Text style={styles.amberPillText}>{lastSignIn}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Forgot PIN — plain clickable link */}
          <Pressable onPress={goToForgotPin} hitSlop={8} style={styles.forgotLinkRow}>
            <Text style={styles.forgotLinkText}>Forgot PIN?</Text>
          </Pressable>

          {/* Biometric unlock — auto-triggered on mount; this is the manual retry.
              Convenience only: it submits the saved PIN through verify_pin. */}
          {bioEnabled && !locked && (
            <Pressable
              onPress={runBiometricUnlock}
              disabled={bioBusy || isLoading}
              style={({ pressed }) => [styles.bioButton, pressed && { opacity: 0.85 }]}
            >
              <MaterialCommunityIcons
                name={bioName.toLowerCase().includes('face') ? 'face-recognition' : 'fingerprint'}
                size={18}
                color={colors.ink}
              />
              <Text style={styles.bioButtonText}>
                {bioBusy ? 'Authenticating…' : `Use ${bioName}`}
              </Text>
            </Pressable>
          )}

          {/* CTA only appears in resting state, sits right below the card */}
          {!keypadOpen && (
            <Animated.View
              style={{
                opacity: ctaOpacity,
                transform: [{ translateY: ctaTranslate }],
                marginTop: 8,
              }}
            >
              <Pressable
                onPress={handleOpenKeypad}
                style={({ pressed }) => [styles.ctaPill, pressed && { opacity: 0.9 }]}
              >
                {/* Text on green CTA → onGreen */}
                <Text style={styles.ctaText}>Enter Your Pin</Text>
              </Pressable>
            </Animated.View>
          )}

          {/* Sign Up — start a new/different account; clears the current session */}
          {!keypadOpen && (
            <Animated.View style={{ opacity: ctaOpacity, marginTop: 16 }}>
              <Pressable onPress={handleSignUp} hitSlop={8} style={styles.signUpRow}>
                <Text style={styles.signUpText}>
                  New to UniPurse? <Text style={styles.signUpLink}>Sign Up</Text>
                </Text>
              </Pressable>
            </Animated.View>
          )}
        </View>
        </ScrollView>

        {/* BOTTOM BLOCK — keypad, pinned below the scroll area */}
        {keypadOpen && (
          <Animated.View
            style={{
              opacity: keypadOpacity,
              transform: [{ translateY: keypadTranslate }],
            }}
          >
            {/* Green slot pill — rgba kept as-is per spec */}
            <Pressable
              onPress={handleOpenKeypad}
              style={[styles.slotPill, error && styles.slotPillError]}
            >
              <View style={styles.slotsRow}>
                {Array.from({ length: PIN_LENGTH }).map((_, i) => {
                  const filled = pin.length > i;
                  return (
                    <View key={i} style={styles.slot}>
                      <Text style={styles.slotText}>{filled ? '•' : ' '}</Text>
                      <View style={[
                        styles.slotUnderline,
                        error && styles.slotUnderlineError,
                      ]} />
                    </View>
                  );
                })}
              </View>
            </Pressable>

            {/* Status / hint row */}
            <View style={styles.statusRow}>
              {locked ? (
                <Text style={styles.statusError}>
                  Locked — try again in {formatCountdown(lockRemaining)}
                </Text>
              ) : isLoading ? (
                <Text style={styles.statusLoading}>Verifying…</Text>
              ) : error ? (
                <Text style={styles.statusError}>{error}</Text>
              ) : (
                <Text style={styles.statusKeypadLabel}>UniPurse Secure Keypad</Text>
              )}
            </View>

            {/* Keypad — 3 columns × 4 rows */}
            <View style={styles.keypadGrid}>
              <View style={styles.keypadRow}>
                <KeyTile value="1" onPress={() => handleNumberPress('1')} colors={colors} styles={styles} />
                <KeyTile value="2" onPress={() => handleNumberPress('2')} colors={colors} styles={styles} />
                <KeyTile value="3" onPress={() => handleNumberPress('3')} colors={colors} styles={styles} />
              </View>
              <View style={styles.keypadRow}>
                <KeyTile value="4" onPress={() => handleNumberPress('4')} colors={colors} styles={styles} />
                <KeyTile value="5" onPress={() => handleNumberPress('5')} colors={colors} styles={styles} />
                <KeyTile value="6" onPress={() => handleNumberPress('6')} colors={colors} styles={styles} />
              </View>
              <View style={styles.keypadRow}>
                <KeyTile value="7" onPress={() => handleNumberPress('7')} colors={colors} styles={styles} />
                <KeyTile value="8" onPress={() => handleNumberPress('8')} colors={colors} styles={styles} />
                <KeyTile value="9" onPress={() => handleNumberPress('9')} colors={colors} styles={styles} />
              </View>
              <View style={styles.keypadRow}>
                <View style={styles.keyEmpty} />
                <KeyTile value="0" onPress={() => handleNumberPress('0')} colors={colors} styles={styles} />
                <KeyBackspace onPress={handleBackspace} colors={colors} styles={styles} />
              </View>
            </View>
          </Animated.View>
        )}

      </View>

      {/* Sign Up — premium confirm overlay */}
      <PremiumAlert
        visible={signUpVisible}
        onRequestClose={() => setSignUpVisible(false)}
        icon="user-plus"
        iconTint="green"
        title="Create a new account?"
        message="You'll be signed out of this account and taken to sign-up."
        buttons={[
          {
            label: 'Continue',
            variant: 'primary',
            onPress: async () => {
              setSignUpVisible(false);
              await supabase.auth.signOut();
              navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
            },
          },
          {
            label: 'Cancel',
            variant: 'secondary',
            onPress: () => setSignUpVisible(false),
          },
        ]}
      />
    </SafeAreaView>
  );
}

function KeyTile({ value, onPress, colors, styles }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.keyTile, pressed && styles.keyTilePressed]}
      android_ripple={{ color: 'rgba(116,255,94,0.22)', borderless: false }}
    >
      {/* Number on surface tile → ink */}
      <Text style={styles.keyNumber}>{value}</Text>
    </Pressable>
  );
}

function KeyBackspace({ onPress, colors, styles }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.keyBackspace, pressed && { opacity: 0.5 }]}
    >
      <Feather name="delete" size={22} color={colors.ink2} />
    </Pressable>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 12 },

  /* Spacers that drive the resting-vs-active layout */
  spacerFlex: { flex: 1 },
  spacerActiveTop: { height: 150 },

  /* Top block — everything above the keypad area */
  topBlock: {},

  /* Logo — no green circle, image is the brand mark itself */
  logoWrap: { alignItems: 'center', marginBottom: 16 },
  logoImg: { width: 88, height: 88 },

  /* Top scroll area — centers content, scrolls if it would otherwise push the
     keypad into the nav bar. */
  topScroll: { flexGrow: 1, justifyContent: 'center' },

  /* Forgot-PIN link (replaces the old orange dot) */
  forgotLinkRow: { alignSelf: 'center', paddingVertical: 8, marginTop: -6, marginBottom: 12 },
  forgotLinkText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.posText, letterSpacing: -0.2 },

  /* Biometric unlock button — themed surface pill */
  bioButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 50,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    marginBottom: 14,
  },
  bioButtonText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
    letterSpacing: -0.3,
  },

  /* Headline + subtext */
  headline: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -1.2,
    marginBottom: 6,
  },
  subtext: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 19,
    letterSpacing: -0.4,
    paddingHorizontal: 14,
    marginBottom: 28,
  },

  /* Identity card */
  identityCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 22,
    position: 'relative',
  },
  statusDotWrap: {
    position: 'absolute',
    top: 12,
    right: 12,
    padding: 4, // larger touch target for the long-press
    zIndex: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#f59e0b', // amber brand accent dot — kept as-is per spec
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarPlaceholder: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.borderS,
  },
  avatarImg: { width: 42, height: 42, borderRadius: 21 },
  identityText: { flex: 1, minWidth: 0 },
  identityName: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  identityPhone: {
    marginTop: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    letterSpacing: -0.3,
  },
  lastSignInRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 6,
  },
  amberPill: {
    backgroundColor: colors.amberSub,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  amberPillText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: colors.amberD,
    letterSpacing: -0.2,
  },

  /* Forgot-PIN hint beneath the identity card */
  dotHint: {
    marginTop: -14,
    marginBottom: 18,
    paddingHorizontal: 20,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
    textAlign: 'center',
    letterSpacing: -0.2,
    lineHeight: 16,
  },

  /* Resting CTA — solid green '#74ff5e' kept as brand accent */
  ctaPill: {
    backgroundColor: '#74ff5e',
    borderRadius: 50,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.onGreen, // text ON green → onGreen
    letterSpacing: -0.4,
  },
  signUpRow: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  signUpText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    letterSpacing: -0.3,
  },
  signUpLink: {
    fontFamily: fonts.bodyBold,
    color: colors.ink,
  },

  /* Active slot pill — rgba kept as-is per spec */
  slotPill: {
    backgroundColor: 'rgba(116,255,94,0.45)',
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 16,
    marginBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPillError: { backgroundColor: 'rgba(244,113,113,0.30)' },
  slotsRow: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-end',
  },
  slot: {
    width: 32,
    alignItems: 'center',
  },
  slotText: {
    fontFamily: fonts.bodyBold,
    fontSize: 20,
    color: colors.ink,
    lineHeight: 22,
    minHeight: 22,
  },
  slotUnderline: {
    width: 24,
    height: 2,
    backgroundColor: colors.ink,
    marginTop: 4,
    borderRadius: 1,
  },
  slotUnderlineError: { backgroundColor: colors.red },

  /* Status row beneath slot pill */
  statusRow: {
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 14,
  },
  statusKeypadLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.greenD,
    letterSpacing: -0.2,
  },
  statusLoading: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  statusError: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.red,
  },
  forgotPinRow: {
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 6,
  },
  forgotPinText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.greenD,
    letterSpacing: -0.2,
  },

  /* Keypad grid */
  keypadGrid: {},
  keypadRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 9,
  },
  /* Key tiles: surface background, ink number text */
  keyTile: {
    flex: 1,
    aspectRatio: 2,
    backgroundColor: colors.surface,
    borderRadius: 13,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  keyTilePressed: {
    backgroundColor: 'rgba(116,255,94,0.22)',
    borderColor: 'rgba(116,255,94,0.45)',
  },
  keyNumber: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink, // number on surface tile → ink
    letterSpacing: -0.5,
  },
  keyEmpty: { flex: 1 },
  keyBackspace: {
    flex: 1,
    aspectRatio: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
