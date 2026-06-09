import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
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

// Compact amount without the naira sign, e.g. 17000 → "17K", 950 → "950".
function kAmount(n) {
  const v = Number(n || 0);
  return v >= 1000 ? `${Math.round(v / 1000)}K` : `${v}`;
}

// 'weekly' → 'Weekly'
function capitalize(s) {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ─── screen ─── */

export default function Circles() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [circles, setCircles] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'leading' | 'member'
  const [unreadCount, setUnreadCount] = useState(0);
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

      const myMembershipIds = [];
      const myMembershipByCircle = new Map(); // circle_id → my membership id
      list.forEach((c) => {
        (c.circle_members || []).forEach((m) => {
          if (m.user_id === userId) {
            myMembershipIds.push(m.id);
            myMembershipByCircle.set(c.id, m.id);
          }
        });
      });

      const circleIds = list.map((c) => c.id);

      // Independent reads run concurrently (profiles + my-month + per-circle paid + badge).
      const [profilesRes, myThisMonthRes, contribsRes, unreadRes] = await Promise.all([
        allUserIds.length > 0
          ? supabase.from('profiles').select('id, first_name, last_name').in('id', allUserIds)
          : Promise.resolve({ data: [] }),
        myMembershipIds.length > 0
          ? supabase.from('contributions').select('amount, paid_at')
              .in('member_id', myMembershipIds).eq('status', 'paid').gte('paid_at', firstOfMonthIso())
          : Promise.resolve({ data: [] }),
        circleIds.length > 0
          ? supabase.from('contributions').select('circle_id, member_id, round_number, status')
              .in('circle_id', circleIds).eq('status', 'paid')
          : Promise.resolve({ data: [] }),
        supabase.rpc('unread_notification_count'),
      ]);

      const thisMonthContributed = (myThisMonthRes?.data || []).reduce(
        (s, r) => s + Number(r.amount || 0), 0
      );

      const currentRoundByCircle = new Map(
        list.map((c) => [c.id, c.current_round || 1])
      );
      const paidByCircle = new Map();       // circle_id → count paid this round
      const myPaidCurrentRound = new Set(); // circle_ids where I've paid this round
      (contribsRes?.data || []).forEach((row) => {
        const cr = currentRoundByCircle.get(row.circle_id);
        if (row.round_number === cr) {
          paidByCircle.set(row.circle_id, (paidByCircle.get(row.circle_id) || 0) + 1);
          if (row.member_id && myMembershipByCircle.get(row.circle_id) === row.member_id) {
            myPaidCurrentRound.add(row.circle_id);
          }
        }
      });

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

        return {
          id: c.id,
          name: c.name,
          status: c.status,
          contribution_amount: contribution,
          member_limit: memberLimit,
          memberCount: members.length,
          current_round: c.current_round || 1,
          frequency: c.frequency,
          myRole: me?.role || 'member',
          mySlot: me?.slot_number || null,
          // DUE = active circle where I'm a member and haven't paid the current
          // round yet (same signal the Dashboard uses).
          isDue: c.status === 'active' && !!me && !myPaidCurrentRound.has(c.id),
          paidCount,
          roundPoolCurrent: contribution * paidCount,
          roundPoolTotal: contribution * memberLimit,
          progressPct: memberLimit > 0 ? (paidCount / memberLimit) * 100 : 0,
        };
      });

      setCircles(mapped);
      setUnreadCount(Number(unreadRes?.data) || 0);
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

  useFocusEffect(useCallback(() => { load(); }, [load]));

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

  const renderItem = useCallback(
    ({ item: circle }) => (
      <CircleCard
        circle={circle}
        onPress={() =>
          navigation.navigate('CircleDetail', { circleId: circle.id })
        }
      />
    ),
    [navigation]
  );

  const keyExtractor = useCallback((circle) => circle.id, []);

  // Early return AFTER all hooks — keeps hook order stable between the loading
  // and loaded renders (React requires the same hooks every render).
  if (loading && circles.length === 0) {
    return <CirclesSkeleton />;
  }

  const ListHeader = (
    <>
      <Header
        unreadCount={unreadCount}
        onSearch={() => navigation.navigate('CircleSearch')}
        onBell={() => navigation.navigate('Notifications')}
      />
      <SummaryCard summary={summary} />

      <View style={styles.actionsRow}>
        <Pressable
          style={({ pressed }) => [styles.primaryAction, pressed && { opacity: 0.85 }]}
          onPress={() => navigation.navigate('CreateCircle')}
        >
          <Feather name="plus" size={16} color={colors.onGreen} />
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
    </>
  );

  const ListEmpty = (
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
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={visibleCircles}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />
        }
      />
    </SafeAreaView>
  );
}

