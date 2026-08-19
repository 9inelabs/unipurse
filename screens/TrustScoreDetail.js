import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useProfile } from '../lib/useProfile';
import { useToast } from '../components/Toast';
import Reveal from '../components/Reveal';

/* ─────────────────────────── helpers ─────────────────────────── */

function getTrustLabel(score) {
  if (score >= 90) return 'Trusted';
  if (score >= 70) return 'Excellent';
  if (score >= 40) return 'Good';
  return 'Building';
}

function getTrustColor(score) {
  if (score >= 70) return '#74ff5e';
  if (score >= 40) return '#f59e0b';
  return '#f47171';
}

function formatLastUpdated(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function monthsSince(iso) {
  if (!iso) return 0;
  const start = new Date(iso);
  if (isNaN(start.getTime())) return 0;
  const now = new Date();
  return Math.max(0, (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()));
}

/* ─────────────────────────── circular ring ─────────────────────────── */

function ScoreRing({ score, colors, styles }) {
  const size = 168;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dashOffset = circumference - (clamped / 100) * circumference;
  const ringColor = getTrustColor(clamped);

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size}>
        {/* Track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress arc — rotated so it starts from the top */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringScore}>{Math.round(clamped)}</Text>
        <Text style={[styles.ringLabel, { color: ringColor === '#74ff5e' ? colors.posText : ringColor }]}>
          {getTrustLabel(clamped)}
        </Text>
      </View>
    </View>
  );
}

/* ─────────────────────────── breakdown bar ─────────────────────────── */

