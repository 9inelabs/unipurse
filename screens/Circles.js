import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import Skeleton from '../components/Skeleton';
import { formatNaira } from '../data/dashboardMockData';

/* ─── helpers ─── */

function firstOfMonthIso() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function daysBetween(targetIso) {
  if (!targetIso) return null;
  const target = new Date(targetIso);
  const now = new Date();
  target.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / (1000 * 60 * 60 * 24));
}

function cadenceDays(cadence) {
  switch (cadence) {
    case 'daily':    return 1;
    case 'weekly':   return 7;
    case 'biweekly': return 14;
    case 'monthly':  return 30;
    default:         return 7;
  }
}

function addDays(iso, days) {
  const d = iso ? new Date(iso) : new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function getInitials(firstName, lastName) {
  const a = (firstName?.[0] || '').toUpperCase();
  const b = (lastName?.[0] || '').toUpperCase();
  return (a + b) || '?';
}

const AVATAR_COLOURS = [
  '#fcd9b6', '#bfe0ff', '#d9f6c9', '#fce0b6', '#e0c8f0', '#f8c8c8',
];
function avatarColourFor(userId) {
  if (!userId) return AVATAR_COLOURS[0];
  let s = 0;
  for (let i = 0; i < userId.length; i++) s += userId.charCodeAt(i);
  return AVATAR_COLOURS[s % AVATAR_COLOURS.length];
}

/* ─── screen ─── */

export default function Circles() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [circles, setCircles] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'leading' | 'member'
  const [summary, setSummary] = useState({
    thisMonthContributed: 0,
    nextPayoutAmount: 0,
    nextPayoutInDays: 0,
    nextPayoutDate: null,
  });

  const load = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) {
        setCircles([]); setLoading(false);
        return;
      }

      const { data: circleRows, error: cErr } = await supabase
        .from('circles')
        .select(`
          id, name, contribution_amount, frequency, member_limit,
          current_round, status, next_contribution_date,
          updated_at, created_at,
          circle_members ( id, user_id, role, slot_number )
        `)
        .is('archived_at', null)
        .order('updated_at', { ascending: false });
      if (cErr) throw cErr;

      const list = circleRows || [];

      const allUserIds = [...new Set(
        list.flatMap((c) => (c.circle_members || []).map((m) => m.user_id))
      )];
      const profilesById = new Map();
      if (allUserIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, first_name, last_name')
          .in('id', allUserIds);
        (profileRows || []).forEach((p) => profilesById.set(p.id, p));
      }

      const myMembershipIds = [];
      list.forEach((c) => {
        (c.circle_members || []).forEach((m) => {
          if (m.user_id === userId) myMembershipIds.push(m.id);
        });
      });

      let thisMonthContributed = 0;
      if (myMembershipIds.length > 0) {
        const { data: myThisMonth } = await supabase
          .from('contributions')
          .select('amount, paid_at')
          .in('member_id', myMembershipIds)
          .eq('status', 'paid')
          .gte('paid_at', firstOfMonthIso());
        thisMonthContributed = (myThisMonth || []).reduce(
          (s, r) => s + Number(r.amount || 0), 0
        );
      }

      const currentRoundByCircle = new Map(
        list.map((c) => [c.id, c.current_round || 1])
      );
      const paidByCircle = new Map();
      const circleIds = list.map((c) => c.id);
      if (circleIds.length > 0) {
        const { data: contribs } = await supabase
          .from('contributions')
          .select('circle_id, round_number, status')
          .in('circle_id', circleIds)
          .eq('status', 'paid');
        (contribs || []).forEach((row) => {
          const cr = currentRoundByCircle.get(row.circle_id);
          if (row.round_number === cr) {
            paidByCircle.set(
              row.circle_id,
              (paidByCircle.get(row.circle_id) || 0) + 1
            );
          }
        });
      }

      const payoutCandidates = list
        .filter((c) => c.status === 'active')
        .map((c) => {
          const me = (c.circle_members || []).find((m) => m.user_id === userId);
          if (!me?.slot_number) return null;
          const cr = c.current_round || 1;
          const roundsAway = me.slot_number - cr;
          if (roundsAway < 0) return null;
          const payoutDateIso = roundsAway === 0
            ? c.next_contribution_date
            : addDays(c.next_contribution_date, roundsAway * cadenceDays(c.frequency));
          const dl = daysBetween(payoutDateIso);
          return {
            amount: Math.round(
              Number(c.contribution_amount || 0) * (c.member_limit || 0) * 0.98
            ),
            date: payoutDateIso,
            daysLeft: dl != null ? Math.max(0, dl) : 0,
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.daysLeft - b.daysLeft);
      const nextP = payoutCandidates[0];

      const mapped = list.map((c) => {
        const members = c.circle_members || [];
        const me = members.find((m) => m.user_id === userId);
        const paidCount = paidByCircle.get(c.id) || 0;
        const memberLimit = c.member_limit || members.length;
        const contribution = Number(c.contribution_amount || 0);

        const memberAvatars = members.slice(0, 3).map((m) => {
          const p = profilesById.get(m.user_id);
          return {
            initials: getInitials(p?.first_name, p?.last_name),
            color: avatarColourFor(m.user_id),
          };
        });

        return {
          id: c.id,
          name: c.name,
          status: c.status,
          contribution_amount: contribution,
          member_limit: memberLimit,
          current_round: c.current_round || 1,
          myRole: me?.role || 'member',
          mySlot: me?.slot_number || null,
          members: memberAvatars,
          extraMembers: Math.max(0, members.length - 3),
          paidCount,
          roundPoolCurrent: contribution * paidCount,
          roundPoolTotal: contribution * memberLimit,
          progressPct: memberLimit > 0 ? (paidCount / memberLimit) * 100 : 0,
        };
      });

      setCircles(mapped);
      setSummary({
        thisMonthContributed,
        nextPayoutAmount: nextP?.amount || 0,
        nextPayoutInDays: nextP?.daysLeft || 0,
        nextPayoutDate: nextP?.date || null,
      });
    } catch (e) {
      console.error('[Circles] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  // Counts for the filter pills — derived from the full list
  const counts = useMemo(() => {
    return {
      all: circles.length,
      leading: circles.filter((c) => c.myRole === 'leader').length,
      member: circles.filter((c) => c.myRole !== 'leader').length,
    };
  }, [circles]);

  // Visible circles after applying the filter
  const visibleCircles = useMemo(() => {
    if (filter === 'leading') return circles.filter((c) => c.myRole === 'leader');
    if (filter === 'member')  return circles.filter((c) => c.myRole !== 'leader');
    return circles;
  }, [circles, filter]);

  if (loading && circles.length === 0) {
    return <CirclesSkeleton />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />
        }
      >
        <Header onSearch={() => navigation.navigate('CircleSearch')} />
        <SummaryCard summary={summary} circleCount={circles.length} />

        <View style={styles.actionsRow}>
          <Pressable
            style={({ pressed }) => [styles.primaryAction, pressed && { opacity: 0.85 }]}
            onPress={() => navigation.navigate('CreateCircle')}
          >
            <Feather name="plus" size={16} color={colors.ink} />
            <Text style={styles.primaryActionText}>Create Circle</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.secondaryAction, pressed && { opacity: 0.85 }]}
            onPress={() => navigation.navigate('JoinCircle')}
          >
            <Feather name="log-in" size={16} color={colors.ink} />
            <Text style={styles.secondaryActionText}>Join Circle</Text>
          </Pressable>
        </View>

        <FilterTabs filter={filter} setFilter={setFilter} counts={counts} />

        {visibleCircles.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="users" size={28} color={colors.ink3} />
            <Text style={styles.emptyStateTitle}>
              {filter === 'leading'
                ? "You're not leading any circles yet"
                : filter === 'member'
                ? "You're not a member in any circles yet"
                : 'No circles yet'}
            </Text>
            <Text style={styles.emptyStateBody}>
              {filter === 'all'
                ? 'Create one or join via invite to get started.'
                : 'Switch filters or create a new circle.'}
            </Text>
          </View>
        ) : (
          visibleCircles.map((circle) => (
            <CircleCard
              key={circle.id}
              circle={circle}
              onPress={() =>
                navigation.navigate('CircleDetail', { circleId: circle.id })
              }
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ─── pieces ─── */

function FilterTabs({ filter, setFilter, counts }) {
  const tabs = [
    { key: 'all',     label: 'All',     count: counts.all },
    { key: 'leading', label: 'Leading', count: counts.leading },
    { key: 'member',  label: 'Member',  count: counts.member },
  ];

  return (
    <View style={styles.filterRow}>
      {tabs.map((t) => {
        const active = filter === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => setFilter(t.key)}
            style={({ pressed }) => [
              styles.filterPill,
              active && styles.filterPillActive,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text
              style={[
                styles.filterPillText,
                active && styles.filterPillTextActive,
              ]}
            >
              {t.label}
            </Text>
            <View
              style={[
                styles.filterPillCount,
                active && styles.filterPillCountActive,
              ]}
            >
              <Text
                style={[
                  styles.filterPillCountText,
                  active && styles.filterPillCountTextActive,
                ]}
              >
                {t.count}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Header({ onSearch }) {
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>Circles</Text>
      <Pressable style={styles.searchBtn} onPress={onSearch} hitSlop={8}>
        <Feather name="search" size={16} color={colors.ink} />
      </Pressable>
    </View>
  );
}

function SummaryCard({ summary, circleCount }) {
  return (
    <LinearGradient
      colors={['#1a1a1a', '#2a2a2a', '#3a6243']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.summaryCard}
    >
      <View style={styles.summaryTopRow}>
        <Text style={styles.summaryLabel}>CONTRIBUTED THIS MONTH</Text>
        <Text style={styles.summaryCircles}>
          {circleCount} {circleCount === 1 ? 'circle' : 'circles'}
        </Text>
      </View>
      <View style={styles.summaryAmountRow}>
        <Text style={styles.summaryCurrency}>₦</Text>
        <Text style={styles.summaryAmount}>
          {formatNaira(summary.thisMonthContributed)}
        </Text>
      </View>
      <View style={styles.summaryDivider} />
      <View style={styles.summaryStats}>
        <View style={styles.summaryStatCol}>
          <Text style={styles.summaryStatLabel}>NEXT PAYOUT</Text>
          <Text style={styles.summaryStatValue}>
            {summary.nextPayoutAmount > 0
              ? `₦${formatNaira(summary.nextPayoutAmount)}`
              : '—'}
          </Text>
        </View>
        <View style={[styles.summaryStatCol, { alignItems: 'flex-end' }]}>
          <Text style={styles.summaryStatLabel}>WHEN</Text>
          <Text style={styles.summaryStatValue}>
            {summary.nextPayoutAmount > 0
              ? `in ${summary.nextPayoutInDays}d`
              : 'No upcoming'}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function CircleCard({ circle, onPress }) {
  let statusLabel = `Round ${circle.current_round} of ${circle.member_limit}`;
  let statusColor = colors.ink3;
  let StatusIcon = <Feather name="clock" size={10} color={statusColor} />;

  if (circle.status === 'completed') {
    statusColor = colors.blueD;
    statusLabel = 'Circle ended';
    StatusIcon = <Feather name="check" size={10} color={statusColor} />;
  } else if (circle.status === 'forming') {
    statusColor = colors.ink3;
    statusLabel = 'Forming · invite members';
    StatusIcon = <Feather name="users" size={10} color={statusColor} />;
  } else if (circle.mySlot && circle.mySlot === circle.current_round) {
    statusColor = colors.amberD;
    statusLabel = 'Your turn';
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.cardTopRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardName}>{circle.name}</Text>
          <View style={styles.cardMetaRow}>
            <Text style={styles.cardRound}>
              Round {circle.current_round} of {circle.member_limit}
            </Text>
            <AvatarStack
              members={circle.members}
              extra={circle.extraMembers}
            />
          </View>
        </View>
        <RoleBadge role={circle.myRole} />
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statsCol}>
          <Text style={styles.statsLabel}>ROUND POOL</Text>
          <Text style={styles.statsValue}>
            ₦{formatNaira(circle.roundPoolCurrent)}
            <Text style={styles.statsValueDim}>
              {' '}/ ₦{formatNaira(circle.roundPoolTotal)}
            </Text>
          </Text>
          <Text style={styles.statsSub}>
            {circle.paidCount} of {circle.member_limit} paid
          </Text>
        </View>
        <View style={styles.statsCol}>
          <Text style={styles.statsLabel}>YOUR SLOT</Text>
          <Text style={styles.statsValue}>
            {circle.mySlot ? `#${circle.mySlot}` : '—'}
          </Text>
          <Text style={styles.statsSub}>
            {circle.mySlot
              ? `${formatNaira(circle.contribution_amount * circle.member_limit)} payout`
              : 'Not assigned'}
          </Text>
        </View>
      </View>

      <View style={styles.progressBarBg}>
        <View
          style={[
            styles.progressBarFill,
            { width: `${Math.min(100, circle.progressPct)}%` },
          ]}
        />
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.cardStatusBox}>
          {StatusIcon}
          <Text style={[styles.cardStatusText, { color: statusColor }]}>
            {statusLabel}
          </Text>
        </View>
        <Feather name="chevron-right" size={16} color={colors.ink3} />
      </View>
    </Pressable>
  );
}

function AvatarStack({ members, extra }) {
  if (!members || members.length === 0) return null;
  return (
    <View style={styles.avatarStack}>
      {members.map((m, i) => (
        <View
          key={i}
          style={[
            styles.miniAvatar,
            { backgroundColor: m.color, marginLeft: i === 0 ? 0 : -5 },
          ]}
        >
          <Text style={styles.miniAvatarText}>{m.initials}</Text>
        </View>
      ))}
      {extra > 0 && <Text style={styles.avatarStackPlus}>+{extra}</Text>}
    </View>
  );
}

function RoleBadge({ role }) {
  const isLeading = role === 'leader';
  return (
    <View
      style={[
        styles.roleBadge,
        isLeading ? styles.roleBadgeLeading : styles.roleBadgeMember,
      ]}
    >
      <Text
        style={[
          styles.roleBadgeText,
          isLeading ? { color: colors.amberD } : { color: colors.ink3 },
        ]}
      >
        {isLeading ? 'LEADING' : 'MEMBER'}
      </Text>
    </View>
  );
}

function CirclesSkeleton() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={[styles.scrollContent, { paddingTop: 10 }]}>
        <View style={styles.header}>
          <Skeleton width={100} height={20} borderRadius={4} />
          <Skeleton width={36} height={36} borderRadius={8} />
        </View>
        <Skeleton width="100%" height={150} borderRadius={20} style={{ marginBottom: 16 }} />
        <View style={[styles.actionsRow, { marginBottom: 16 }]}>
          <Skeleton width="48%" height={46} borderRadius={14} />
          <Skeleton width="48%" height={46} borderRadius={14} />
        </View>
        <Skeleton width="100%" height={36} borderRadius={12} style={{ marginBottom: 14 }} />
        <Skeleton width="100%" height={160} borderRadius={18} style={{ marginBottom: 8 }} />
        <Skeleton width="100%" height={160} borderRadius={18} style={{ marginBottom: 8 }} />
      </View>
    </SafeAreaView>
  );
}

/* ─── styles ─── */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  headerTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.5 },
  searchBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 0.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },

  summaryCard: { borderRadius: 20, padding: 18, marginBottom: 14 },
  summaryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  summaryLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: 'rgba(255,255,255,0.62)', letterSpacing: 0.6 },
  summaryCircles: { fontFamily: fonts.bodyMedium, fontSize: 11, color: 'rgba(255,255,255,0.62)' },
  summaryAmountRow: { flexDirection: 'row', alignItems: 'flex-end' },
  summaryCurrency: { fontFamily: fonts.heading, fontSize: 16, color: 'rgba(255,255,255,0.6)', marginBottom: 4, marginRight: 2 },
  summaryAmount: { fontFamily: fonts.heading, fontSize: 32, color: '#fff', letterSpacing: -1.2, lineHeight: 36 },
  summaryDivider: { height: 0.5, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 16 },
  summaryStats: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryStatCol: { flex: 1 },
  summaryStatLabel: { fontFamily: fonts.bodyBold, fontSize: 10, color: 'rgba(255,255,255,0.62)', letterSpacing: 0.5, marginBottom: 4 },
  summaryStatValue: { fontFamily: fonts.heading, fontSize: 16, color: colors.green },

  actionsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  primaryAction: { flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryActionText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  secondaryAction: { flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryActionText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },

  /* ─── Filter pills ─── */
  filterRow: {
    flexDirection: 'row',
    backgroundColor: '#f3f3f3',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
    gap: 4,
  },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: 'transparent',
  },
  filterPillActive: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  filterPillText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
  },
  filterPillTextActive: {
    fontFamily: fonts.bodyBold,
    color: colors.ink,
  },
  filterPillCount: {
    minWidth: 20,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e3e3e3',
  },
  filterPillCountActive: {
    backgroundColor: colors.ink,
  },
  filterPillCountText: {
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    color: colors.ink2,
  },
  filterPillCountTextActive: {
    color: '#fff',
  },

  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 0.5, borderColor: colors.border, padding: 14, marginBottom: 8 },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  cardName: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink, marginBottom: 5 },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardRound: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },

  statsRow: { flexDirection: 'row', gap: 14, marginBottom: 12 },
  statsCol: { flex: 1 },
  statsLabel: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.ink3, letterSpacing: 0.5, marginBottom: 4 },
  statsValue: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink },
  statsValueDim: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.ink3 },
  statsSub: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3, marginTop: 3 },

  progressBarBg: { height: 3, backgroundColor: '#e9e9e9', borderRadius: 2, overflow: 'hidden', marginBottom: 10 },
  progressBarFill: { height: '100%', backgroundColor: colors.amber, borderRadius: 2 },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardStatusBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardStatusText: { fontFamily: fonts.bodySemiBold, fontSize: 11 },

  avatarStack: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  miniAvatar: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.surface },
  miniAvatarText: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.ink },
  avatarStackPlus: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3, marginLeft: 2 },

  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, borderWidth: 0.5 },
  roleBadgeLeading: { backgroundColor: '#fffae8', borderColor: '#ffd480' },
  roleBadgeMember: { backgroundColor: '#ededed', borderColor: '#bfbfbf' },
  roleBadgeText: { fontFamily: fonts.bodyMedium, fontSize: 9, letterSpacing: 0.4 },

  emptyState: { padding: 32, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, borderWidth: 0.5, borderColor: colors.border, borderStyle: 'dashed' },
  emptyStateTitle: { marginTop: 10, fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, textAlign: 'center' },
  emptyStateBody: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, textAlign: 'center' },
});