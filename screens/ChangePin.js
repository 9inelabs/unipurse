import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable, ActivityIndicator,
  Animated, Easing, KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import PrimaryButton from '../components/PrimaryButton';
import { useToast } from '../components/Toast';
import { clearBiometricLogin } from '../lib/biometricAuth';

const PIN_LENGTH = 4;

// Weak PIN detection — mirrors CreatePIN exactly so users see consistent rules.
const SEQUENTIAL = [
  '0123', '1234', '2345', '3456', '4567', '5678', '6789',
  '9876', '8765', '7654', '6543', '5432', '4321', '3210',
];
const COMMON_WEAK = ['2580', '1357', '2468', '1379'];

function isWeakPin(pin) {
  if (pin.length < PIN_LENGTH) return false;
  if (/^(\d)\1{3}$/.test(pin)) return true;
  if (SEQUENTIAL.includes(pin) || COMMON_WEAK.includes(pin)) return true;
  return false;
}

function getStrength(pin) {
  if (pin.length === 0) return { filled: 0, label: '', weak: false };
  if (pin.length < PIN_LENGTH) {
    const labels = ['', 'Too short', 'Getting there', 'Almost'];
    return { filled: pin.length, label: labels[pin.length], weak: false };
  }
  if (isWeakPin(pin)) return { filled: 2, label: 'Weak', weak: true };
  return { filled: 4, label: 'Strong', weak: false };
}

// State machine:
// VERIFY → user enters current PIN. Continue → server checks (lazy: deferred to NEW step).
// NEW    → user enters new PIN. Continue → CONFIRM.
// CONFIRM → user re-enters new PIN. Continue → server call to change PIN.
// DONE   → brief success state, navigates back.
const STEP = {
  VERIFY: 'VERIFY',
  NEW: 'NEW',
  CONFIRM: 'CONFIRM',
  DONE: 'DONE',
};

const STEP_COPY = {
  [STEP.VERIFY]: {
    title: 'Enter your current PIN',
    subtitle: 'Confirm it\'s really you before we change anything.',
  },
  [STEP.NEW]: {
    title: 'Choose a new PIN',
    subtitle: 'Login to your account. Authorise every payment. Keep it private.',
  },
  [STEP.CONFIRM]: {
    title: 'Confirm your new PIN',
    subtitle: 'Re-enter it to make sure you remember it.',
  },
  [STEP.DONE]: {
    title: 'PIN changed',
    subtitle: 'Use your new PIN the next time you log in.',
  },
};