/* ─── pieces ─── */

function Header({ unreadCount, onSearch, onBell }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>My Circles</Text>
      <View style={styles.headerActions}>
        <Pressable style={styles.iconBtn} onPress={onSearch} hitSlop={8}>
          <Feather name="search" size={16} color={colors.ink} />
        </Pressable>
        <Pressable style={styles.iconBtn} onPress={onBell} hitSlop={8}>
          <Feather name="bell" size={16} color={colors.ink} />
          {unreadCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{unreadCount}</Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

// HERO — kept hardcoded (same dark gradient + accents) in BOTH themes per
// design. A faint border keeps it distinct against the dark page background.
function SummaryCard({ summary }) {
  const hasPayout = summary.nextPayoutAmount > 0;
  const days = summary.nextPayoutInDays;
  return (
    <LinearGradient
      colors={['#1a1a1a', '#2a2a2a', '#3a6243']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={heroStyles.summaryCard}
    >
      <View style={heroStyles.summaryRow}>
        {/* THIS MONTH */}
        <View style={heroStyles.summaryCol}>
          <Text style={heroStyles.summaryLabel}>THIS MONTH</Text>
          <View style={heroStyles.summaryAmountRow}>
            <Text style={heroStyles.summaryCurrency}>₦</Text>
            <Text style={heroStyles.summaryAmount}>
              {formatNaira(summary.thisMonthContributed)}
            </Text>
          </View>
          <Text style={heroStyles.summarySub}>contributed</Text>
        </View>

        {/* NEXT PAYOUT */}
        <View style={[heroStyles.summaryCol, { alignItems: 'flex-end' }]}>
          <Text style={heroStyles.summaryLabel}>NEXT PAYOUT</Text>
          <View style={heroStyles.summaryAmountRow}>
            {hasPayout && <Text style={[heroStyles.summaryCurrency, heroStyles.summaryCurrencyGreen]}>₦</Text>}
            <Text style={[heroStyles.summaryAmount, heroStyles.summaryAmountGreen]}>
              {hasPayout ? formatNaira(summary.nextPayoutAmount) : '—'}
            </Text>
          </View>
          <Text style={heroStyles.summarySub}>
            {hasPayout ? `in ${days} day${days === 1 ? '' : 's'}` : 'No upcoming'}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function FilterTabs({ filter, setFilter, counts }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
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
            <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
              {t.label}
            </Text>
            <Text style={[styles.filterPillCount, active && styles.filterPillCountActive]}>
              {t.count}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function CircleAvatar() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <LinearGradient
      colors={['#4f9bf5', '#36c6c0']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.avatar}
    >
      <Feather name="users" size={18} color="#fff" />
    </LinearGradient>
  );
}

function CircleCard({ circle, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const pct = Math.min(100, Math.max(0, circle.progressPct));
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        circle.isDue && styles.cardDue,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.cardTopRow}>
        <CircleAvatar />
        <View style={styles.cardHeadText}>
          <View style={styles.cardNameRow}>
            <Text style={styles.cardName} numberOfLines={1}>{circle.name}</Text>
            {circle.isDue && (
              <View style={styles.dueBadge}>
                <Text style={styles.dueBadgeText}>DUE</Text>
              </View>
            )}
          </View>
          <View style={styles.cardMetaRow}>
            <Feather name="users" size={11} color={colors.ink3} />
            <Text style={styles.cardMeta}>{circle.memberCount}</Text>
            <Feather name="repeat" size={11} color={colors.ink3} style={{ marginLeft: 10 }} />
            <Text style={styles.cardMeta}>{capitalize(circle.frequency)}</Text>
            <Text style={[styles.cardMeta, { marginLeft: 10 }]}>
              Round {circle.current_round}/{circle.member_limit}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsPill}>
        <View style={styles.statCol}>
          <Text style={styles.statLabel}>ROUND POOL</Text>
          <Text style={styles.statValue}>
            ₦{kAmount(circle.roundPoolCurrent)}
            <Text style={styles.statDim}> /{kAmount(circle.roundPoolTotal)}</Text>
          </Text>
        </View>
        <View style={[styles.statCol, { alignItems: 'center' }]}>
          <Text style={styles.statLabel}>MEMBERS PAID</Text>
          <Text style={styles.statValue}>
            <Text style={styles.statPaid}>{circle.paidCount}</Text>
            <Text style={styles.statDim}> /{circle.member_limit}</Text>
          </Text>
        </View>
        <View style={[styles.statCol, { alignItems: 'flex-end' }]}>
          <Text style={styles.statLabel}>YOUR SLOT</Text>
          <Text style={styles.statValue}>
            {circle.mySlot ? `#${circle.mySlot}` : '—'}
          </Text>
        </View>
      </View>

      <Text style={styles.collectionLabel}>Round {circle.current_round} collection</Text>
      <View style={styles.progressBarBg}>
        <View style={[styles.progressBarFill, { width: `${pct}%` }]} />
      </View>
    </Pressable>
  );
}

function CirclesSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={[styles.scrollContent, { paddingTop: 10 }]}>
        <View style={styles.header}>
          <Skeleton width={120} height={24} borderRadius={4} />
          <View style={styles.headerActions}>
            <Skeleton width={36} height={36} borderRadius={10} />
            <Skeleton width={36} height={36} borderRadius={10} />
          </View>
        </View>
        <Skeleton width="100%" height={120} borderRadius={20} style={{ marginBottom: 14 }} />
        <View style={[styles.actionsRow, { marginBottom: 18 }]}>
          <Skeleton width="48%" height={48} borderRadius={14} />
          <Skeleton width="48%" height={48} borderRadius={14} />
        </View>
        <Skeleton width="100%" height={34} borderRadius={17} style={{ marginBottom: 14 }} />
        <Skeleton width="100%" height={170} borderRadius={18} style={{ marginBottom: 12 }} />
        <Skeleton width="100%" height={170} borderRadius={18} style={{ marginBottom: 12 }} />
      </View>
    </SafeAreaView>
  );
}

