import { useMemo, useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

import BvnShield from '../assets/bvn-shield.svg';

export default function BvnScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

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
        throw new Error(invokeErr.message || 'Could not reach verification service');
      }

      if (!data?.success) {
        throw new Error(data?.error || 'BVN verification failed');
      }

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
          <Reveal index={0}>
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
          </Reveal>

          <Reveal index={1}>
            <View style={styles.progressRow}>
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>03</Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={styles.progressBarFill} />
              </View>
            </View>
          </Reveal>

          <Reveal index={2}>
            <View style={styles.heroWrap}>
              <BvnShield width={180} height={180} />
            </View>
          </Reveal>

          <Reveal index={3}>
            <Text style={styles.headline}>Enter your BVN</Text>
            <Text style={styles.subtext}>
              Used only to verify your identity and protect every member in your savings circle.
            </Text>
          </Reveal>

          <Reveal index={4}>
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
          </Reveal>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <Reveal index={5}>
            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>ⓘ</Text>
              <Text style={styles.infoText}>
                Your BVN is encrypted and{' '}
                <Text style={styles.infoBold}>never shared</Text>
                {' '}with other users. We use it only for identity verification with the central bank.
              </Text>
            </View>
          </Reveal>

          <Reveal index={6}>
            <Text style={styles.helpText}>
              Don't know your BVN? Dial{' '}
              <Text style={styles.helpCode}>*565*0#</Text>
              {' '}on any network
            </Text>
          </Reveal>
        </ScrollView>

        <View style={styles.footer}>
          <PrimaryButton
            label={isLoading ? 'Verifying with your bank...' : 'Continue'}
            disabled={!isValid || isLoading}
            onPress={handleContinue}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 0 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 16 },
  backButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyBold },
  stepText: { fontSize: 11, fontFamily: fonts.bodySemiBold, color: colors.ink3, letterSpacing: 1.5 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24 },
  stepPill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderColor: colors.greenD },
  stepPillText: { fontSize: 11, fontFamily: fonts.bodyBold, color: colors.greenD },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2 },
  progressBarFill: { width: '60%', height: 3, backgroundColor: colors.green, borderRadius: 2 },
  heroWrap: { alignItems: 'center', marginBottom: 16, marginTop: 4 },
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
