import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable, TouchableOpacity,
  Animated, Easing, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useProfile } from '../lib/useProfile';
import PrimaryButton from '../components/PrimaryButton';
import CelebrationSuccess from '../components/CelebrationSuccess';
import { clearBiometricLogin } from '../lib/biometricAuth';
import Reveal from '../components/Reveal';

const PIN_LENGTH = 4;
const RESEND_SECONDS = 60;

// Two-layer PIN: must match LoginScreen/ConfirmPIN's password derivation.
const passwordFromPin = (pin) => `unipurse_v1_${pin}`;

/* ── weak-PIN rules (mirror CreatePIN / ChangePin / the server RPC) ── */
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

/* ── phone helpers ── */
// Reduce any stored format to the 10-digit national number.
function nationalDigits(phone) {
  let d = (phone || '').replace(/\D/g, '');
  if (d.startsWith('234')) d = d.slice(3);
  else if (d.startsWith('0')) d = d.slice(1);
  return d.slice(-10);
}
function toE164(phone) {
  const n = nationalDigits(phone);
  return n.length === 10 ? `+234${n}` : null;
}
// "+234 ••• ••• ••89" — reveal only the last two digits.
function maskPhone(phone) {
  const n = nationalDigits(phone);
  if (n.length !== 10) return '';
  return `+234 ••• ••• ••${n.slice(-2)}`;
}

const STEP = { PHONE: 'PHONE', OTP: 'OTP', NEW: 'NEW', CONFIRM: 'CONFIRM', DONE: 'DONE' };