function BreakdownRow({ label, value, fillPct, displayValue, color = '#74ff5e', styles }) {
  return (
    <View style={styles.breakRow}>
      <View style={styles.breakLabelRow}>
        <Text style={styles.breakLabel}>{label}</Text>
        <Text style={styles.breakValue}>{displayValue ?? value}</Text>
      </View>
      <View style={styles.breakBarTrack}>
        <View style={[styles.breakBarFill, { width: `${Math.min(fillPct, 100)}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/* ─────────────────────────── screen ─────────────────────────── */

const BENEFITS = [
  { label: 'Join public circles', threshold: 50 },
  { label: 'Lead up to 2 circles', threshold: 70 },
  { label: 'Eligible for micro-loans', threshold: 80 },
  { label: 'Priority customer support', threshold: 90 },
];

export default function TrustScoreDetail({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { profile, isLoading } = useProfile();
  const { show: showToast } = useToast();

  const [breakdown, setBreakdown] = useState({
    onTimePct: null,
    cyclesDone: 0,
    circlesLed: 0,
    disputes: 0,
    tenureMonths: 0,
  });
  const [breakdownLoading, setBreakdownLoading] = useState(true);

  /* ── load real metrics from the DB ──────────────────────────── */
  const loadBreakdown = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) return;

      // 1. Memberships → so we can find my contributions + circles
      const { data: memberships } = await supabase
        .from('circle_members')
        .select('id, circle_id, role, status')
        .eq('user_id', uid);
      const active = (memberships || []).filter((m) => m.status !== 'removed');
      const memberIds = active.map((m) => m.id);
      const circleIds = [...new Set(active.map((m) => m.circle_id))];
      const circlesLed = active.filter((m) => m.role === 'leader').length;

      // 2. Contributions + circles in parallel
      const [contribRes, circlesRes] = await Promise.all([
        memberIds.length > 0
          ? supabase.from('contributions')
              .select('amount, status, paid_at, due_date')
              .in('member_id', memberIds)
              .eq('status', 'paid')
          : Promise.resolve({ data: [] }),
        circleIds.length > 0
          ? supabase.from('circles')
              .select('id, status, archived_at, interval_days')
              .in('id', circleIds)
          : Promise.resolve({ data: [] }),
      ]);

      const paidRows = contribRes.data || [];
      const onTimeCount = paidRows.filter(
        (c) => c.paid_at && c.due_date && new Date(c.paid_at) <= new Date(c.due_date + 'T23:59:59'),
      ).length;
      const onTimePct = paidRows.length > 0
        ? Math.round((onTimeCount / paidRows.length) * 100)
        : null; // null = no data yet — display as "—"

      const cyclesDone = (circlesRes.data || [])
        .filter((c) => c.status === 'completed' && !c.archived_at)
        .length;

      const tenureMonths = monthsSince(profile?.created_at);

      setBreakdown({
        onTimePct,
        cyclesDone,
        circlesLed,
        disputes: 0, // no disputes system yet — hardcoded
        tenureMonths,
      });
    } catch (e) {
      console.error('[TrustScoreDetail] breakdown load failed:', e);
    } finally {
      setBreakdownLoading(false);
    }
  }, [profile?.created_at]);

  useFocusEffect(useCallback(() => { loadBreakdown(); }, [loadBreakdown]));

  /* ── Email me my report ─────────────────────────────────────── */
  const handleExport = useCallback(async () => {
    if (!profile) return;

    const fullName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'UniPurse user';
    const subject = encodeURIComponent('Trust Score / Credit Report Request');
    const body = encodeURIComponent(
      `Hi UniPurse support,\n\n` +
      `Please send me my trust score / credit report.\n\n` +
      `Name: ${fullName}\n` +
      `Account ID: ${profile.id}\n` +
      `Current trust score: ${profile.trust_score ?? '—'}\n` +
      `Phone: ${profile.phone || '—'}\n\n` +
      `Thanks.`
    );
    const url = `mailto:support@unipurse.app?subject=${subject}&body=${body}`;

    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) throw new Error('No email app');
      await Linking.openURL(url);
    } catch (e) {
      showToast({
        title: 'Could not open email',
        body: 'Email support@unipurse.app from your preferred app.',
      });
    }
  }, [profile, showToast]);

  /* ── Loading guard ──────────────────────────────────────────── */
  if (isLoading || !profile) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  const score = profile.trust_score ?? 50;
  const lastUpdated = formatLastUpdated(profile.updated_at);

  // Bar fill caps — make each metric readable as "out of X"
  const onTimeFill = breakdown.onTimePct ?? 0; // literal % matches bar
  const cyclesFill = (breakdown.cyclesDone / 10) * 100; // cap 10
  const ledFill = (breakdown.circlesLed / 5) * 100;     // cap 5
  const disputesFill = breakdown.disputes === 0 ? 100 : Math.max(0, 100 - breakdown.disputes * 20); // invert
  const tenureFill = (breakdown.tenureMonths / 24) * 100; // cap 24 months

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Your trust score</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero ring */}
        <Reveal index={0}>
          <View style={styles.heroBlock}>
            <ScoreRing score={score} colors={colors} styles={styles} />
            {lastUpdated ? (
              <Text style={styles.lastUpdated}>Last updated {lastUpdated}</Text>
            ) : null}
          </View>
        </Reveal>

        {/* Score breakdown */}
        <Reveal index={1}>
          <Text style={styles.sectionHeading}>Score breakdown</Text>
          <View style={styles.breakdownCard}>
            {breakdownLoading ? (
              <ActivityIndicator color={colors.green} style={{ paddingVertical: 18 }} />
            ) : (
              <>
                <BreakdownRow
                  label="On-time payments"
                  displayValue={breakdown.onTimePct == null ? '—' : `${breakdown.onTimePct}%`}
                  fillPct={onTimeFill}
                  styles={styles}
                />
                <BreakdownRow
                  label="Cycles completed"
                  displayValue={String(breakdown.cyclesDone)}
                  fillPct={cyclesFill}
                  styles={styles}
                />
                <BreakdownRow
                  label="Circles led"
                  displayValue={String(breakdown.circlesLed)}
                  fillPct={ledFill}
                  color="#3b82f6"
                  styles={styles}
                />
                <BreakdownRow
                  label="Disputes"
                  displayValue={String(breakdown.disputes)}
                  fillPct={disputesFill}
                  styles={styles}
                />
                <BreakdownRow
                  label="Tenure"
                  displayValue={`${breakdown.tenureMonths} month${breakdown.tenureMonths === 1 ? '' : 's'}`}
                  fillPct={tenureFill}
                  styles={styles}
                />
              </>
            )}
          </View>
        </Reveal>

        {/* Benefits */}
        <Reveal index={2}>
          <Text style={styles.sectionHeading}>Benefits</Text>
          <View style={styles.benefitsCard}>
            {BENEFITS.map((b, i) => {
              const unlocked = score >= b.threshold;
              const isLast = i === BENEFITS.length - 1;
              return (
                <View
                  key={b.label}
                  style={[styles.benefitRow, !isLast && styles.benefitRowBorder]}
                >
                  <View style={[
                    styles.benefitIcon,
                    unlocked ? styles.benefitIconUnlocked : styles.benefitIconLocked,
                  ]}>
                    {unlocked ? (
                      <Feather name="check" size={14} color="#fff" />
                    ) : (
                      <Feather name="lock" size={12} color={colors.ink3} />
                    )}
                  </View>
                  <Text style={[
                    styles.benefitLabel,
                    !unlocked && { color: colors.ink3 },
                  ]}>
                    {b.label}
                  </Text>
                  <Text style={styles.benefitThreshold}>{b.threshold}+</Text>
                </View>
              );
            })}
          </View>
        </Reveal>

        {/* Export */}
        <Reveal index={3}>
          <Pressable
            onPress={handleExport}
            style={({ pressed }) => [styles.exportBtn, pressed && { opacity: 0.85 }]}
          >
            <Feather name="download" size={16} color={colors.ink} />
            <Text style={styles.exportText}>Email me my report</Text>
          </Pressable>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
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

  /* Hero */
  heroBlock: {
    alignItems: 'center',
    paddingTop: 8, paddingBottom: 22,
  },
  ringWrap: { width: 168, height: 168, alignItems: 'center', justifyContent: 'center' },
  ringCenter: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center',
  },
  ringScore: {
    fontFamily: fonts.heading, fontSize: 48, color: colors.ink, letterSpacing: -1.2,
  },
  ringLabel: {
    marginTop: 2, fontFamily: fonts.bodyBold, fontSize: 13, letterSpacing: -0.2,
  },
  lastUpdated: {
    marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3, letterSpacing: -0.1,
  },

  /* Section heading */
  sectionHeading: {
    marginTop: 6, marginBottom: 10,
    fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.3,
  },

  /* Breakdown */
  breakdownCard: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12, marginBottom: 18,
  },
  breakRow: { paddingVertical: 8 },
  breakLabelRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 6,
  },
  breakLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, letterSpacing: -0.1 },
  breakValue: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, letterSpacing: -0.2 },
  breakBarTrack: {
    height: 5, borderRadius: 3,
    backgroundColor: colors.elev,
    overflow: 'hidden',
  },
  breakBarFill: { height: '100%', borderRadius: 3 },

  /* Benefits */
  benefitsCard: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 4, marginBottom: 18,
  },
  benefitRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 13,
  },
  benefitRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  benefitIcon: {
    width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  benefitIconUnlocked: { backgroundColor: colors.posText },
  benefitIconLocked: { backgroundColor: colors.elev },
  benefitLabel: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, letterSpacing: -0.2,
  },
  benefitThreshold: {
    fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3, letterSpacing: -0.1,
  },

  /* Export */
  exportBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 16,
    borderWidth: colors.hairline, borderColor: colors.border,
  },
  exportText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
});
