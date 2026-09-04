import { useState, useMemo } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import PremiumAlert from '../components/PremiumAlert';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

export default function PhoneNumberScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // State: holds the phone number the user types
  const [phone, setPhone] = useState('');
  // Loading + error states for the Supabase call
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  // Controls the "number already registered" premium overlay
  const [registeredModal, setRegisteredModal] = useState(false);

  // Format the phone number with spaces as the user types.
  // Accepts BOTH local-with-zero ("0702 740 3346") and without-zero
  // ("702 740 3346"). The leading 0 stays visible; it's stripped later
  // during normalization so both resolve to the same number.
  const handlePhoneChange = (text) => {
    let digitsOnly = text.replace(/[^0-9]/g, '');

    if (digitsOnly.startsWith('0')) {
      // 0 + 10-digit national number -> 11 digits max, grouped 0XXX XXX XXXX
      digitsOnly = digitsOnly.slice(0, 11);
      const a = digitsOnly.slice(0, 4);
      const b = digitsOnly.slice(4, 7);
      const c = digitsOnly.slice(7, 11);
      setPhone([a, b, c].filter(Boolean).join(' '));
    } else {
      // 10-digit national number -> grouped XXX XXX XXXX
      digitsOnly = digitsOnly.slice(0, 10);
      const a = digitsOnly.slice(0, 3);
      const b = digitsOnly.slice(3, 6);
      const c = digitsOnly.slice(6, 10);
      setPhone([a, b, c].filter(Boolean).join(' '));
    }

    // Clear any previous error when user starts editing again
    if (error) setError(null);
  };

  // Reduce whatever the user typed down to the 10-digit national number,
  // dropping an optional leading 0. This is the canonical form we validate
  // and send (after prefixing +234).
  let nationalDigits = phone.replace(/\D/g, '');
  if (nationalDigits.startsWith('0')) {
    nationalDigits = nationalDigits.slice(1);
  }

  // Valid once we have a full 10-digit national number.
  const isValid = nationalDigits.length === 10;

  // Check for duplicate phone, send OTP via Supabase, then navigate to VerifyNumber
  const handleSendCode = async () => {
    setError(null);
    setIsLoading(true);

    // Build E.164 from the normalized national number -> "+2348012345678"
    const e164Phone = '+234' + nationalDigits;

    // 1) Block signup if this number already belongs to a COMPLETED account.
    //    Done before sending an OTP so we don't waste an SMS or overwrite an
    //    existing user's details.
    const { data: alreadyRegistered, error: checkError } = await supabase.rpc(
      'phone_has_account',
      { p_phone: e164Phone }
    );

    if (checkError) {
      setIsLoading(false);
      setError('Could not verify the number. Please try again.');
      return;
    }

    if (alreadyRegistered === true) {
      setIsLoading(false);
      setRegisteredModal(true);
      return;
    }

    // 2) Send the OTP.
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
      <StatusBar style="auto" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* TOP: back button + step counter */}
          <Reveal index={0}>
            <View style={styles.topBar}>
              <TouchableOpacity
                onPress={() => navigation.navigate('Onboarding')}
                style={styles.backButton}
                hitSlop={8}
              >
                <Text style={styles.backArrow}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.stepText}>STEP 1 OF 5</Text>
            </View>
          </Reveal>

          {/* Progress indicator: 01 pill + green progress bar */}
          <Reveal index={1}>
            <View style={styles.progressRow}>
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>01</Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={styles.progressBarFill} />
              </View>
            </View>
          </Reveal>

          {/* MIDDLE: headline + subtext + input */}
          <Reveal index={2}>
            <Text style={styles.headline}>What's your number?</Text>
            <Text style={styles.subtext}>
              We'll send you a 6-digit verification code by SMS
            </Text>
          </Reveal>

          <Reveal index={3}>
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
                placeholder="0700 *** ****"
                placeholderTextColor={colors.ink3}
                keyboardType="phone-pad"
                maxLength={14}
                editable={!isLoading}
              />
            </View>
          </Reveal>

          {/* Error message (only shows when there's an error) */}
          {error && <Text style={styles.errorText}>{error}</Text>}

          {/* Terms text */}
          <Reveal index={4}>
            <Text style={styles.termsText}>
              By continuing, you agree to{' '}
              <Text style={styles.termsLink}>Terms of Service</Text>
              {' '}and{' '}
              <Text style={styles.termsLink}>Privacy Policy</Text>
            </Text>
          </Reveal>
        </ScrollView>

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

      {/* Premium overlay shown when the number is already registered */}
      <PremiumAlert
        visible={registeredModal}
        onRequestClose={() => setRegisteredModal(false)}
        icon="user-check"
        iconTint="green"
        title="Number already registered"
        message="An account already exists with this phone number. Please log in to continue."
        buttons={[
          {
            label: 'Go to Login',
            variant: 'primary',
            onPress: () => {
              setRegisteredModal(false);
              navigation.navigate('Login');
            },
          },
          {
            label: 'Use a different number',
            variant: 'secondary',
            onPress: () => setRegisteredModal(false),
          },
        ]}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    flexGrow: 1,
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
    paddingHorizontal: 24,
    paddingTop: 4,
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
