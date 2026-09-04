import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

/* ───────────────────────────── helpers ───────────────────────────── */

const AVATAR_PALETTE = [
  { bg: '#74ff5e', text: '#1a7a4f' },
  { bg: '#bfe0ff', text: '#1568cc' },
  { bg: '#fbcfe8', text: '#be185d' },
  { bg: '#ddd6fe', text: '#5b21b6' },
  { bg: '#fed7aa', text: '#b45309' },
  { bg: '#a7f3d0', text: '#047857' },
];
function colorForUser(userId) {
  if (!userId) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}

function formatDuration(ms) {
  if (ms == null || ms < 0 || isNaN(ms)) return '—';
  const hours = ms / (1000 * 60 * 60);
  if (hours < 1) return '<1h';
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  return `${days.toFixed(1)}d`;
}

function formatPercent(value) {
  if (value == null || isNaN(value)) return '—';
  return `${Math.round(value)}%`;
}

function onTimeColor(pct) {
  if (pct >= 90) return '#1a7a4f';
  if (pct >= 70) return '#b45309';
  return '#dc2626';
}
function reliabilityColor(pct) {
  if (pct >= 100) return '#1a7a4f';
  if (pct >= 70) return '#b45309';
  return '#dc2626';
}
function defaultsColor(count, colors) {
  if (count === 0) return colors.ink;
  if (count <= 2) return '#b45309';
  return '#dc2626';
}

