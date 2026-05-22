import { useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';

const PIN_LENGTH = 4;

// Convert a 4-digit PIN into a password that meets Supabase's min-6-char rule.
// Same function lives in LoginScreen so they always agree.
const passwordFromPin = (pin) => `unipurse_v1_${pin}`;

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

export default function CreatePinScreen({ navigation }) {
  const inputRef = useRef(null);
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const strength = useMemo(() => getStrength(pin), [pin]);
  const isComplete = pin.length === PIN_LENGTH;

  const handleChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  };

  const focusInput = () => {
    inputRef.current?.focus();
  };

  const handleSave = async () => {
    if (!isComplete) return;

    setError(null);
    setIsLoading(true);

    // Step 1: Save PIN hash to profiles via set_pin RPC
    const { error: rpcError } = await supabase.rpc('set_pin', { p_pin: pin });

    if (rpcError) {
      setIsLoading(false);
      setError(rpcError.message || 'Failed to save PIN. Please try again.');
      return;
    }

    // Step 2: Set the Supabase auth password (derived from the PIN)
    // This lets the user sign in later with phone + PIN via signInWithPassword
    const { error: passwordError } = await supabase.auth.updateUser({
      password: passwordFromPin(pin),
    });

    setIsLoading(false);

    if (passwordError) {
      setError(passwordError.message || 'Could not finish setting up your PIN.');
      return;
    }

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

        <Text style={styles.title}>Create your PIN</Text>
        <Text style={styles.subtitle}>
          Login to your account. Authorise every payment. Keep it private.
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
                  filled && strength.weak && styles.dotFilledWeak,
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
          editable={!isLoading}
        />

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

        <View style={styles.callout}>
          <Feather name="alert-triangle" size={16} color={colors.amberD} />
          <Text style={styles.calloutText}>
            Avoid birthdays, 1234, or repeating numbers.
          </Text>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={{ flex: 1 }} />

        <PrimaryButton
          label={isLoading ? 'Saving...' : 'Save PIN'}
          onPress={handleSave}
          disabled={!isComplete || isLoading}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, lineHeight: 20, textAlign: 'center', marginBottom: 40 },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: 36 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.border },
  dotFilled: { backgroundColor: colors.green },
  dotFilledWeak: { backgroundColor: colors.amber },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0, top: 0, left: 0 },
  strengthBlock: { marginBottom: 20 },
  strengthBars: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  strengthBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  strengthBarFilled: { backgroundColor: colors.green },
  strengthBarWeak: { backgroundColor: colors.amber },
  strengthLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  strengthLabelLeft: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  strengthLabelRight: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: colors.ink3 },
  callout: { backgroundColor: colors.amberSub, borderWidth: 1, borderColor: colors.amber, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  calloutText: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.ink, flex: 1 },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, textAlign: 'center', marginTop: 12 },
});