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

export default function TellUsAboutYouScreen({ navigation }) {
  // TODO: these will come from BVN lookup later. Hardcoded for now.
  const firstName = 'Franklyn';
  const lastName = 'Raymond';
  const dob = '12/06/1994';

  // Gender is the only thing the user actually picks here
  const [gender, setGender] = useState(null); // 'male' | 'female' | 'other' | null

  const isValid = gender !== null;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Top bar: back button + step text */}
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

        {/* Progress row: 04 pill + bar (80% filled = 4 of 5) */}
        <View style={styles.progressRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>04</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={styles.progressBarFill} />
          </View>
        </View>

        {/* Headline + subtitle */}
        <Text style={styles.title}>Tell us about you</Text>
        <Text style={styles.subtitle}>
          Some details are pulled from your BVN. Confirm they are correct.
        </Text>

        {/* Name row: First Name + Last Name side-by-side (both locked) */}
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

        {/* Date of Birth (full width, locked) */}
        <View style={styles.field}>
          <LabelWithLock text="Date of Birth" locked />
          <View style={styles.lockedInput}>
            <Text style={styles.lockedText}>{dob}</Text>
          </View>
        </View>

        {/* Gender segmented toggle (the only interactive field) */}
        <View style={styles.field}>
          <LabelWithLock text="Gender" />
          <View style={styles.genderRow}>
            {['Male', 'Female', 'Other'].map((g) => {
              const value = g.toLowerCase();
              const selected = gender === value;
              return (
                <Pressable
                  key={g}
                  onPress={() => setGender(value)}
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

        {/* Spacer pushes the button to the bottom */}
        <View style={{ flex: 1 }} />

        <PrimaryButton
          label="Continue"
          onPress={() => navigation.navigate('AddProfilePhoto')}
          disabled={!isValid}
        />
      </View>
    </SafeAreaView>
  );
}

// Small helper so we don't repeat the label + lock icon five times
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
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
  },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backBtn: {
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
    fontFamily: fonts.bodyMedium,
  },
  stepText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
    letterSpacing: 0.5,
  },

  // Progress row
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 22,
  },
  stepPill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.greenD,
    backgroundColor: colors.greenSub,
  },
  stepPillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.greenD,
  },
  progressBarBg: {
    flex: 1,
    height: 3,
    backgroundColor: colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    width: '80%',
    height: '100%',
    backgroundColor: colors.green,
    borderRadius: 2,
  },

  // Title block
  title: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    letterSpacing: -1,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    lineHeight: 20,
    marginBottom: 28,
  },

  // Form layout
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  halfField: {
    width: '48%',
  },
  field: {
    marginBottom: 20,
  },

  // Labels
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink3,
  },

  // Locked input (read-only field showing BVN data)
  lockedInput: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    justifyContent: 'center',
  },
  lockedText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.ink3,
  },

  // Gender segmented toggle
  genderRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  genderPill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderPillActive: {
    backgroundColor: colors.green,
  },
  genderText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
  },
});