const BAR_AREA_HEIGHT = 110;
const BAR_MIN_PX = 14;

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleAnalytics({ navigation, route }) {
  const { circleId } = route.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [members, setMembers] = useState([]);
  const [contributions, setContributions] = useState([]);

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data: circleRow, error: circleErr } = await supabase
        .from('circles').select('*').eq('id', circleId).single();
      if (circleErr) throw circleErr;

      const { data: memberRows, error: memberErr } = await supabase
        .from('circle_members')
        .select('id, user_id, role, slot_number, joined_at')
        .eq('circle_id', circleId)
        .order('slot_number', { ascending: true });
      if (memberErr) throw memberErr;

      const userIds = (memberRows || []).map((m) => m.user_id);
      let profilesById = new Map();
      if (userIds.length > 0) {
        const { data: profileRows, error: profileErr } = await supabase
          .from('profiles')
          .select('id, first_name, middle_name, last_name, profile_photo_url, trust_score, bvn_verified, nin_verified, bank_verified')
          .in('id', userIds);
        if (profileErr) throw profileErr;
        (profileRows || []).forEach((p) => profilesById.set(p.id, p));
      }
      const merged = (memberRows || []).map((m) => ({
        ...m,
        profile: profilesById.get(m.user_id) || null,
      }));

      const { data: contribRows, error: contribErr } = await supabase
        .from('contributions')
        .select('*')
        .eq('circle_id', circleId);
      if (contribErr) throw contribErr;

      setCircle(circleRow);
      setMembers(merged);
      setContributions(contribRows || []);
    } catch (e) {
      console.error('[CircleAnalytics] load failed:', e);
      Alert.alert('Could not load analytics', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData])
  );

  const handleExport = async () => {
    if (!circle || contributions.length === 0) {
      Alert.alert('Nothing to export yet', 'Add some contribution activity to this circle first.');
      return;
    }

    const currentRoundForExport = circle.current_round || 1;
    const paid = contributions.filter((c) => c.status === 'paid');
    const onTimePctForExport = contributions.length
      ? Math.round((paid.length / contributions.length) * 100)
      : 0;
    const defaultsCountForExport = contributions.filter(
      (c) => c.status !== 'paid' && c.round_number < currentRoundForExport
    ).length;

    const memberLines = members.map((m, idx) => {
      const fullName =
        `${m.profile?.first_name || ''} ${m.profile?.last_name || ''}`.trim() || 'Member';
      const paidCount = contributions.filter(
        (c) => c.status === 'paid' && c.member_id === m.id
      ).length;
      return `${idx + 1}. ${fullName} — ${paidCount} paid`;
    });

    const reportText = [
      'UniPurse — Circle Analytics',
      `Circle: ${circle.name}`,
      `Round: ${circle.current_round} of ${circle.member_limit}`,
      `Members: ${members.length}`,
      '',
      'SUMMARY',
      `On-time rate: ${onTimePctForExport}%`,
      `Defaults: ${defaultsCountForExport}`,
      '',
      'MEMBER CONTRIBUTIONS',
      ...memberLines,
    ].join('\n');

    try {
      await Share.share({ message: reportText, title: 'Circle Analytics' });
    } catch (e) {
      console.error('[CircleAnalytics] export share failed:', e);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} onExport={handleExport} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading analytics…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} onExport={handleExport} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Circle not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  /* ─────────── compute analytics ─────────── */

  // Group contributions by round_number
  const contribsByRound = new Map();
  contributions.forEach((c) => {
    if (!contribsByRound.has(c.round_number)) contribsByRound.set(c.round_number, []);
    contribsByRound.get(c.round_number).push(c);
  });

  const roundStats = Array.from(contribsByRound.entries())
    .map(([round, contribs]) => {
      const paidInRound = contribs.filter((c) => c.status === 'paid' && c.paid_at);
      if (paidInRound.length === 0) {
        return { round, duration: null, paidCount: 0 };
      }
      const times = paidInRound.map((c) => new Date(c.paid_at).getTime());
      const min = Math.min(...times);
      const max = Math.max(...times);
      return { round, duration: max - min, paidCount: paidInRound.length };
    })
    .sort((a, b) => a.round - b.round);

  const roundsWithDuration = roundStats.filter((r) => r.duration != null);
  const hasData = roundsWithDuration.length > 0;

  if (!hasData) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} onExport={handleExport} colors={colors} styles={styles} />
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconWrap}>
            <Feather name="bar-chart-2" size={32} color={colors.ink3} />
          </View>
          <Text style={styles.emptyTitle}>Analytics coming soon</Text>
          <Text style={styles.emptySubtitle}>
            Once at least one round has contributions, you'll see on-time rates, collection speed, and member reliability here.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const fastestRound = roundsWithDuration.reduce(
    (best, r) => (r.duration < best.duration ? r : best)
  );
  const slowestRound = roundsWithDuration.reduce(
    (worst, r) => (r.duration > worst.duration ? r : worst)
  );
  const maxDuration = slowestRound.duration;
  const minDuration = fastestRound.duration;
  const durationRange = Math.max(1, maxDuration - minDuration);

  const currentRound =
    circle.current_round ||
    Math.max(...roundStats.map((r) => r.round));

  // Top-line stats
  const paidContribs = contributions.filter((c) => c.status === 'paid');
  const totalContribs = contributions.length;
  const onTimePct = totalContribs ? (paidContribs.length / totalContribs) * 100 : null;

  const defaultsCount = contributions.filter(
    (c) => c.status !== 'paid' && c.round_number < currentRound
  ).length;

  // Avg pay-in: offset from earliest paid time in each round
  let avgPayInMs = null;
  const payInSamples = [];
  paidContribs.forEach((c) => {
    const inRound = contribsByRound.get(c.round_number) || [];
    const paidTimes = inRound
      .filter((rc) => rc.status === 'paid' && rc.paid_at)
      .map((rc) => new Date(rc.paid_at).getTime());
    if (paidTimes.length === 0) return;
    const roundStart = Math.min(...paidTimes);
    payInSamples.push(new Date(c.paid_at).getTime() - roundStart);
  });
  if (payInSamples.length > 0) {
    avgPayInMs = payInSamples.reduce((a, b) => a + b, 0) / payInSamples.length;
  }

  // Member reliability
  const completedRounds = roundStats.filter((r) => r.paidCount > 0).length;
  const memberStats = members
    .map((m) => {
      const memberPaidCount = paidContribs.filter((c) => c.member_id === m.id).length;
      const reliability = completedRounds ? (memberPaidCount / completedRounds) * 100 : 0;
      return { ...m, paidCount: memberPaidCount, reliability };
    })
    .sort((a, b) => b.reliability - a.reliability);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <Header onBack={() => navigation.goBack()} onExport={handleExport} colors={colors} styles={styles} />
      </Reveal>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Top stats strip */}
        <Reveal index={1}>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>ON-TIME</Text>
              <Text style={[styles.statValue, { color: onTimeColor(onTimePct || 0) }]}>
                {formatPercent(onTimePct)}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>AVG PAY-IN</Text>
              <Text style={[styles.statValue, { color: colors.ink }]}>
                {formatDuration(avgPayInMs)}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>DEFAULTS</Text>
              <Text style={[styles.statValue, { color: defaultsColor(defaultsCount, colors) }]}>
                {defaultsCount}
              </Text>
            </View>
          </View>
        </Reveal>

        {/* Collection speed */}
        <Reveal index={2}>
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Collection speed</Text>
              <Text style={styles.sectionLink}>
                {roundsWithDuration.length} {roundsWithDuration.length === 1 ? 'round' : 'rounds'}
              </Text>
            </View>
            <View style={styles.chartCard}>
              <View style={styles.chartWrap}>
                {roundStats.map((r) => {
                  const isCurrent = r.round === currentRound;
                  let heightPx = BAR_MIN_PX;
                  if (r.duration != null) {
                    if (roundsWithDuration.length === 1) {
                      heightPx = BAR_AREA_HEIGHT;
                    } else {
                      const normalized = 1 - (r.duration - minDuration) / durationRange;
                      heightPx = BAR_MIN_PX + normalized * (BAR_AREA_HEIGHT - BAR_MIN_PX);
                    }
                  }
                  return (
                    <View key={r.round} style={styles.barColumn}>
                      <View style={styles.barArea}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: heightPx,
                              backgroundColor: isCurrent ? colors.green : colors.border,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.barLabel}>R{r.round}</Text>
                    </View>
                  );
                })}
              </View>
              <View style={styles.chartFooter}>
                <Text style={styles.chartFooterText}>
                  Fastest:{' '}
                  <Text style={styles.chartFooterStrong}>
                    Round {fastestRound.round} · {formatDuration(fastestRound.duration)}
                  </Text>
                </Text>
                {slowestRound.round !== fastestRound.round && (
                  <Text style={styles.chartFooterText}>
                    Slowest:{' '}
                    <Text style={styles.chartFooterStrong}>
                      Round {slowestRound.round} · {formatDuration(slowestRound.duration)}
                    </Text>
                  </Text>
                )}
              </View>
            </View>
          </>
        </Reveal>

        {/* Member reliability */}
        {memberStats.length > 0 && (
          <Reveal index={3}>
            <>
              <Text style={[styles.sectionTitle, { marginTop: 22 }]}>Member reliability</Text>
              <View style={styles.reliabilityCard}>
                {memberStats.map((m, idx) => (
                  <ReliabilityRow
                    key={m.id}
                    rank={idx + 1}
                    member={m}
                    isLast={idx === memberStats.length - 1}
                    colors={colors}
                    styles={styles}
                  />
                ))}
              </View>
            </>
          </Reveal>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack, onExport, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Circle analytics</Text>
      <Pressable onPress={onExport} hitSlop={8} style={styles.headerIconBtn}>
        <Feather name="download" size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}

function ReliabilityRow({ rank, member, isLast, colors, styles }) {
  const fullName =
    `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() ||
    'Member';
  const photoUrl = member.profile?.profile_photo_url;
  const palette = colorForUser(member.user_id);
  const pctColor = reliabilityColor(member.reliability);

  return (
    <View style={[styles.reliabilityRow, !isLast && styles.reliabilityRowBorder]}>
      <Text style={styles.rankText}>{rank}</Text>
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
          <Text style={[styles.avatarText, { color: palette.text }]}>
            {getInitials(fullName)}
          </Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.memberName}>{fullName}</Text>
        <Text style={styles.memberLabel}>on-time rate</Text>
      </View>
      <Text style={[styles.reliabilityPct, { color: pctColor }]}>
        {formatPercent(member.reliability)}
      </Text>
    </View>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },

  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  emptyIconWrap: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 6 },
  emptySubtitle: {
    fontFamily: fonts.bodyMedium, fontSize: 13,
    color: colors.ink2, textAlign: 'center', lineHeight: 18,
  },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 12,
  },
  headerBackBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },
  headerIconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },

  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1, padding: 12, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  statLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10,
    color: colors.ink3, letterSpacing: 0.5,
  },
  statValue: {
    marginTop: 6, fontFamily: fonts.heading, fontSize: 24, letterSpacing: -0.5,
  },

  sectionHeaderRow: {
    marginTop: 22, flexDirection: 'row',
    alignItems: 'baseline', justifyContent: 'space-between',
  },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  sectionLink: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.posText },

  chartCard: {
    marginTop: 10, padding: 14, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  chartWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
  },
  barArea: {
    height: BAR_AREA_HEIGHT,
    width: '100%',
    maxWidth: 40,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '90%',
    borderRadius: 8,
  },
  barLabel: {
    marginTop: 8, fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink3, letterSpacing: 0.5,
  },
  chartFooter: {
    marginTop: 14, paddingTop: 12,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  chartFooterText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },
  chartFooterStrong: { fontFamily: fonts.bodyBold, color: colors.ink },

  reliabilityCard: {
    marginTop: 10, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, overflow: 'hidden',
  },
  reliabilityRow: {
    paddingHorizontal: 14, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  reliabilityRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  rankText: {
    width: 16, fontFamily: fonts.bodyBold, fontSize: 13,
    color: colors.ink3, textAlign: 'center',
  },
  avatar: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 12 },
  memberName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  memberLabel: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink2,
  },
  reliabilityPct: { fontFamily: fonts.bodyBold, fontSize: 14 },
});
