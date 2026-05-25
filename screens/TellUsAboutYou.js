import { useState } from 'react';
import {
  View,
  Text,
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

// Convert "12/06/1994" (DD/MM/YYYY) → "1994-06-12" (ISO date for Postgres)
function ddmmyyyyToIso(s) {
  const [dd, mm, yyyy] = s.split('/');
  return `${yyyy}-${mm}-${dd}`;
}

export default function TellUsAboutYouScreen({ navigation }) {
  // TODO: these will come from real BVN lookup later. Hardcoded for now.
  const firstName = 'Franklyn';
  const lastName = 'Raymond';
  const dob = '12/06/1994'; // DD/MM/YYYY format for display

  const [gender, setGender] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const isValid = gender !== null;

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

    // Save the (currently hardcoded) BVN-pulled data + the user-picked gender
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        first_name: firstName,
        last_name: lastName,
        date_of_birth: ddmmyyyyToIso(dob),
        gender,
      })
      .eq('id', user.id);

    setIsLoading(false);

    if (updateError) {
      setError(updateError.message || 'Failed to save your details. Please try again.');
      return;
    }

    navigation.navigate('AddProfilePhoto');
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
          <Text style={styles.stepText}>STEP 4 OF 5</Text>
        </View>

        <View style={styles.progressRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>04</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={styles.progressBarFill} />
          </View>
        </View>

        <Text style={styles.title}>Tell us about you</Text>
        <Text style={styles.subtitle}>
          Some details are pulled from your BVN. Confirm they are correct.
        </Text>

        <View style={styles.nameRow}>
          <View style={styles.halfField}>
            <LabelWithLock text="First Name" locked />
            <View style={styles.lockedInput}>
              <Text style={styles.lockedText}>{firstName}</Text>
            </View>
          </View>

          <View style={styles.halfField}>
            <LabelWithLock text="Last Name" locked />
            <View style={styles.lockedInput}>
              <Text style={styles.lockedText}>{lastName}</Text>
            </View>
          </View>
        </View>

        <View style={styles.field}>
          <LabelWithLock text="Date of Birth" locked />
          <View style={styles.lockedInput}>
            <Text style={styles.lockedText}>{dob}</Text>
          </View>
        </View>

        <View style={styles.field}>
          <LabelWithLock text="Gender" />
          <View style={styles.genderRow}>
            {['Male', 'Female', 'Other'].map((g) => {
              const value = g.toLowerCase();
              const selected = gender === value;
              return (
                <Pressable
                  key={g}
                  onPress={() => {
                    setGender(value);
                    if (error) setError(null);
                  }}
                  disabled={isLoading}
                  style={[
                    styles.genderPill,
                    selected && styles.genderPillActive,
                  ]}
                >
                  <Text style={styles.genderText}>{g}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={{ flex: 1 }} />

        <PrimaryButton
          label={isLoading ? 'Saving...' : 'Continue'}
          onPress={handleContinue}
          disabled={!isValid || isLoading}
        />
      </View>
    </SafeAreaView>
  );
}

function LabelWithLock({ text, locked = false }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{text}</Text>
      {locked && (
        <Feather name="lock" size={11} color={colors.ink3} />
      )}
    </View>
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
  progressBarFill: { width: '80%', height: '100%', backgroundColor: colors.green, borderRadius: 2 },
  title: { fontFamily: fonts.heading, fontSize: 26, color: colors.ink, letterSpacing: -1, marginBottom: 6 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, lineHeight: 20, marginBottom: 28 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  halfField: { width: '48%' },
  field: { marginBottom: 20 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink3 },
  lockedInput: { height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 15, justifyContent: 'center' },
  lockedText: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.ink3 },
  genderRow: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, padding: 4, gap: 4 },
  genderPill: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  genderPillActive: { backgroundColor: colors.green },
  genderText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, marginTop: -8, marginBottom: 12, textAlign: 'center' },
});