export default function ForgotPinScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();

  const [step, setStep] = useState(STEP.PHONE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const otpInputs = useRef([]);

  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [bioWasEnabled, setBioWasEnabled] = useState(false); // for the re-enable nudge
  const pinInputRef = useRef(null);
  const hashResetDone = useRef(false); // guards retry after the hash already changed

  const fade = useRef(new Animated.Value(1)).current;

  const e164 = useMemo(() => toE164(profile?.phone), [profile]);
  const masked = useMemo(() => maskPhone(profile?.phone), [profile]);
  const strength = useMemo(() => getStrength(pin), [pin]);

  // Resend countdown
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  // Focus the PIN input when entering NEW/CONFIRM
  useEffect(() => {
    if (step === STEP.NEW || step === STEP.CONFIRM) {
      const t = setTimeout(() => pinInputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [step]);

  const transitionTo = useCallback((next, resetPin = true) => {
    Animated.timing(fade, { toValue: 0, duration: 130, easing: Easing.out(Easing.cubic), useNativeDriver: true })
      .start(() => {
        setStep(next);
        setError(null);
        if (resetPin) setPin('');
        Animated.timing(fade, { toValue: 1, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      });
  }, [fade]);

  /* ── send OTP ── */
  const sendCode = async () => {
    if (!e164) { setError("We couldn't read your registered number. Please sign in again."); return; }
    setBusy(true); setError(null);
    const { error: otpErr } = await supabase.auth.signInWithOtp({ phone: e164 });
    setBusy(false);
    if (otpErr) { setError(otpErr.message || 'Could not send code. Try again.'); return; }
    setOtp(['', '', '', '', '', '']);
    setSecondsLeft(RESEND_SECONDS);
    transitionTo(STEP.OTP, false);
    setTimeout(() => otpInputs.current[0]?.focus(), 250);
  };

  const resend = async () => {
    if (secondsLeft > 0 || busy) return;
    setBusy(true); setError(null);
    const { error: otpErr } = await supabase.auth.signInWithOtp({ phone: e164 });
    setBusy(false);
    if (otpErr) { setError(otpErr.message || 'Could not resend code.'); return; }
    setOtp(['', '', '', '', '', '']);
    setSecondsLeft(RESEND_SECONDS);
    otpInputs.current[0]?.focus();
  };

  /* ── OTP entry ── */
  const handleOtpChange = (text, index) => {
    const digit = text.replace(/[^0-9]/g, '').slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (error) setError(null);
    if (digit && index < 5) otpInputs.current[index + 1]?.focus();
  };
  const handleOtpKey = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputs.current[index - 1]?.focus();
    }
  };
  const otpComplete = otp.every((d) => d !== '');

  const verifyCode = async () => {
    if (!otpComplete || busy) return;
    setBusy(true); setError(null);
    const { error: vErr } = await supabase.auth.verifyOtp({
      phone: e164,
      token: otp.join(''),
      type: 'sms',
    });
    setBusy(false);
    if (vErr) {
      setError(vErr.message || 'Invalid or expired code.');
      setOtp(['', '', '', '', '', '']);
      otpInputs.current[0]?.focus();
      return;
    }
    // Phone possession proven + session refreshed → choose a new PIN.
    transitionTo(STEP.NEW);
  };

  /* ── new PIN ── */
  const handlePinChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  };

  const submitNew = () => {
    if (pin.length !== PIN_LENGTH) return;
    if (strength.weak) { setError('That PIN is too easy to guess. Try another.'); return; }
    setNewPin(pin);
    transitionTo(STEP.CONFIRM);
  };

  const submitConfirm = async () => {
    if (pin.length !== PIN_LENGTH || busy) return;
    if (pin !== newPin) {
      setError("PINs don't match. Try again.");
      setPin('');
      return;
    }
    setBusy(true); setError(null);
    try {
      // 1. Server-authoritative reset: validates strength, rejects reuse of the
      //    current PIN, updates pin_hash (bcrypt), logs + notifies. Skipped on
      //    retry if it already succeeded (avoids a SAME_PIN bounce).
      if (!hashResetDone.current) {
        const { error: rpcErr } = await supabase.rpc('reset_pin', { p_new_pin: newPin });
        if (rpcErr) throw rpcErr;
        hashResetDone.current = true;
      }

      // 2. Keep the second auth layer in sync (phone+PIN login uses this password).
      const { error: authErr } = await supabase.auth.updateUser({
        password: passwordFromPin(newPin),
      });
      if (authErr) throw authErr;

      // PIN changed — clear any stored biometric PIN (now stale) and remember
      // whether it had been on so we can nudge a re-enable on the success screen.
      const wasBioEnabled = await clearBiometricLogin();
      setBioWasEnabled(wasBioEnabled);

      transitionTo(STEP.DONE, false);
    } catch (e) {
      const msg = (e?.message || '').toString();
      if (msg.includes('SAME_PIN')) {
        setError('New PIN must be different from your current PIN.');
        setPin(''); setNewPin('');
        transitionTo(STEP.NEW);
      } else if (msg.includes('WEAK_PIN')) {
        setError('That PIN is too easy to guess. Try another.');
        setPin(''); setNewPin('');
        transitionTo(STEP.NEW);
      } else if (msg.includes('INVALID_NEW_PIN_FORMAT')) {
        setError('PIN must be exactly 4 digits.');
        setPin(''); setNewPin('');
        transitionTo(STEP.NEW);
      } else if (msg.includes('NOT_AUTHENTICATED') || msg.toLowerCase().includes('session')) {
        setError('Your session expired. Please send the code again.');
        transitionTo(STEP.PHONE);
      } else {
        // e.g. the password sync failed after the hash updated — retry just that.
        setError(hashResetDone.current
          ? 'Almost done — tap Confirm once more to finish.'
          : (msg || 'Could not reset PIN. Please try again.'));
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  const goToApp = () => {
    navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] });
  };

  /* ── DONE → reuse the shared celebration ── */
  if (step === STEP.DONE) {
    return (
      <Reveal index={0} style={{ flex: 1 }}>
        <CelebrationSuccess
          title="PIN updated"
          subtitle={bioWasEnabled
            ? 'Your new PIN is active. Re-enable biometric login in Settings → Security.'
            : 'Your new PIN is active. Use it the next time you log in.'}
          buttonLabel="Continue"
          onPress={goToApp}
        />
      </Reveal>
    );
  }

  const onBack = () => {
    if (step === STEP.OTP) transitionTo(STEP.PHONE, false);
    else if (step === STEP.NEW) transitionTo(STEP.OTP, false);
    else if (step === STEP.CONFIRM) { setNewPin(''); transitionTo(STEP.NEW); }
    else navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
          <Reveal index={0}>
            <View style={styles.topBar}>
              <Pressable onPress={onBack} hitSlop={8} style={styles.backBtn} disabled={busy}>
                <Feather name="chevron-left" size={20} color={colors.ink} />
              </Pressable>
              <Text style={styles.headerLabel}>FORGOT PIN</Text>
              <View style={{ width: 36 }} />
            </View>
          </Reveal>

          <Animated.View style={{ flex: 1, opacity: fade }}>
            {step === STEP.PHONE && (
              <>
                <Reveal index={1}>
                  <View style={styles.iconWrap}><Feather name="key" size={26} color={colors.greenD} /></View>
                </Reveal>
                <Reveal index={2}>
                  <Text style={styles.title}>Forgot your PIN?</Text>
                  <Text style={styles.subtitle}>
                    We'll text a 6-digit code to your registered number to confirm it's you.
                  </Text>
                </Reveal>
                <Reveal index={3}>
                  <View style={styles.phoneCard}>
                    <Feather name="smartphone" size={16} color={colors.ink3} />
                    <Text style={styles.phoneText}>{masked || '—'}</Text>
                  </View>
                </Reveal>
                {error && <ErrorRow text={error} colors={colors} styles={styles} />}
                <View style={{ flex: 1 }} />
                <PrimaryButton
                  label={busy ? 'Sending…' : 'Send code'}
                  onPress={sendCode}
                  disabled={busy || !e164}
                />
              </>
            )}

            {step === STEP.OTP && (
              <>
                <Reveal index={1}>
                  <Text style={styles.title}>Enter the code</Text>
                  <Text style={styles.subtitle}>
                    Sent to <Text style={styles.phoneInline}>{masked}</Text>
                  </Text>
                </Reveal>
                <Reveal index={2}>
                  <View style={styles.otpRow}>
                    {otp.map((digit, i) => (
                      <TextInput
                        key={i}
                        ref={(el) => (otpInputs.current[i] = el)}
                        style={[styles.otpBox, digit && styles.otpBoxFilled, error && styles.otpBoxError]}
                        value={digit}
                        onChangeText={(t) => handleOtpChange(t, i)}
                        onKeyPress={(e) => handleOtpKey(e, i)}
                        keyboardType="number-pad"
                        maxLength={1}
                        selectTextOnFocus
                        editable={!busy}
                      />
                    ))}
                  </View>
                </Reveal>
                {error && <ErrorRow text={error} colors={colors} styles={styles} />}
                <Reveal index={3}>
                  <View style={styles.resendRow}>
                    {secondsLeft > 0 ? (
                      <Text style={styles.resendText}>
                        Resend code in <Text style={styles.resendTimer}>{secondsLeft}s</Text>
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={resend} disabled={busy}>
                        <Text style={styles.resendActive}>{busy ? 'Sending…' : 'Resend code'}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </Reveal>
                <View style={{ flex: 1 }} />
                <PrimaryButton
                  label={busy ? 'Verifying…' : 'Verify'}
                  onPress={verifyCode}
                  disabled={!otpComplete || busy}
                />
              </>
            )}

            {(step === STEP.NEW || step === STEP.CONFIRM) && (
              <>
                <Reveal index={1}>
                  <Text style={styles.title}>
                    {step === STEP.NEW ? 'Create a new PIN' : 'Confirm new PIN'}
                  </Text>
                  <Text style={styles.subtitle}>
                    {step === STEP.NEW
                      ? "Pick a 4-digit PIN you'll remember but others can't guess."
                      : 'Re-enter the same 4 digits.'}
                  </Text>
                </Reveal>

                <Reveal index={2}>
                  <Pressable style={styles.dotsRow} onPress={() => pinInputRef.current?.focus()}>
                    {Array.from({ length: PIN_LENGTH }).map((_, i) => {
                      const filled = pin.length > i;
                      const showWeak = step === STEP.NEW && filled && strength.weak;
                      return (
                        <View
                          key={i}
                          style={[
                            styles.dot,
                            filled && styles.dotFilled,
                            showWeak && styles.dotWeak,
                            error && styles.dotError,
                          ]}
                        />
                      );
                    })}
                  </Pressable>

                  <TextInput
                    ref={pinInputRef}
                    value={pin}
                    onChangeText={handlePinChange}
                    keyboardType="number-pad"
                    maxLength={PIN_LENGTH}
                    autoFocus
                    caretHidden
                    contextMenuHidden
                    secureTextEntry
                    style={styles.hiddenInput}
                    editable={!busy}
                  />
                </Reveal>

                {step === STEP.NEW && (
                  <Reveal index={3}>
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
                  </Reveal>
                )}

                {error && <ErrorRow text={error} colors={colors} styles={styles} />}

                {step === STEP.NEW && (
                  <Reveal index={4}>
                    <View style={styles.callout}>
                      <Feather name="alert-triangle" size={14} color={colors.amberD} />
                      <Text style={styles.calloutText}>Avoid birthdays, 1234, or repeating numbers.</Text>
                    </View>
                  </Reveal>
                )}

                <View style={{ flex: 1 }} />
                <PrimaryButton
                  label={
                    busy ? 'Saving…'
                    : step === STEP.NEW ? 'Continue'
                    : 'Confirm'
                  }
                  onPress={step === STEP.NEW ? submitNew : submitConfirm}
                  disabled={pin.length !== PIN_LENGTH || busy}
                />
              </>
            )}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ErrorRow({ text, colors, styles }) {
  return (
    <View style={styles.errorBox}>
      <Feather name="alert-circle" size={14} color={colors.red} />
      <Text style={styles.errorText}>{text}</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 8 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  backBtn: {
    width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3, letterSpacing: 0.8 },

  iconWrap: {
    alignSelf: 'center', width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.greenSub, borderWidth: colors.hairline, borderColor: colors.greenB,
    alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 18,
  },

  title: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.8, textAlign: 'center', marginBottom: 6 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, lineHeight: 20, textAlign: 'center', marginBottom: 28, paddingHorizontal: 12 },
  phoneInline: { fontFamily: fonts.bodySemiBold, color: colors.ink },

  phoneCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    borderRadius: 14, paddingVertical: 16, paddingHorizontal: 18,
  },
  phoneText: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.ink, letterSpacing: 0.5 },

  otpRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  otpBox: {
    width: 48, height: 56, borderRadius: 12, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border, fontSize: 22, fontFamily: fonts.heading,
    color: colors.ink, textAlign: 'center',
  },
  otpBoxFilled: { borderColor: colors.borderS },
  otpBoxError: { borderColor: colors.red, borderWidth: 2 },

  resendRow: { alignItems: 'center', marginTop: 14 },
  resendText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  resendTimer: { fontFamily: fonts.bodyBold, color: colors.ink },
  resendActive: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.greenD },

  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: 28 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.border },
  dotFilled: { backgroundColor: colors.green },
  dotWeak: { backgroundColor: colors.amber },
  dotError: { backgroundColor: colors.red },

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
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10, marginTop: 4, marginBottom: 4,
  },
  errorText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red },

  callout: {
    backgroundColor: colors.amberSub, borderWidth: 1, borderColor: colors.amber,
    borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8,
  },
  calloutText: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.ink, flex: 1 },
});