export default function ChangePin({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();
  const inputRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const [step, setStep] = useState(STEP.VERIFY);
  const [pin, setPin] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const strength = useMemo(() => getStrength(pin), [pin]);
  const isComplete = pin.length === PIN_LENGTH;

  const focusInput = () => inputRef.current?.focus();

  // Animated step transition — quick fade out, swap, fade in.
  const transitionTo = useCallback((nextStep, nextPin = '') => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setStep(nextStep);
      setPin(nextPin);
      setError(null);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [fadeAnim]);

  // Auto-focus input on mount and on every step change.
  useEffect(() => {
    if (step !== STEP.DONE) {
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [step]);

  // Auto-submit when PIN reaches 4 digits. Mirrors PinLoginScreen's behavior
  // for consistent muscle memory. Guards:
  //   - skip while busy (mid-RPC) to avoid double-fire
  //   - skip in DONE state
  //   - small delay so the final digit visually lands before navigation
  useEffect(() => {
    if (pin.length === PIN_LENGTH && !busy && step !== STEP.DONE) {
      const t = setTimeout(() => {
        handleContinue();
      }, 120);
      return () => clearTimeout(t);
    }
    // We intentionally omit handleContinue from deps — including it would
    // re-fire the effect every render because it's recreated on each.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, busy, step]);

  const handleChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  };

  /* ── Submit handler — branches by step ──────────────────────── */
  const handleContinue = useCallback(async () => {
    if (!isComplete || busy) return;

    if (step === STEP.VERIFY) {
      // Verify the entered PIN against the stored hash via the existing
      // verify_pin RPC. Fail fast — don't let the user enter a new PIN if
      // the current one is wrong.
      setBusy(true);
      try {
        const { data, error: rpcErr } = await supabase.rpc('verify_pin', {
          p_pin: pin,
        });
        if (rpcErr) throw rpcErr;
        if (data !== true) {
          setError('That PIN is incorrect.');
          setPin('');
          return;
        }
        setOldPin(pin);
        transitionTo(STEP.NEW);
      } catch (e) {
        showToast({ title: 'Something went wrong', body: e.message || 'Please try again.' });
        setPin('');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === STEP.NEW) {
      if (strength.weak) {
        setError('That PIN is too easy to guess. Try another.');
        return;
      }
      if (pin === oldPin) {
        setError('New PIN must be different from your current PIN.');
        return;
      }
      setNewPin(pin);
      transitionTo(STEP.CONFIRM);
      return;
    }

    if (step === STEP.CONFIRM) {
      if (pin !== newPin) {
        setError("PINs don't match. Try again.");
        setPin('');
        return;
      }

      // Two-layer PIN: the LoginScreen signs in with Supabase Auth using
      // "unipurse_v1_<pin>" as the password, while the PinLoginScreen (post
      // session) calls verify_pin against profiles.pin_hash. We must update
      // BOTH layers or the user gets locked out of one path.
      //
      // Update order: auth password first → if it fails, nothing changed
      // and we bail out. Then update pin_hash. If pin_hash fails afterward,
      // we surface a "partially updated" error so the user retries (which
      // will be a no-op on auth since password is already new, and will
      // complete pin_hash).
      setBusy(true);
      try {
        // 1. Update Supabase Auth password (matches LoginScreen's passwordFromPin)
        const { error: authErr } = await supabase.auth.updateUser({
          password: `unipurse_v1_${newPin}`,
        });
        if (authErr) throw authErr;

        // 2. Update profiles.pin_hash via the RPC (also re-verifies oldPin server-side).
        const { error: rpcErr } = await supabase.rpc('change_pin', {
          p_old_pin: oldPin,
          p_new_pin: newPin,
        });
        if (rpcErr) {
          // Auth got updated but pin_hash didn't. The user can still log in
          // with the new PIN at LoginScreen, but PinLoginScreen will reject it.
          // Tell them to try once more.
          showToast({
            title: 'Almost done',
            body: 'Half of the update saved. Tap Change PIN once more to finish.',
          });
          throw rpcErr;
        }

        // The PIN changed — any stored biometric PIN is now stale. Clear it so
        // biometric login never submits an old PIN; if it had been enabled,
        // nudge the user to re-enable it with the new PIN.
        const wasBioEnabled = await clearBiometricLogin();

        transitionTo(STEP.DONE);
        setTimeout(() => {
          navigation.goBack();
          showToast({
            title: 'PIN updated',
            body: wasBioEnabled
              ? 'Re-enable biometric login in Settings → Security.'
              : 'Use your new PIN next login.',
          });
        }, 1200);
      } catch (e) {
        const msg = e.message || '';
        if (msg.includes('WRONG_OLD_PIN')) {
          showToast({ title: 'Wrong current PIN', body: 'Start again with your existing PIN.' });
          setOldPin('');
          setNewPin('');
          transitionTo(STEP.VERIFY);
        } else if (msg.includes('SAME_PIN')) {
          setError('New PIN must be different.');
        } else if (msg.includes('INVALID_NEW_PIN_FORMAT') || msg.includes('INVALID_OLD_PIN_FORMAT')) {
          setError('PIN must be exactly 4 digits.');
        } else if (msg.includes('NOT_AUTHENTICATED') || msg.toLowerCase().includes('session')) {
          showToast({ title: 'Session expired', body: 'Please sign in again.' });
        } else if (msg.toLowerCase().includes('password should be')) {
          // Supabase Auth's own password validation — e.g. "Password should be at least 6 chars"
          // unipurse_v1_XXXX is 14 chars so this shouldn't fire, but handle defensively.
          setError('Could not save new PIN. Please try again.');
        } else {
          showToast({ title: 'Could not change PIN', body: msg || 'Please try again.' });
        }
      } finally {
        setBusy(false);
      }
    }
  }, [busy, isComplete, navigation, newPin, oldPin, pin, showToast, step, strength.weak, transitionTo]);

  const handleBack = () => {
    if (step === STEP.NEW) {
      setOldPin('');
      transitionTo(STEP.VERIFY);
    } else if (step === STEP.CONFIRM) {
      setNewPin('');
      transitionTo(STEP.NEW);
    } else {
      navigation.goBack();
    }
  };

  const copy = STEP_COPY[step];

  // Step indicator dots — purely visual progress in the header.
  const stepIndex = step === STEP.VERIFY ? 0 : step === STEP.NEW ? 1 : 2;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
      >
        <View style={styles.content}>
        {/* Header */}
        <View style={styles.topBar}>
          <Pressable
            onPress={handleBack}
            hitSlop={8}
            style={styles.backBtn}
            disabled={busy || step === STEP.DONE}
          >
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerLabel}>CHANGE PIN</Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Step progress dots (3 steps) */}
        {step !== STEP.DONE && (
          <View style={styles.stepDotsRow}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[
                  styles.stepDot,
                  i <= stepIndex && styles.stepDotActive,
                ]}
              />
            ))}
          </View>
        )}

        {/* DONE state — success card */}
        {step === STEP.DONE && (
          <Animated.View style={[styles.doneBlock, { opacity: fadeAnim }]}>
            <View style={styles.doneIcon}>
              <Feather name="check" size={36} color={colors.onGreen} />
            </View>
            <Text style={styles.title}>{copy.title}</Text>
            <Text style={styles.subtitle}>{copy.subtitle}</Text>
          </Animated.View>
        )}

        {/* PIN entry state */}
        {step !== STEP.DONE && (
          <Animated.View style={{ opacity: fadeAnim, flex: 1 }}>
            <Text style={styles.title}>{copy.title}</Text>
            <Text style={styles.subtitle}>{copy.subtitle}</Text>

            {/* Dots */}
            <Pressable style={styles.dotsRow} onPress={focusInput}>
              {Array.from({ length: PIN_LENGTH }).map((_, i) => {
                const filled = pin.length > i;
                // Only show weak/strength in NEW step.
                const showWeak = step === STEP.NEW && filled && strength.weak;
                return (
                  <View
                    key={i}
                    style={[
                      styles.dot,
                      filled && styles.dotFilled,
                      showWeak && styles.dotFilledWeak,
                    ]}
                  />
                );
              })}
            </Pressable>

            <TextInput
              ref={inputRef}
              value={pin}
              onChangeText={handleChange}
              keyboardType="number-pad"
              maxLength={PIN_LENGTH}
              autoFocus
              caretHidden
              contextMenuHidden
              secureTextEntry
              style={styles.hiddenInput}
              editable={!busy}
            />

            {/* Strength meter — only on NEW step */}
            {step === STEP.NEW && (
              <View style={styles.strengthBlock}>
                <View style={styles.strengthBars}>
                  {Array.from({ length: PIN_LENGTH }).map((_, i) => {
                    const filled = i < strength.filled;
                    return (
                      <View
                        key={i}
                        style={[
                          styles.strengthBar,
                          filled && styles.strengthBarFilled,
                          filled && strength.weak && styles.strengthBarWeak,
                        ]}
                      />
                    );
                  })}
                </View>
                <View style={styles.strengthLabelRow}>
                  <Text style={styles.strengthLabelLeft}>Strength</Text>
                  <Text
                    style={[
                      styles.strengthLabelRight,
                      strength.weak && { color: colors.amberD },
                      strength.label === 'Strong' && { color: colors.greenD },
                    ]}
                  >
                    {strength.label}
                  </Text>
                </View>
              </View>
            )}

            {/* Inline error */}
            {error && (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={14} color={colors.red} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Weak-PIN callout — only on NEW step */}
            {step === STEP.NEW && (
              <View style={styles.callout}>
                <Feather name="alert-triangle" size={14} color={colors.amberD} />
                <Text style={styles.calloutText}>
                  Avoid birthdays, 1234, or repeating numbers.
                </Text>
              </View>
            )}

            <View style={{ flex: 1 }} />

            <PrimaryButton
              label={
                busy ? 'Updating...'
                : step === STEP.CONFIRM ? 'Change PIN'
                : 'Continue'
              }
              onPress={handleContinue}
              disabled={!isComplete || busy}
            />
          </Animated.View>
        )}
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 8 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  headerLabel: {
    fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3, letterSpacing: 0.8,
  },

  stepDotsRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 26,
  },
  stepDot: {
    width: 24, height: 4, borderRadius: 2,
    backgroundColor: colors.border,
  },
  stepDotActive: { backgroundColor: colors.green },

  title: {
    fontFamily: fonts.heading, fontSize: 24, color: colors.ink,
    letterSpacing: -0.8, textAlign: 'center', marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3,
    lineHeight: 20, textAlign: 'center', marginBottom: 36,
    paddingHorizontal: 16,
  },

  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: 32 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.border },
  dotFilled: { backgroundColor: colors.green },
  dotFilledWeak: { backgroundColor: colors.amber },

  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0, top: 0, left: 0 },

  strengthBlock: { marginBottom: 16 },
  strengthBars: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  strengthBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  strengthBarFilled: { backgroundColor: colors.green },
  strengthBarWeak: { backgroundColor: colors.amber },
  strengthLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  strengthLabelLeft: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  strengthLabelRight: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: colors.ink3 },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red },

  callout: {
    backgroundColor: colors.amberSub,
    borderWidth: 1, borderColor: colors.amber,
    borderRadius: 14, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  calloutText: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.ink, flex: 1 },

  /* DONE */
  doneBlock: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 16, paddingTop: 24,
  },
  doneIcon: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 24,
  },
});
