import { useState, useEffect, useRef, useMemo } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

export default function VerifyNumberScreen({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Phone arrives in E.164 format from the previous screen, e.g. "+2348012345678"
  const phone = route?.params?.phone || '';
  // 'signup' (default, came from PhoneNumberScreen) or 'login' (came from LoginScreen)
  const mode = route?.params?.mode || 'signup';

  // 6 separate digit slots, starts empty
  const [otp, setOtp] = useState(['', '', '', '', '', '']);

  // Countdown in seconds (60 = 1 minute)
  const [secondsLeft, setSecondsLeft] = useState(60);

  // Loading + error states
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Refs to each input box so we can auto-focus the next one
  const inputs = useRef([]);

  // Countdown timer — runs every second
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  // Format seconds as "00:42"
  const formatTime = (s) => {
    const mins = Math.floor(s / 60).toString().padStart(2, '0');
    const secs = (s % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  // Mask middle of the phone for display: "+234 801 ••• 5678"
  const maskedPhone = (() => {
    const national = phone.replace(/^\+234/, ''); // strip "+234" prefix
    if (national.length < 10) return phone;
    return `+234 ${national.slice(0, 3)} ••• ${national.slice(6)}`;
  })();

  // When user types in a digit box
  const handleChange = (text, index) => {
    const digit = text.replace(/[^0-9]/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    // Clear any previous error when user starts editing again
    if (error) setError(null);

    // Auto-focus the next box if this one was filled
    if (digit && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  // Handle backspace — jump back to previous box if current is empty
  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const isComplete = otp.every((d) => d !== '');

  // Verify the OTP code with Supabase
  const handleVerify = async () => {
    setError(null);
    setIsLoading(true);

    const token = otp.join('');

    const { error: verifyError } = await supabase.auth.verifyOtp({
      phone,
      token,
      type: 'sms',
    });

    setIsLoading(false);

    if (verifyError) {
      setError(verifyError.message);
      // Clear the OTP boxes so the user can retry without backspacing 6 times
      setOtp(['', '', '', '', '', '']);
      inputs.current[0]?.focus();
      return;
    }

    // Success — user is now authenticated.
    if (mode === 'login') {
      // Returning user — wipe stack and go straight to Dashboard
      navigation.reset({
        index: 0,
        routes: [{ name: 'Dashboard' }],
      });
    } else {
      // New signup — continue collecting their KYC info
      navigation.navigate('BvnScreen');
    }
  };

  // Resend a fresh OTP and restart the countdown
  const handleResend = async () => {
    setError(null);
    setIsLoading(true);

    const { error: otpError } = await supabase.auth.signInWithOtp({ phone });

    setIsLoading(false);

    if (otpError) {
      setError(otpError.message);
      return;
    }

    setOtp(['', '', '', '', '', '']);
    setSecondsLeft(60);
    inputs.current[0]?.focus();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="auto" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* TOP: back button + step counter (only show step on signup) */}
          <Reveal index={0}>
            <View style={styles.topBar}>
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={styles.backButton}
                hitSlop={8}
              >
                <Text style={styles.backArrow}>‹</Text>
              </TouchableOpacity>
              {mode === 'signup' && <Text style={styles.stepText}>STEP 2 OF 5</Text>}
            </View>
          </Reveal>

          {/* Progress indicator (only on signup) */}
          {mode === 'signup' && (
            <Reveal index={1}>
              <View style={styles.progressRow}>
                <View style={styles.stepPill}>
                  <Text style={styles.stepPillText}>02</Text>
                </View>
                <View style={styles.progressBarBg}>
                  <View style={styles.progressBarFill} />
                </View>
              </View>
            </Reveal>
          )}

          {/* Headline + masked phone */}
          <Reveal index={2}>
            <Text style={styles.headline}>Verify your number</Text>
            <Text style={styles.subtext}>
              Code sent to <Text style={styles.phoneNumber}>{maskedPhone}</Text>
            </Text>
          </Reveal>

          {/* OTP boxes */}
          <Reveal index={3}>
            <View style={styles.otpRow}>
              {otp.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(el) => (inputs.current[index] = el)}
                  style={[
                    styles.otpBox,
                    digit && styles.otpBoxFilled,
                    error && styles.otpBoxError,
                  ]}
                  value={digit}
                  onChangeText={(text) => handleChange(text, index)}
                  onKeyPress={(e) => handleKeyPress(e, index)}
                  keyboardType="number-pad"
                  maxLength={1}
                  selectTextOnFocus
                  editable={!isLoading}
                />
              ))}
            </View>
          </Reveal>

          {/* Error message (only shows when there's an error) */}
          {error && <Text style={styles.errorText}>{error}</Text>}

          {/* Resend countdown */}
          <Reveal index={4}>
            <View style={styles.resendRow}>
              {secondsLeft > 0 ? (
                <Text style={styles.resendText}>
                  Resend code in <Text style={styles.timerText}>{formatTime(secondsLeft)}</Text>
                </Text>
              ) : (
                <TouchableOpacity onPress={handleResend} disabled={isLoading}>
                  <Text style={styles.resendActive}>
                    {isLoading ? 'Sending...' : 'Resend code'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Reveal>

          {/* Verify button */}
          <Reveal index={5}>
            <View style={styles.buttonWrap}>
              <PrimaryButton
                label={isLoading ? 'Verifying...' : 'Verify'}
                disabled={!isComplete || isLoading}
                onPress={handleVerify}
              />
            </View>
          </Reveal>
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingBottom: 24,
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
    marginBottom: 18,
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
    width: '40%',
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
    marginBottom: 28,
  },
  phoneNumber: {
    fontFamily: fonts.bodySemiBold,
    color: colors.ink,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  otpBox: {
    width: 52,
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    fontSize: 24,
    fontFamily: fonts.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  otpBoxFilled: {
    borderColor: colors.borderS,
  },
  otpBoxError: {
    borderColor: colors.red,
    borderWidth: 2,
  },
  errorText: {
    fontSize: 13,
    fontFamily: fonts.bodyMedium,
    color: colors.red,
    marginBottom: 12,
    textAlign: 'center',
  },
  resendRow: {
    alignItems: 'center',
    marginBottom: 32,
    marginTop: 8,
  },
  resendText: {
    fontSize: 13,
    fontFamily: fonts.bodyMedium,
    color: colors.ink2,
  },
  timerText: {
    fontFamily: fonts.bodyBold,
    color: colors.ink,
  },
  resendActive: {
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
    color: colors.greenD,
  },
  buttonWrap: {
    alignItems: 'center',
  },
});
