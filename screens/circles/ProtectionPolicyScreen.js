import { useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';

import WizardHeader from '../../components/WizardHeader';
import PrimaryButton from '../../components/PrimaryButton';
import Reveal from '../../components/Reveal';
import { useNewCircle, formatNaira } from './NewCircleContext';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/fonts';

const RECOVERY_STEPS = [
  'Auto-cover the shortfall period from the pool',
  'Contact defaulter by SMS & phone',
  'Report BVN to credit bureaus after 14 days',
  'Pursue legal recovery above ₦50,000',
];

export default function ProtectionPolicyScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { draft, calc } = useNewCircle();
  const insurancePct = Math.round(draft.insuranceRate * 100);
  const periodWord =
    draft.cadence === 'weekly' ? 'week'
    : draft.cadence === 'monthly' ? 'month'
    : draft.cadence === 'custom' ? `${draft.interval_days}-day cycle`
    : 'day';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerWrap}>
        <WizardHeader title="New Circle" step={3} totalSteps={4} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero: Protected by the UniPurse Pool */}
        <Reveal index={0}>
          <LinearGradient
            colors={isDark ? ['#15231a', colors.surface] : [colors.amberSub, colors.surface]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <View style={styles.heroHeader}>
              <View style={styles.heroIcon}>
                <Feather name="shield" size={20} color={colors.surface} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroTitle}>Protected by the UniPurse Pool</Text>
                <Text style={styles.heroSubtitle}>Member protection · automatic</Text>
              </View>
            </View>
            <Text style={styles.heroBody}>
              <Text style={styles.heroBodyBold}>
                {`${insurancePct}% of every contribution`}
              </Text>
              {` is held in a shared insurance pool that auto-covers any missed payments. If the cycle ends with no defaults, every member gets their share refunded.`}
            </Text>
          </LinearGradient>
        </Reveal>

        {/* Insurance Rate */}
        <Reveal index={1}>
          <Text style={styles.sectionLabel}>INSURANCE RATE</Text>
          <View style={styles.rowCard}>
            <View style={[styles.rowIcon, { backgroundColor: colors.amber }]}>
              <Feather name="lock" size={14} color={colors.surface} />
            </View>
            <Text style={styles.rowText}>
              <Text style={styles.rowTextBold}>{`${insurancePct}%`}</Text>
              {` of every contribution · ${formatNaira(calc.insuranceCut)} per member per ${periodWord}`}
            </Text>
          </View>
        </Reveal>

        {/* Default Recovery */}
        <Reveal index={2}>
          <Text style={styles.sectionLabel}>DEFAULT RECOVERY (ALWAYS ON)</Text>
          <View style={{ gap: 5 }}>
            {RECOVERY_STEPS.map((step) => (
              <View key={step} style={styles.rowCard}>
                <View style={[styles.rowIcon, { backgroundColor: colors.green }]}>
                  <Feather name="check" size={14} color={colors.onGreen} />
                </View>
                <Text style={styles.rowText}>{step}</Text>
              </View>
            ))}
          </View>
        </Reveal>

        {/* UCR card */}
        <Reveal index={3}>
          <View style={styles.ucrCard}>
            <View style={styles.ucrHeader}>
              <View style={styles.ucrIcon}>
                <Feather name="briefcase" size={18} color={colors.surface} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.ucrTitleRow}>
                  <Text style={styles.ucrTitle}>And if the pool isn't enough</Text>
                  <View style={styles.ucrBadge}>
                    <Text style={styles.ucrBadgeText}>UCR</Text>
                  </View>
                </View>
                <Text style={styles.ucrBody}>
                  The UniPurse Central Reserve covers any shortfall. Funded by UniPurse alone, never
                  from members' contributions.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => {
                // TODO: navigate to UCR explainer screen (89 · UCR protection explainer)
              }}
              activeOpacity={0.7}
              style={styles.ucrLink}
            >
              <Text style={styles.ucrLinkText}>Learn how the UCR works</Text>
              <Feather name="chevron-right" size={12} color={colors.blueD} />
            </TouchableOpacity>
          </View>
        </Reveal>

        {/* Locked terms notice */}
        <Reveal index={4}>
          <View style={styles.noticeCard}>
            <View style={{ marginTop: 2 }}>
              <Feather name="info" size={16} color={colors.blueD} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeTitle}>
                Heads up — circle terms are locked once you create
              </Text>
              <Text style={styles.noticeBody}>
                To keep things fair for every member, the details you've set — contribution amount,
                frequency, schedule, payout order, member count, and insurance rate{' '}
                <Text style={styles.noticeBold}>cannot</Text> be edited once the circle is created.
                They stay fixed until the full cycle is completed. You can still manage your circle
                day to day: send reminders, assign payout slots, and disburse payouts. Only the core
                terms are locked.
              </Text>
              <Text style={styles.noticeBody}>
                Please review everything carefully before continuing. As the circle leader, you're
                responsible for member eligibility.{' '}
                <Text style={styles.noticeBold}>Only invite people you trust.</Text>
              </Text>
            </View>
          </View>
        </Reveal>

        <Reveal index={5}>
          <View style={styles.cta}>
            <PrimaryButton
              label="Continue"
              onPress={() => navigation.navigate('InviteMembers')}
            />
          </View>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  headerWrap: { paddingHorizontal: 20, paddingTop: 8 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 14 },

  /* Hero */
  heroCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: colors.hairline,
    borderColor: colors.amber,
  },
  heroHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  heroIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
  },
  heroSubtitle: {
    marginTop: 2,
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: colors.ink2,
  },
  heroBody: {
    marginTop: 14,
    fontFamily: fonts.bodyRegular,
    fontSize: 13,
    color: colors.ink2,
  },
  heroBodyBold: {
    fontFamily: fonts.bodyBold,
    color: colors.ink,
  },

  /* Section labels */
  sectionLabel: {
    marginTop: 14,
    marginBottom: 5,
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.ink3,
    letterSpacing: 1.1,
  },

  /* Generic row card */
  rowCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowIcon: {
    width: 25,
    height: 25,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink,
  },
  rowTextBold: { fontFamily: fonts.bodyBold },

  /* UCR card */
  ucrCard: {
    marginTop: 10,
    backgroundColor: colors.blueSub,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  ucrHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ucrIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ucrTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ucrTitle: {
    fontFamily: fonts.heading,
    fontSize: 14,
    color: colors.ink,
  },
  ucrBadge: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ucrBadgeText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 8,
    color: colors.blueD,
    letterSpacing: 0.48,
  },
  ucrBody: {
    marginTop: 5,
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink2,
    lineHeight: 16,
  },
  ucrLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 48,
    paddingTop: 8,
  },
  ucrLinkText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.blueD,
  },

  /* Notice card */
  noticeCard: {
    marginTop: 10,
    backgroundColor: colors.blueSub,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    gap: 12,
  },
  noticeTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.ink,
  },
  noticeBody: {
    marginTop: 8,
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: colors.ink,
  },
  noticeBold: { fontFamily: fonts.bodySemiBold },

  cta: { marginTop: 28 },
});
