import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

// Convert ISO date "1994-06-12" → "12/06/1994" for display
function isoToDdmmyyyy(iso) {
  if (!iso) return '';
  const [yyyy, mm, dd] = iso.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

export default function TellUsAboutYouScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Profile data loaded from Supabase (populated by BVN verification step)
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [gender, setGender] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Load the profile on mount. The BVN step should have populated
  // first_name, last_name, and date_of_birth before we get here.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const {
          data: { user },
          error: userErr,
        } = await supabase.auth.getUser();
        if (userErr || !user) throw new Error('Session expired');

        // first_name/last_name are safe fields and live on `profiles`.
        // date_of_birth/gender are sensitive and live on `profiles_private`.
        // Read both and merge into the single object this screen expects.
        const [
          { data: safe, error: safeErr },
          { data: priv, error: privErr },
        ] = await Promise.all([
          supabase
            .from('profiles')
            .select('first_name, last_name')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('profiles_private')
            .select('date_of_birth, gender')
            .eq('id', user.id)
            .maybeSingle(),
        ]);

        if (safeErr) throw safeErr;
        if (privErr) throw privErr;
        if (cancelled) return;

        const merged = { ...(safe || {}), ...(priv || {}) };
        setProfile(merged);
        // If gender was previously set, pre-select it
        if (merged.gender) setGender(merged.gender);
      } catch (e) {
        if (!cancelled) {
          setError(e.message || 'Could not load your details');
        }
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isValid = gender !== null;

  const handleContinue = async () => {
    if (!isValid) return;
    setError(null);
    setIsLoading(true);

    try {
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr || !user) throw new Error('Session expired. Please sign in again.');

      // We only set gender here. It lives in the owner-only profiles_private
      // table. Upsert so it works even if the private row doesn't exist yet
      // (date_of_birth/bvn are written there by the verify-bvn flow).
      const { error: updateErr } = await supabase
        .from('profiles_private')
        .upsert({ id: user.id, gender }, { onConflict: 'id' });

      if (updateErr) throw updateErr;

      navigation.navigate('AddProfilePhoto');
    } catch (e) {
      setError(e.message || 'Failed to save your details. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Show loading spinner while we fetch profile data
  if (loadingProfile) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.centerFill}>
          <ActivityIndicator color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  // Defensive: if BVN data is missing (shouldn't happen in normal flow but
  // could if a user manually navigated here), show a clear message
  const firstName = profile?.first_name || '—';
  const lastName = profile?.last_name || '—';
  const dob = profile?.date_of_birth ? isoToDdmmyyyy(profile.date_of_birth) : '—';
  // Only treat the profile as "could not pull your details" when the names are
  // genuinely missing from `profiles` (the real signal the BVN step never ran).
  const missingBvnData = !profile?.first_name || !profile?.last_name;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Reveal index={0}>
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
        </Reveal>

        <Reveal index={1}>
          <View style={styles.progressRow}>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>04</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={styles.progressBarFill} />
            </View>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Text style={styles.title}>Tell us about you</Text>
          <Text style={styles.subtitle}>
            {missingBvnData
              ? 'We could not pull your details. Please go back and verify your BVN.'
              : 'Some details are pulled from your BVN. Confirm they are correct.'}
          </Text>
        </Reveal>

        <Reveal index={3}>
          <View style={styles.nameRow}>
            <View style={styles.halfField}>
              <LabelWithLock text="First Name" locked colors={colors} styles={styles} />
              <View style={styles.lockedInput}>
                <Text style={styles.lockedText}>{firstName}</Text>
              </View>
            </View>

            <View style={styles.halfField}>
              <LabelWithLock text="Last Name" locked colors={colors} styles={styles} />
              <View style={styles.lockedInput}>
                <Text style={styles.lockedText}>{lastName}</Text>
              </View>
            </View>
          </View>
        </Reveal>

        <Reveal index={4}>
          <View style={styles.field}>
            <LabelWithLock text="Date of Birth" locked colors={colors} styles={styles} />
            <View style={styles.lockedInput}>
              <Text style={styles.lockedText}>{dob}</Text>
            </View>
          </View>
        </Reveal>

        <Reveal index={5}>
          <View style={styles.field}>
            <LabelWithLock text="Gender" colors={colors} styles={styles} />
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
                    <Text style={[styles.genderText, selected && styles.genderTextActive]}>{g}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Reveal>

        {error && <Text style={styles.errorText}>{error}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label={isLoading ? 'Saving...' : 'Continue'}
          onPress={handleContinue}
          disabled={!isValid || isLoading || missingBvnData}
        />
      </View>
    </SafeAreaView>
  );
}

function LabelWithLock({ text, locked = false, colors, styles }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{text}</Text>
      {locked && (
        <Feather name="lock" size={11} color={colors.ink3} />
      )}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8 },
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
  genderTextActive: { color: colors.onGreen },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, marginTop: -8, marginBottom: 12, textAlign: 'center' },
});
