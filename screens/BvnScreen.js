import { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';

export default function BvnScreen({ navigation }) {
  const [bvn, setBvn] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleBvnChange = (text) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    const limited = digitsOnly.slice(0, 11);
    setBvn(limited);
    if (error) setError(null);
  };

  const displayValue = bvn.split('').join(' ');
  const isValid = bvn.length === 11;
  const counter = `${bvn.length}/11`;

  // On Continue: call our Supabase Edge Function which talks to Paystack,
  // verifies the BVN, and writes the returned name + DOB into the profile.
  // We don't write to profiles directly here — the function does it
  // server-side using the service role key so bvn_verified can be set.
  const handleContinue = async () => {
    if (!isValid) return;
    setError(null);
    setIsLoading(true);

    try {
      const { data, error: invokeErr } = await supabase.functions.invoke(
        'verify-bvn',
        { body: { bvn } }
      );

      if (invokeErr) {
        // Network or function-level error
        throw new Error(invokeErr.message || 'Could not reach verification service');
      }

      if (!data?.success) {
        // Function returned a 400 with a known error message
        throw new Error(data?.error || 'BVN verification failed');
      }

      // All good — function has already saved everything to the profile.
      // TellUsAboutYou will read the saved values when it mounts.
      navigation.navigate('NinScreen');
    } catch (e) {
      setError(e.message || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={8}
        >
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.stepText}>STEP 3 OF 5</Text>
      </View>

      <View style={styles.progressRow}>
        <View style={styles.stepPill}>
          <Text style={styles.stepPillText}>03</Text>
        </View>
        <View style={styles.progressBarBg}>
          <View style={styles.progressBarFill} />
        </View>
      </View>

      <View style={styles.heroWrap}>
        <View style={styles.heroDashedCircle}>
          <View style={styles.heroSquare}>
            <Text style={styles.heroShield}>🛡️</Text>
          </View>
        </View>
      </View>

      <Text style={styles.headline}>Enter your BVN</Text>
      <Text style={styles.subtext}>
        Used only to verify your identity and protect every member in your savings circle.
      </Text>

      <View style={styles.labelRow}>
        <Text style={styles.label}>Bank Verification Number</Text>
        <Text style={styles.counter}>{counter}</Text>
      </View>

      <TextInput
        style={[styles.input, isValid && styles.inputFocused]}
        value={displayValue}
        onChangeText={handleBvnChange}
        placeholder="2 2 1   4 4 8 8   3"
        placeholderTextColor={colors.ink3}
        keyboardType="number-pad"
        maxLength={21}
        editable={!isLoading}
      />

      {error && <Text style={styles.errorText}>{error}</Text>}

      <View style={styles.infoCard}>
        <Text style={styles.infoIcon}>ⓘ</Text>
        <Text style={styles.infoText}>
          Your BVN is encrypted and{' '}
          <Text style={styles.infoBold}>never shared</Text>
          {' '}with other users. We use it only for identity verification with the central bank.
        </Text>
      </View>

      <Text style={styles.helpText}>
        Don't know your BVN? Dial{' '}
        <Text style={styles.helpCode}>*565*0#</Text>
        {' '}on any network
      </Text>

      <View style={{ flex: 1 }} />

      <PrimaryButton
        label={isLoading ? 'Verifying with your bank...' : 'Continue'}
        disabled={!isValid || isLoading}
        onPress={handleContinue}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, paddingBottom: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 16 },
  backButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyBold },
  stepText: { fontSize: 11, fontFamily: fonts.bodySemiBold, color: colors.ink3, letterSpacing: 1.5 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24 },
  stepPill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderColor: colors.greenD },
  stepPillText: { fontSize: 11, fontFamily: fonts.bodyBold, color: colors.greenD },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2 },
  progressBarFill: { width: '60%', height: 3, backgroundColor: colors.green, borderRadius: 2 },
  heroWrap: { alignItems: 'center', marginBottom: 16 },
  heroDashedCircle: { width: 140, height: 140, borderRadius: 70, borderWidth: 2, borderColor: colors.greenB, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  heroSquare: { width: 100, height: 100, borderRadius: 22, backgroundColor: colors.greenSub, borderWidth: 1.5, borderColor: colors.greenB, alignItems: 'center', justifyContent: 'center' },
  heroShield: { fontSize: 50 },
  headline: { fontSize: 26, fontFamily: fonts.heading, color: colors.ink, textAlign: 'center', marginBottom: 8, letterSpacing: -1 },
  subtext: { fontSize: 14, fontFamily: fonts.bodyRegular, color: colors.ink2, textAlign: 'center', lineHeight: 20, marginBottom: 22, paddingHorizontal: 8 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.ink2 },
  counter: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.ink3 },
  input: { height: 56, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, fontSize: 18, fontFamily: fonts.bodyBold, color: colors.ink, marginBottom: 16, letterSpacing: 1 },
  inputFocused: { borderColor: colors.green, borderWidth: 2 },
  errorText: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.red, marginTop: -8, marginBottom: 12, textAlign: 'center' },
  infoCard: { flexDirection: 'row', gap: 10, backgroundColor: colors.blueSub, padding: 14, borderRadius: 12, marginBottom: 14 },
  infoIcon: { fontSize: 16, color: colors.blueD, marginTop: 1 },
  infoText: { flex: 1, fontSize: 12, fontFamily: fonts.bodyRegular, color: colors.ink2, lineHeight: 18 },
  infoBold: { fontFamily: fonts.bodySemiBold, color: colors.ink },
  helpText: { fontSize: 12, fontFamily: fonts.bodyRegular, color: colors.ink3, textAlign: 'center' },
  helpCode: { fontFamily: fonts.bodyBold, color: colors.ink },
});