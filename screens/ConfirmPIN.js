import { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { supabase } from '../lib/supabase';
import { clearBiometricLogin } from '../lib/biometricAuth';

const PIN_LENGTH = 4;

// Must match the version in LoginScreen
const passwordFromPin = (pin) => `unipurse_v1_${pin}`;

export default function ConfirmPinScreen({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const originalPin = route?.params?.originalPin || '';

  const inputRef = useRef(null);
  const [pin, setPin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  const isComplete = pin.length === PIN_LENGTH;

  // Auto-check + save once 4 digits are entered
  useEffect(() => {
    if (isComplete && !isSaving) {
      handleConfirm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const handleChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  };

  const focusInput = () => {
    inputRef.current?.focus();
  };

  const handleConfirm = async () => {
    // Check match first — no DB call if they don't match
    if (pin !== originalPin) {
      setError("PINs don't match. Try again.");
      setPin('');
      setTimeout(() => inputRef.current?.focus(), 100);
      return;
    }

    // Match — now save to Supabase
    setError(null);
    setIsSaving(true);

    // 1. Save PIN hash via set_pin RPC
    const { error: rpcError } = await supabase.rpc('set_pin', { p_pin: pin });
    if (rpcError) {
      setIsSaving(false);
      setError(rpcError.message || 'Failed to save PIN. Please try again.');
      setPin('');
      return;
    }

    // 2. Set the Supabase auth password (for future phone+PIN login)
    const { error: passwordError } = await supabase.auth.updateUser({
      password: passwordFromPin(pin),
    });

    setIsSaving(false);

    if (passwordError) {
      setError(passwordError.message || 'Could not finish setting up your PIN.');
      setPin('');
      return;
    }

    // A new PIN was just set — clear any stored biometric PIN so a stale one is
    // never kept (e.g. on a re-setup). New users have none; this is a no-op then.
    await clearBiometricLogin();

    navigation.replace('Loading');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            activeOpacity={0.7}
            disabled={isSaving}
          >
            <Text style={styles.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.stepText}>STEP 5 OF 5</Text>
        </View>

        <View style={styles.progressRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>05</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={styles.progressBarFill} />
          </View>
        </View>

        <Text style={styles.title}>Confirm your PIN</Text>
        <Text style={styles.subtitle}>
          Re-enter the 4-digit PIN to make sure you remember it.
        </Text>

        <Pressable style={styles.dotsRow} onPress={focusInput}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => {
            const filled = pin.length > i;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  filled && styles.dotFilled,
                  error && styles.dotError,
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
          style={styles.hiddenInput}
          editable={!isSaving}
        />

        <View style={styles.statusRow}>
          {isSaving ? (
            <Text style={styles.loadingText}>Saving your PIN…</Text>
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : (
            <Text style={styles.hintText}>Enter the same 4 digits</Text>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 8 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyMedium },
  stepText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, letterSpacing: 0.5 },

  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 22 },
  stepPill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderColor: colors.greenD, backgroundColor: colors.greenSub },
  stepPillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.greenD },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  progressBarFill: { width: '100%', height: '100%', backgroundColor: colors.green, borderRadius: 2 },

  title: { fontFamily: fonts.heading, fontSize: 26, color: colors.ink, letterSpacing: -1, textAlign: 'center', marginBottom: 6 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, lineHeight: 20, textAlign: 'center', marginBottom: 50 },

  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: 24 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.border },
  dotFilled: { backgroundColor: colors.green },
  dotError: { backgroundColor: colors.red },

  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0, top: 0, left: 0 },

  statusRow: { height: 22, alignItems: 'center', justifyContent: 'center' },
  hintText: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.ink3 },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  errorText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.red },
});
