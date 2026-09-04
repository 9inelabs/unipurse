import { useState, useRef, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Image,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

const PIN_LENGTH = 4;

// Must match the same function in CreatePIN.js
const passwordFromPin = (pin) => `unipurse_v1_${pin}`;

export default function LoginScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const pinInputRef = useRef(null);

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Accepts BOTH local-with-zero ("0702 740 3346") and without-zero
  // ("702 740 3346"). The leading 0 stays visible; it's stripped later
  // during normalization so both resolve to the same number.
  const handlePhoneChange = (text) => {
    let digitsOnly = text.replace(/[^0-9]/g, '');

    if (digitsOnly.startsWith('0')) {
      // 0 + 10-digit national number → 11 digits max, grouped 0XXX XXX XXXX
      digitsOnly = digitsOnly.slice(0, 11);
      const a = digitsOnly.slice(0, 4);
      const b = digitsOnly.slice(4, 7);
      const c = digitsOnly.slice(7, 11);
      setPhone([a, b, c].filter(Boolean).join(' '));
    } else {
      // 10-digit national number → grouped XXX XXX XXXX
      digitsOnly = digitsOnly.slice(0, 10);
      const a = digitsOnly.slice(0, 3);
      const b = digitsOnly.slice(3, 6);
      const c = digitsOnly.slice(6, 10);
      setPhone([a, b, c].filter(Boolean).join(' '));
    }

    if (error) setError(null);
  };

  const handlePinChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  };

  // Reduce whatever the user typed down to the 10-digit national number,
  // dropping an optional leading 0. This is the canonical form we validate
  // and send (after prefixing +234).
  let nationalDigits = phone.replace(/\D/g, '');
  if (nationalDigits.startsWith('0')) {
    nationalDigits = nationalDigits.slice(1);
  }

  const phoneValid = nationalDigits.length === 10;
  const pinComplete = pin.length === PIN_LENGTH;
  const canSubmit = phoneValid && pinComplete;

  const handleSignIn = async () => {
    if (!canSubmit) return;
    setError(null);
    setIsLoading(true);

    const e164Phone = '+234' + nationalDigits;

    const { error: signInError } = await supabase.auth.signInWithPassword({
      phone: e164Phone,
      password: passwordFromPin(pin),
    });

    setIsLoading(false);

    if (signInError) {
      // Most common: wrong PIN or unknown phone. Show one friendly message either way.
      setError('Invalid phone number or PIN. Please try again.');
      setPin('');
      setTimeout(() => pinInputRef.current?.focus(), 100);
      return;
    }

    // DEV ONLY — temporary access-token dump for manual testing. REMOVE BEFORE SHIP.
    if (__DEV__) {
      console.log('ACCESS_TOKEN', (await supabase.auth.getSession()).data.session?.access_token);
    }

    // Success — wipe stack and land on Dashboard
    navigation.reset({
      index: 0,
      routes: [{ name: 'Dashboard' }],
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="auto" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Reveal index={0}>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backButton}
              hitSlop={8}
            >
              <Text style={styles.backArrow}>‹</Text>
            </TouchableOpacity>
          </View>
        </Reveal>

        <View style={styles.content}>
          <Reveal index={1}>
            <View style={styles.logoWrap}>
              <Image
                source={require('../assets/logo.png')}
                style={styles.logoImg}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.headline}>Welcome back</Text>
            <Text style={styles.subtext}>
              Sign in with your phone number and PIN
            </Text>
          </Reveal>

          <Reveal index={2}>
            {/* Phone */}
            <Text style={styles.label}>Mobile Number</Text>
            <View style={styles.inputRow}>
              <View style={styles.countryBox}>
                <Text style={styles.flag}>🇳🇬</Text>
                <Text style={styles.countryCode}>+234</Text>
                <Text style={styles.countryArrow}>⌄</Text>
              </View>
              <TextInput
                style={[styles.phoneInput, phoneValid && styles.phoneInputFocused]}
                value={phone}
                onChangeText={handlePhoneChange}
                placeholder="0700 *** ****"
                placeholderTextColor={colors.ink3}
                keyboardType="phone-pad"
                maxLength={14}
                editable={!isLoading}
              />
            </View>
          </Reveal>

          <Reveal index={3}>
            {/* PIN */}
            <Text style={[styles.label, { marginTop: 16 }]}>PIN</Text>
            <Pressable
              style={styles.pinDotsRow}
              onPress={() => pinInputRef.current?.focus()}
            >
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
              ref={pinInputRef}
              value={pin}
              onChangeText={handlePinChange}
              keyboardType="number-pad"
              maxLength={PIN_LENGTH}
              caretHidden
              contextMenuHidden
              style={styles.hiddenInput}
              editable={!isLoading}
            />
          </Reveal>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <Reveal index={4}>
            <View style={styles.signupRow}>
              <Text style={styles.signupText}>Don't have an account? </Text>
              <TouchableOpacity onPress={() => navigation.replace('PhoneNumber')}>
                <Text style={styles.signupLink}>Sign up</Text>
              </TouchableOpacity>
            </View>
          </Reveal>
        </View>

        <View style={styles.footer}>
          <PrimaryButton
            label={isLoading ? 'Signing in...' : 'Sign In'}
            disabled={!canSubmit || isLoading}
            onPress={handleSignIn}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: 24 },
  backButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyBold },

  content: { flex: 1 },
  logoWrap: { alignItems: 'flex-start', marginBottom: 20 },
  logoImg: { width: 72, height: 72 },
  headline: { fontSize: 28, fontFamily: fonts.heading, color: colors.ink, marginBottom: 8, letterSpacing: -1 },
  subtext: { fontSize: 14, fontFamily: fonts.bodyRegular, color: colors.ink2, marginBottom: 32, lineHeight: 20 },

  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.ink2, marginBottom: 8 },

  inputRow: { flexDirection: 'row', gap: 8 },
  countryBox: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 56, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  flag: { fontSize: 22 },
  countryCode: { fontSize: 15, fontFamily: fonts.bodySemiBold, color: colors.ink },
  countryArrow: { fontSize: 14, color: colors.ink2, marginTop: -4 },
  phoneInput: { flex: 1, height: 56, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, fontSize: 16, fontFamily: fonts.bodySemiBold, color: colors.ink },
  phoneInputFocused: { borderColor: colors.green, borderWidth: 2 },

  pinDotsRow: {
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.border },
  dotFilled: { backgroundColor: colors.green },
  dotError: { backgroundColor: colors.red },

  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0, top: 0, left: 0 },

  errorText: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.red, marginTop: 8, marginBottom: 4 },

  signupRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  signupText: { fontSize: 13, fontFamily: fonts.bodyRegular, color: colors.ink2 },
  signupLink: { fontSize: 13, fontFamily: fonts.bodySemiBold, color: colors.greenD },

  footer: { paddingBottom: 8, alignItems: 'center' },
});
