import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { useProfile } from '../lib/useProfile';
import { getTierInfo } from '../lib/tier';
import Reveal from '../components/Reveal';

/* ─────────────────────────── helpers ─────────────────────────── */

function formatNaira(n) {
  const v = Math.round(Number(n) || 0);
  return `₦${v.toLocaleString('en-NG')}`;
}

/* ─────────────────────────── screen ─────────────────────────── */

export default function VerificationStatus({ navigation }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);

  const { profile, isLoading, refresh } = useProfile();

  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(true);

  const loadUsage = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) return;

      const { data, error } = await supabase.rpc('get_monthly_transaction_volume', {
        p_user_id: uid,
      });
      if (error) throw error;
      setUsage(Number(data) || 0);
    } catch (e) {
      console.error('[VerificationStatus] usage load failed:', e);
      setUsage(0);
    } finally {
      setUsageLoading(false);
    }
  }, []);

  // Refresh usage AND the profile on focus, so returning from the upgrade flow
  // reflects the new kyc_status (e.g. flips the CTA to "Under review").
  useFocusEffect(useCallback(() => { loadUsage(); refresh(); }, [loadUsage, refresh]));

  if (isLoading || !profile) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  // Tier 2 is granted ONLY by staff approval, so the unlimited state is driven
  // by profiles.kyc_status — never inferred client-side from uploaded docs.
  const kyc = profile.kyc_status || 'none';
  const approved = kyc === 'approved';

  // The checklist still uses the shared lib/tier helper for its check marks.
  const { tier2Items, tier2DoneCount, tier2Total, hasBvn } = getTierInfo(profile);

  const effectiveTier = approved ? 2 : hasBvn ? 1 : 0;
  const isTier2 = approved;

  const used = usage || 0;
  const tier1Cap = 100000;
  const remaining = Math.max(tier1Cap - used, 0);

  const heroDescription =
    effectiveTier === 2
      ? 'You can contribute and receive payouts with no monthly limit.'
      : effectiveTier === 1
      ? `You can contribute and receive payouts up to ${formatNaira(tier1Cap)} per month. Upgrade to Tier 2 to lift the cap entirely.`
      : 'Your account is restricted. Add your BVN to start transacting.';

  const heroTierLabel = effectiveTier === 2 ? 'Tier 2 — Full KYC' : effectiveTier === 1 ? 'Tier 1 — Verified' : 'Account Restricted';

  const handleUpgrade = () => navigation.navigate('Tier2Upgrade');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Verification status</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero card — soft tinted background, no gradient, matches Figma */}
        <Reveal index={0}>
          <View style={styles.heroCard}>
            <View style={styles.heroIconWrap}>
              <Feather name="shield" size={18} color={colors.posText} />
            </View>
            <View style={styles.heroTextBlock}>
              <Text style={styles.heroTier}>{heroTierLabel}</Text>
              <Text style={styles.heroSub}>Your current verification level</Text>
            </View>
          </View>
          <Text style={styles.heroDescription}>{heroDescription}</Text>
        </Reveal>

        {/* Rejected — show the reason and let them resubmit below. */}
        {kyc === 'rejected' && (
          <Reveal index={1}>
            <View style={styles.rejectCard}>
              <Feather name="alert-triangle" size={14} color={colors.red} style={{ marginTop: 1 }} />
              <Text style={styles.rejectText}>
                Your Tier 2 submission was declined
                {profile.kyc_rejection_reason ? `: ${profile.kyc_rejection_reason}` : '.'}
                {' '}You can resubmit below.
              </Text>
            </View>
          </Reveal>
        )}

        {/* Monthly usage — small, only when tier 1 (Tier 2 is unlimited) */}
        {effectiveTier === 1 && (
          <Reveal index={2}>
            <View style={styles.usageRow}>
              <View style={styles.usageBarTrack}>
                <View
                  style={[
                    styles.usageBarFill,
                    { width: `${Math.min((used / tier1Cap) * 100, 100)}%` },
                  ]}
                />
              </View>
              <Text style={styles.usageText}>
                {usageLoading
                  ? 'Loading usage…'
                  : `${formatNaira(used)} used of ${formatNaira(tier1Cap)} · ${formatNaira(remaining)} left`}
              </Text>
            </View>
          </Reveal>
        )}

        {/* All tiers */}
        <Reveal index={3}>
          <Text style={styles.sectionLabel}>ALL TIERS</Text>

          {/* Tier 1 card */}
          <View style={styles.tierCard}>
            <View style={styles.tierTopRow}>
              <Text style={styles.tierTitle}>Tier 1 — Basic</Text>
              {effectiveTier >= 1 ? (
                <View style={styles.donePill}>
                  <Feather name="check" size={10} color={colors.posText} />
                  <Text style={styles.donePillText}>Done</Text>
                </View>
              ) : (
                <View style={styles.upgradePill}>
                  <Text style={styles.upgradePillText}>Pending</Text>
                </View>
              )}
            </View>

            <Text style={styles.tierReq}>Requires phone number + BVN</Text>

            <View style={styles.dashedRule} />

            <View style={styles.tierStatsRow}>
              <View>
                <Text style={styles.tierStatLabel}>MONTHLY LIMIT</Text>
                <Text style={styles.tierStatValue}>{formatNaira(tier1Cap)}</Text>
              </View>
            </View>
          </View>

          {/* Tier 2 card */}
          <View style={styles.tierCard}>
            <View style={styles.tierTopRow}>
              <Text style={styles.tierTitle}>Tier 2 — Full KYC</Text>
              {isTier2 ? (
                <View style={styles.donePill}>
                  <Feather name="check" size={10} color={colors.posText} />
                  <Text style={styles.donePillText}>Done</Text>
                </View>
              ) : (
                <View style={styles.upgradePill}>
                  <Text style={styles.upgradePillText}>
                    {tier2DoneCount} of {tier2Total}
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.tierReq}>
              Requires NIN + address proof (utility bill) + selfie verification
            </Text>

            {/* Checklist of tier 2 requirements */}
            <View style={styles.checklist}>
              {tier2Items.map((item) => (
                <View key={item.label} style={styles.checklistRow}>
                  <View style={[
                    styles.checkDot,
                    item.done && styles.checkDotDone,
                  ]}>
                    {item.done && <Feather name="check" size={10} color="#fff" />}
                  </View>
                  <Text style={[
                    styles.checklistLabel,
                    item.done && styles.checklistLabelDone,
                  ]}>
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.dashedRule} />

            <View style={styles.tierStatsRow}>
              <View>
                <Text style={styles.tierStatLabel}>MONTHLY LIMIT</Text>
                <Text style={styles.tierStatValue}>Unlimited</Text>
              </View>
            </View>
          </View>
        </Reveal>

        {/* Unlock info card */}
        <Reveal index={4}>
          <View style={styles.infoCard}>
            <Feather name="shield" size={14} color={colors.blueD} style={{ marginTop: 1 }} />
            <Text style={styles.infoText}>
              Tier 2 unlocks unlimited circles and unlimited monthly transaction
              limits, plus faster payouts for trusted members.
            </Text>
          </View>
        </Reveal>
      </ScrollView>

      {/* Bottom CTA — driven by kyc_status. Hidden once approved (Tier 2). */}
      {!approved && (
        <View style={styles.ctaBar}>
          {kyc === 'pending' ? (
            <View style={[styles.ctaBtn, styles.ctaBtnDisabled]}>
              <Feather name="clock" size={16} color={colors.ink3} />
              <Text style={styles.ctaTextDisabled}>Under review</Text>
            </View>
          ) : (
            <Pressable
              onPress={handleUpgrade}
              style={({ pressed }) => [styles.ctaBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.ctaText}>
                {kyc === 'rejected' ? 'Resubmit documents' : 'Upgrade to Tier 2'}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors, isDark) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  /* Header */
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },

  scroll: { paddingHorizontal: 20, paddingBottom: 28 },

  /* Hero — pale-green soft card with icon + tier text */
  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: isDark ? colors.greenSub : '#E7F8EE',
    borderWidth: colors.hairline, borderColor: isDark ? colors.greenB : '#C5E8D2',
    borderRadius: 16,
    paddingHorizontal: 14, paddingTop: 14,
    paddingBottom: 14,
  },
  heroIconWrap: {
    width: 38, height: 38, borderRadius: 11,
    backgroundColor: 'rgba(26,122,79,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroTextBlock: { flex: 1 },
  heroTier: { fontFamily: fonts.bodyBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.3 },
  heroSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, letterSpacing: -0.1 },
  heroDescription: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 4,
    fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2,
    lineHeight: 18, letterSpacing: -0.1,
  },

  /* Usage strip — thin progress + caption */
  usageRow: {
    marginTop: 10, paddingHorizontal: 14,
  },
  usageBarTrack: {
    height: 5, borderRadius: 3,
    backgroundColor: 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
  },
  usageBarFill: {
    height: '100%', backgroundColor: colors.greenD,
    borderRadius: 3,
  },
  usageText: {
    marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 11.5,
    color: colors.ink3, letterSpacing: -0.1,
  },

  /* Section label */
  sectionLabel: {
    marginTop: 18, marginBottom: 8,
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3,
    letterSpacing: 0.6,
  },

  /* Tier card */
  tierCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 14,
    marginBottom: 10,
  },
  tierTopRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  tierTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
  donePill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8,
    backgroundColor: colors.greenSub,
  },
  donePillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.posText, letterSpacing: -0.1 },
  upgradePill: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
    backgroundColor: colors.green,
  },
  upgradePillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.onGreen, letterSpacing: -0.1 },
  tierReq: {
    marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17,
  },

  /* Checklist (Tier 2) */
  checklist: { marginTop: 10, gap: 6 },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkDot: {
    width: 16, height: 16, borderRadius: 8,
    borderWidth: 1.5, borderColor: colors.borderS,
    backgroundColor: 'transparent',
    alignItems: 'center', justifyContent: 'center',
  },
  checkDotDone: {
    backgroundColor: colors.posText, borderColor: colors.posText,
  },
  checklistLabel: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2 },
  checklistLabelDone: { color: colors.ink, fontFamily: fonts.bodyBold },

  dashedRule: {
    marginTop: 12, marginBottom: 12,
    borderBottomWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(0,0,0,0.10)',
    height: 0,
  },

  tierStatsRow: { flexDirection: 'row' },
  tierStatLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink3, letterSpacing: 0.5,
  },
  tierStatValue: {
    marginTop: 3, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2,
  },

  /* Info card */
  infoCard: {
    marginTop: 4,
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.blueSub,
    borderRadius: 12, padding: 12,
    borderWidth: colors.hairline, borderColor: isDark ? colors.border : '#D2E4FF',
  },
  infoText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    lineHeight: 17, letterSpacing: -0.1,
  },

  /* CTA bar */
  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.border,
  },
  ctaBtn: {
    height: 56, borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen, letterSpacing: -0.3 },
  ctaBtnDisabled: {
    flexDirection: 'row', gap: 8,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
  },
  ctaTextDisabled: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink3, letterSpacing: -0.3 },

  /* Rejected banner */
  rejectCard: {
    marginTop: 12,
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.redSub,
    borderRadius: 12, padding: 12,
    borderWidth: colors.hairline, borderColor: colors.redB,
  },
  rejectText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17 },
});