/* ─── styles ─── */

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 10 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  headerTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: colors.hairline, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  bellBadge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: colors.bg },
  bellBadgeText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff' },

  actionsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  primaryAction: { flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryActionText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.onGreen },
  secondaryAction: { flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryActionText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },

  /* ─── Filter pills ─── */
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filterPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, height: 34, borderRadius: 17,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  filterPillActive: { backgroundColor: colors.green, borderColor: colors.green },
  filterPillText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink2 },
  filterPillTextActive: { color: colors.onGreen },
  filterPillCount: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink3 },
  filterPillCountActive: { color: 'rgba(42,42,42,0.55)' },

  /* ─── Circle card ─── */
  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: colors.hairline, borderColor: colors.border, padding: 14, marginBottom: 12 },
  cardDue: { borderColor: 'rgba(231,69,69,0.35)' },

  cardTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cardHeadText: { flex: 1, marginLeft: 12 },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardName: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink, flexShrink: 1 },
  dueBadge: { backgroundColor: colors.red, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  dueBadgeText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff', letterSpacing: 0.5 },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  cardMeta: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },

  statsPill: { flexDirection: 'row', backgroundColor: colors.elev, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 14 },
  statCol: { flex: 1 },
  statLabel: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.ink3, letterSpacing: 0.5, marginBottom: 5 },
  statValue: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink },
  statDim: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.ink3 },
  statPaid: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.red },

  collectionLabel: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3, marginBottom: 6 },
  progressBarBg: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', backgroundColor: colors.amber, borderRadius: 3 },

  emptyState: { padding: 32, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, borderWidth: colors.hairline, borderColor: colors.border, borderStyle: 'dashed' },
  emptyStateTitle: { marginTop: 10, fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, textAlign: 'center' },
  emptyStateBody: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, textAlign: 'center' },
});

/* HERO styles — intentionally NOT themed. The dark gradient summary card keeps
   its exact look in both light and dark. The faint border + elevation keep it
   reading as a distinct block once the page background goes dark. */
const heroStyles = StyleSheet.create({
  summaryCard: {
    borderRadius: 20, padding: 18, marginBottom: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryCol: { flex: 1 },
  summaryLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: 'rgba(255,255,255,0.62)', letterSpacing: 0.6, marginBottom: 8 },
  summaryAmountRow: { flexDirection: 'row', alignItems: 'flex-end' },
  summaryCurrency: { fontFamily: fonts.heading, fontSize: 16, color: 'rgba(255,255,255,0.6)', marginBottom: 3, marginRight: 2 },
  summaryCurrencyGreen: { color: '#74ff5e' },
  summaryAmount: { fontFamily: fonts.heading, fontSize: 28, color: '#fff', letterSpacing: -1, lineHeight: 32 },
  summaryAmountGreen: { color: '#74ff5e' },
  summarySub: { fontFamily: fonts.bodyMedium, fontSize: 11, color: 'rgba(255,255,255,0.55)', marginTop: 5 },
});
