import { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';

export default function NinScreen({ navigation }) {
  const [nin, setNin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleNinChange = (text) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    setNin(digitsOnly.slice(0, 11));
    if (error) setError(null);
  };

  const displayValue = (() => {
    if (!nin) return '';
    const parts = [];
    if (nin.length > 0) parts.push(nin.slice(0, 3));
    if (nin.length > 3) parts.push(nin.slice(3, 6));
    if (nin.length > 6) parts.push(nin.slice(6, 10));
    if (nin.length > 10) parts.push(nin.slice(10, 11));
    return parts.join('  ');
  })();

  const isValid = nin.length === 11;
  const counter = `${nin.length}/11`;

  // Continue: save NIN to Supabase, then navigate
  const handleContinue = async () => {
    if (!isValid) return;
    setError(null);
    setIsLoading(true);

    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      setIsLoading(false);
      setError('Session expired. Please sign in again.');
      return;
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ nin })
      .eq('id', user.id);

    setIsLoading(false);

    if (updateError) {
      setError(updateError.message || 'Failed to save NIN. Please try again.');
      return;
    }

    navigation.navigate('TellUsAboutYou');
  };

  // Skip: don't touch NIN in DB, just navigate
  const handleSkip = () => {
    navigation.navigate('TellUsAboutYou');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            hitSlop={8}
          >
            <Text style={styles.backArrow}>‹</Text>
          </TouchableOpacity>
          <View style={styles.optionalPill}>
            <Text style={styles.optionalText}>OPTIONAL</Text>
          </View>
        </View>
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
        <View style={styles.idCard}>
          <View style={styles.idPhotoBox} />
          <View style={styles.idLineAmber} />
          <View style={styles.idLineBlue} />
          <View style={styles.idChip} />
        </View>
      </View>

      <Text style={styles.headline}>Add your NIN</Text>
      <Text style={styles.subtext}>
        Your National Identification Number helps us keep everyone in{' '}
        <Text style={styles.brandText}>UniPurse</Text>
        {' '}community safe.
      </Text>

      <View style={styles.labelRow}>
        <Text style={styles.label}>National Identification Number</Text>
        <Text style={styles.counter}>{counter}</Text>
      </View>

      <TextInput
        style={[styles.input, isValid && styles.inputFocused]}
        value={displayValue}
        onChangeText={handleNinChange}
        placeholder="1 2 3   4 5 6   7 8 9 0   1"
        placeholderTextColor={colors.ink3}
        keyboardType="number-pad"
        maxLength={17}
        editable={!isLoading}
      />

      {error && <Text style={styles.errorText}>{error}</Text>}

      <View style={styles.infoCard}>
        <Text style={styles.infoIcon}>ⓘ</Text>
        <Text style={styles.infoText}>
          Skipping this step limits circle creation and payouts above{' '}
          <Text style={styles.infoBold}>₦50,000</Text>
          . You can add this later in Settings.
        </Text>
      </View>

      <Text style={styles.helpText}>
        Don't know your NIN? Dial{' '}
        <Text style={styles.helpCode}>*346#</Text>
        {' '}on any network
      </Text>

      <View style={{ flex: 1 }} />

      <PrimaryButton
        label={isLoading ? 'Saving...' : 'Continue'}
        disabled={!isValid || isLoading}
        onPress={handleContinue}
      />
      <TouchableOpacity
        onPress={handleSkip}
        style={styles.skipButton}
        hitSlop={8}
        disabled={isLoading}
      >
        <Text style={styles.skipText}>Skip for now</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, paddingBottom: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 16 },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyBold },
  optionalPill: { backgroundColor: colors.amberSub, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8 },
  optionalText: { fontSize: 10, fontFamily: fonts.bodyBold, color: colors.amberD, letterSpacing: 1 },
  stepText: { fontSize: 11, fontFamily: fonts.bodySemiBold, color: colors.ink3, letterSpacing: 1.5 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24 },
  stepPill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderColor: colors.greenD },
  stepPillText: { fontSize: 11, fontFamily: fonts.bodyBold, color: colors.greenD },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2 },
  progressBarFill: { width: '60%', height: 3, backgroundColor: colors.green, borderRadius: 2 },
  heroWrap: { alignItems: 'center', marginBottom: 14 },
  idCard: { width: 200, height: 120, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 16, transform: [{ rotate: '-4deg' }] },
  idPhotoBox: { width: 36, height: 28, borderRadius: 4, backgroundColor: '#f4e8b8', marginBottom: 10 },
  idLineAmber: { width: 130, height: 4, borderRadius: 2, backgroundColor: '#ffb4a8', marginBottom: 6, marginLeft: 10 },
  idLineBlue: { width: 100, height: 4, borderRadius: 2, backgroundColor: '#b8e4e4', marginLeft: 10 },
  idChip: { width: 24, height: 18, borderRadius: 3, backgroundColor: colors.green, position: 'absolute', bottom: 14, right: 14 },
  headline: { fontSize: 26, fontFamily: fonts.heading, color: colors.ink, textAlign: 'center', marginBottom: 8, letterSpacing: -1 },
  subtext: { fontSize: 14, fontFamily: fonts.bodyRegular, color: colors.ink2, textAlign: 'center', lineHeight: 20, marginBottom: 22, paddingHorizontal: 8 },
  brandText: { fontFamily: fonts.bodyBold, color: colors.greenD },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.ink2 },
  counter: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.ink3 },
  input: { height: 56, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, fontSize: 18, fontFamily: fonts.bodyBold, color: colors.ink, marginBottom: 16, letterSpacing: 1 },
  inputFocused: { borderColor: colors.green, borderWidth: 2 },
  errorText: { fontSize: 13, fontFamily: fonts.bodyMedium, color: colors.red, marginTop: -8, marginBottom: 12, textAlign: 'center' },
  infoCard: { flexDirection: 'row', gap: 10, backgroundColor: colors.blueSub, padding: 14, borderRadius: 12, marginBottom: 14 },
  infoIcon: { fontSize: 16, color: colors.blueD, marginTop: 1 },
  infoText: { flex: 1, fontSize: 12, fontFamily: fonts.bodyRegular, color: colors.ink2, lineHeight: 18 },
  infoBold: { fontFamily: fonts.bodyBold, color: colors.ink },
  helpText: { fontSize: 12, fontFamily: fonts.bodyRegular, color: colors.ink3, textAlign: 'center' },
  helpCode: { fontFamily: fonts.bodyBold, color: colors.ink },
  skipButton: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16, marginTop: 4 },
  skipText: { fontSize: 14, fontFamily: fonts.bodySemiBold, color: colors.ink, textDecorationLine: 'underline' },
});