import { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';

export default function PhoneNumberScreen({ navigation }) {
  // State: holds the phone number the user types
  const [phone, setPhone] = useState('');
  // Loading + error states for the Supabase call
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Format the phone number with spaces as the user types: "703 740 3346"
  const handlePhoneChange = (text) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    const limited = digitsOnly.slice(0, 10);
    let formatted = limited;
    if (limited.length > 6) {
      formatted = `${limited.slice(0, 3)} ${limited.slice(3, 6)} ${limited.slice(6)}`;
    } else if (limited.length > 3) {
      formatted = `${limited.slice(0, 3)} ${limited.slice(3)}`;
    }
    setPhone(formatted);
    // Clear any previous error when user starts editing again
    if (error) setError(null);
  };

  // Is the phone number long enough to send?
  const isValid = phone.replace(/\s/g, '').length === 10;

  // Send OTP via Supabase, then navigate to VerifyNumber
  const handleSendCode = async () => {
    setError(null);
    setIsLoading(true);

    // Strip spaces, prepend Nigeria country code → E.164 format
    // "801 234 5678" → "+2348012345678"
    const digitsOnly = phone.replace(/\D/g, '');
    const e164Phone = '+234' + digitsOnly;

    const { error: otpError } = await supabase.auth.signInWithOtp({
      phone: e164Phone,
    });

    setIsLoading(false);

    if (otpError) {
      setError(otpError.message);
      return;
    }

    // Pass the E.164 phone forward so VerifyNumber can verify against the same string
    navigation.navigate('VerifyNumber', { phone: e164Phone });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* TOP: back button + step counter */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            hitSlop={8}
          >
            <Text style={styles.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.stepText}>STEP 1 OF 5</Text>
        </View>

        {/* Progress indicator: 01 pill + green progress bar */}
        <View style={styles.progressRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>01</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={styles.progressBarFill} />
          </View>
        </View>

        {/* MIDDLE: headline + subtext + input */}
        <View style={styles.content}>
          <Text style={styles.headline}>What's your number?</Text>
          <Text style={styles.subtext}>
            We'll send you a 6-digit verification code by SMS
          </Text>

          {/* Mobile Number label */}
          <Text style={styles.label}>Mobile Number</Text>

          {/* Input row: country code + phone number */}
          <View style={styles.inputRow}>
            {/* Country code box (static for now) */}
            <View style={styles.countryBox}>
              <Text style={styles.flag}>🇳🇬</Text>
              <Text style={styles.countryCode}>+234</Text>
              <Text style={styles.countryArrow}>⌄</Text>
            </View>

            {/* Phone number input */}
            <TextInput
              style={[styles.phoneInput, isValid && styles.phoneInputFocused]}
              value={phone}
              onChangeText={handlePhoneChange}
              placeholder="700 *** ****"
              placeholderTextColor={colors.ink3}
              keyboardType="phone-pad"
              maxLength={12}
              editable={!isLoading}
            />
          </View>

          {/* Error message (only shows when there's an error) */}
          {error && <Text style={styles.errorText}>{error}</Text>}

          {/* Terms text */}
          <Text style={styles.termsText}>
            By continuing, you agree to{' '}
            <Text style={styles.termsLink}>Terms of Service</Text>
            {' '}and{' '}
            <Text style={styles.termsLink}>Privacy Policy</Text>
          </Text>
        </View>

        {/* BOTTOM: Send Code button + security note */}
        <View style={styles.footer}>
          <PrimaryButton
            label={isLoading ? 'Sending...' : 'Send Code'}
            disabled={!isValid || isLoading}
            onPress={handleSendCode}
          />
          <Text style={styles.securityNote}>
            🔒  Your number is encrypted end-to-end
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 24,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 22,
    color: colors.ink,
    marginTop: -4,
    fontFamily: fonts.bodyBold,
  },
  stepText: {
    fontSize: 11,
    fontFamily: fonts.bodySemiBold,
    color: colors.ink3,
    letterSpacing: 1.5,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 28,
  },
  stepPill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.greenD,
  },
  stepPillText: {
    fontSize: 11,
    fontFamily: fonts.bodyBold,
    color: colors.greenD,
  },
  progressBarBg: {
    flex: 1,
    height: 3,
    backgroundColor: colors.border,
    borderRadius: 2,
  },
  progressBarFill: {
    width: '20%',
    height: 3,
    backgroundColor: colors.green,
    borderRadius: 2,
  },
  content: {
    flex: 1,
  },
  headline: {
    fontSize: 26,
    fontFamily: fonts.heading,
    color: colors.ink,
    marginBottom: 6,
    letterSpacing: -1,
  },
  subtext: {
    fontSize: 14,
    fontFamily: fonts.bodyRegular,
    color: colors.ink2,
    marginBottom: 26,
  },
  label: {
    fontSize: 13,
    fontFamily: fonts.bodyMedium,
    color: colors.ink2,
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  countryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  flag: {
    fontSize: 22,
  },
  countryCode: {
    fontSize: 15,
    fontFamily: fonts.bodySemiBold,
    color: colors.ink,
  },
  countryArrow: {
    fontSize: 14,
    color: colors.ink2,
    marginTop: -4,
  },
  phoneInput: {
    flex: 1,
    height: 56,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    fontSize: 16,
    fontFamily: fonts.bodySemiBold,
    color: colors.ink,
  },
  phoneInputFocused: {
    borderColor: colors.green,
    borderWidth: 2,
  },
  errorText: {
    fontSize: 13,
    fontFamily: fonts.bodyMedium,
    color: colors.red,
    marginBottom: 12,
  },
  termsText: {
    fontSize: 12,
    fontFamily: fonts.bodyRegular,
    color: colors.ink2,
    lineHeight: 18,
  },
  termsLink: {
    color: colors.blueD,
    fontFamily: fonts.bodyMedium,
  },
  footer: {
    paddingBottom: 8,
    alignItems: 'center',
  },
  securityNote: {
    fontSize: 12,
    fontFamily: fonts.bodyMedium,
    color: colors.ink3,
    marginTop: 12,
  },
});