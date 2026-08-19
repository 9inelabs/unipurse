import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { intervalDays } from '../lib/cycleMath';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

function formatNaira(n) {
  const v = Math.round(Number(n) || 0);
  return `₦${v.toLocaleString('en-NG')}`;
}

function formatDateShort(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatDateLong(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function weeksUntil(iso) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'soon';
  const weeks = Math.round(ms / (1000 * 60 * 60 * 24 * 7));
  if (weeks <= 0) return 'next week';
  if (weeks === 1) return 'in 1 week';
  return `in ${weeks} weeks`;
}

function estimateCycleEndDate(circle) {
  if (!circle?.start_date) return null;
  const cadenceDays = intervalDays(circle);
  const rounds = circle.member_limit || 1;
  const start = new Date(circle.start_date);
  start.setDate(start.getDate() + rounds * cadenceDays);
  return start.toISOString();
}

export default function CircleInsuranceDetail({ navigation, route }) {
  const circleId = route.params?.circleId;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [myShare, setMyShare] = useState(0);
  const [myRoundCount, setMyRoundCount] = useState(0);
  const [activeMemberCount, setActiveMemberCount] = useState(0);

  // For the realtime handler: my user id, and ledger ids already accounted for
  // (so a re-delivered INSERT can't double-count my share).
  const uidRef = useRef(null);
  const seenTxnIds = useRef(new Set());

  const load = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      uidRef.current = uid;

      const [circleRes, txRes, membersRes] = await Promise.all([
        supabase.from('circles')
          .select('id, name, status, member_limit, contribution_amount, cadence, start_date, insurance_pool_balance, current_round, completed_at, interval_days')
          .eq('id', circleId).single(),
        supabase.from('insurance_pool_transactions')
          .select('id, circle_id, user_id, kind, amount, balance_after, round_number, created_at')
          .eq('circle_id', circleId)
          .order('created_at', { ascending: false }),
        supabase.from('circle_members')
          .select('id, user_id, status')
          .eq('circle_id', circleId),
      ]);

      const c = circleRes.data;
      setCircle(c);

      const txs = txRes.data || [];
      setTransactions(txs);
      txs.forEach((t) => seenTxnIds.current.add(t.id));

      // My personal credit_contribution total → my refundable share
      let mine = 0;
      let mineCount = 0;
      txs.forEach(t => {
        if (t.user_id === uid && t.kind === 'credit_contribution') {
          mine += Number(t.amount || 0);
          mineCount += 1;
        }
      });
      setMyShare(mine);
      setMyRoundCount(mineCount);

      const active = (membersRes.data || []).filter(m => m.status !== 'removed').length;
      setActiveMemberCount(active);
    } catch (e) {
      console.error('[CircleInsuranceDetail] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Live ledger updates for this circle. RLS applies; we additionally filter to
  // this circle_id. Each row carries the running balance in balance_after, so we
  // can append it and refresh the hero/share straight from the row — no refetch.
  useEffect(() => {
    if (!circleId) return;
    const channel = supabase
      .channel(`insurance_pool_transactions:${circleId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'insurance_pool_transactions',
          filter: `circle_id=eq.${circleId}`,
        },
        (payload) => {
          const row = payload.new;
          if (!row?.id || seenTxnIds.current.has(row.id)) return;
          seenTxnIds.current.add(row.id);

          // Newest first — matches load()'s created_at-desc ordering.
          setTransactions((prev) => [row, ...prev]);
          // Running balance lives on the row, so the hero updates with no refetch.
          if (row.balance_after != null) {
            setCircle((prev) =>
              (prev ? { ...prev, insurance_pool_balance: row.balance_after } : prev));
          }
          // Keep my refundable share in sync when the new row is my contribution.
          if (row.user_id === uidRef.current && row.kind === 'credit_contribution') {
            setMyShare((prev) => prev + Number(row.amount || 0));
            setMyRoundCount((prev) => prev + 1);
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [circleId]);

  if (loading && !circle) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <Header navigation={navigation} title="" colors={colors} styles={styles} />
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      </SafeAreaView>
    );
  }
  if (!circle) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <Header navigation={navigation} title="Insurance pool" colors={colors} styles={styles} />
        <View style={styles.center}>
          <Text style={styles.errorText}>Circle not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Pool status pill
  const totalDebits = transactions
    .filter(t => t.kind === 'debit_cover_default')
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  let statusText = 'ACTIVE';
  let statusFg = '#173404';
  let statusBg = 'rgba(23,52,4,0.15)';
  if (totalDebits > 0 && circle.insurance_pool_balance > 0) {
    statusText = 'PARTIALLY USED';
    statusFg = '#854F0B'; statusBg = 'rgba(133,79,11,0.18)';
  } else if (circle.insurance_pool_balance === 0 && totalDebits > 0) {
    statusText = 'FULLY USED';
    statusFg = '#fff'; statusBg = 'rgba(0,0,0,0.25)';
  } else if (circle.status === 'completed') {
    statusText = 'REFUNDED';
    statusFg = '#173404'; statusBg = 'rgba(23,52,4,0.15)';
  }

  const refundDate = circle.completed_at || estimateCycleEndDate(circle);
  const refundRel = weeksUntil(refundDate);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Header navigation={navigation} title={circle.name} colors={colors} styles={styles} />

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <View
            style={[
              styles.historyCellWrap,
              index === 0 && styles.historyCellFirst,
              index === transactions.length - 1 && styles.historyCellLast,
            ]}
          >
            <HistoryRow
              txn={item}
              isLast={index === transactions.length - 1}
              colors={colors}
              styles={styles}
            />
          </View>
        )}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={(
          <View style={styles.scrollHeader}>
            {/* Hero — circle's pool balance (brand-green gradient stays) */}
            <Reveal index={0}>
              <LinearGradient
                colors={['#74ff5e', '#5be346']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroCard}
              >
                <View style={styles.heroTopRow}>
                  <Text style={styles.heroLabel}>CIRCLE INSURANCE POOL</Text>
                  <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
                    <View style={[styles.statusDot, { backgroundColor: statusFg }]} />
                    <Text style={[styles.statusPillText, { color: statusFg }]}>{statusText}</Text>
                  </View>
                </View>
                <Text style={styles.heroAmount}>
                  {formatNaira(circle.insurance_pool_balance)}
                </Text>
                <Text style={styles.heroSub}>
                  across {activeMemberCount} {activeMemberCount === 1 ? 'member' : 'members'} ·
                  round {circle.current_round || 1} of {circle.member_limit}
                </Text>
              </LinearGradient>
            </Reveal>

            {/* Your share */}
            <Reveal index={1}>
              <View style={styles.card}>
                <Text style={styles.cardLabel}>YOUR SHARE</Text>
                <View style={styles.shareRow}>
                  <View>
                    <Text style={styles.shareAmount}>{formatNaira(myShare)}</Text>
                    <Text style={styles.shareSub}>
                      {myRoundCount === 0
                        ? 'No contributions yet'
                        : `from ${myRoundCount} round${myRoundCount === 1 ? '' : 's'} · ${formatNaira(myShare / myRoundCount)} each`}
                    </Text>
                  </View>
                  <View style={styles.refundablePill}>
                    <Feather name="shield" size={13} color={colors.greenD} />
                    <Text style={styles.refundablePillText}>Refundable</Text>
                  </View>
                </View>
              </View>
            </Reveal>

            {/* Refund expected */}
            <Reveal index={2}>
              <View style={styles.card}>
                <Text style={styles.cardLabel}>REFUND EXPECTED</Text>
                <View style={styles.refundRow}>
                  <Text style={styles.refundDate}>{formatDateLong(refundDate)}</Text>
                  {refundRel ? <Text style={styles.refundRel}>{refundRel}</Text> : null}
                </View>
                <View style={styles.cardDivider} />
                <Text style={styles.refundExplain}>
                  If the circle completes with no defaults, your full {formatNaira(myShare)} is sent to your linked bank account.
                </Text>
              </View>
            </Reveal>

            {/* Pool history */}
            <Reveal index={3}>
              <Text style={styles.sectionTitle}>Pool history</Text>
            </Reveal>
          </View>
        )}
        ListEmptyComponent={(
          <View style={styles.historyEmpty}>
            <Text style={styles.historyEmptyText}>
              No pool activity yet. The first contribution will appear here.
            </Text>
          </View>
        )}
        ListFooterComponent={(
          <View style={styles.scrollFooter}>
            {/* UCR backstop */}
            <Reveal index={4}>
              <View style={styles.ucrCard}>
                <Feather name="home" size={14} color={colors.blueD} style={{ marginTop: 1 }} />
                <Text style={styles.ucrText}>
                  Even if a default exceeds this pool, the{' '}
                  <Text style={styles.ucrTextBold}>UniPurse Central Reserve</Text>
                  {' '}covers the rest. Your refund is never reduced because someone else defaulted.
                </Text>
              </View>
            </Reveal>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function Header({ navigation, title, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
      <View style={{ width: 36 }} />
    </View>
  );
}

function HistoryRow({ txn, isLast, colors, styles }) {
  // Anonymize: never show real names in this list. Use generic labels.
  let title, sub, sign, color, bg, icon;
  if (txn.kind === 'credit_contribution') {
    title = txn.round_number ? `Round ${txn.round_number} contribution` : 'Contribution';
    sub = `Insurance held back · ₦${Math.round(Number(txn.amount || 0)).toLocaleString('en-NG')} to pool`;
    sign = '+';
    color = colors.greenD;
    bg = colors.greenSub;
    icon = 'arrow-up-right';
  } else if (txn.kind === 'debit_cover_default') {
    title = 'Covered a missed payment';
    sub = txn.round_number ? `A member · round ${txn.round_number}` : 'A member missed their payment';
    sign = '−';
    color = colors.amberD;
    bg = colors.amberSub;
    icon = 'shield';
  } else if (txn.kind === 'debit_refund_member') {
    title = 'Cycle-end refund';
    sub = 'Refunded to a member';
    sign = '−';
    color = colors.blueD;
    bg = colors.blueSub;
    icon = 'corner-down-left';
  } else {
    title = txn.kind;
    sub = '';
    sign = '';
    color = colors.ink;
    bg = colors.surface;
    icon = 'circle';
  }

  return (
    <View style={[styles.historyRow, !isLast && styles.historyRowBorder]}>
      <View style={[styles.historyIcon, { backgroundColor: bg }]}>
        <Feather name={icon} size={15} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.historyTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.historySub} numberOfLines={1}>{sub}</Text>
      </View>
      <View style={styles.historyRight}>
        <Text style={[styles.historyAmount, { color }]}>
          {sign} {formatNaira(txn.amount)}
        </Text>
        <Text style={styles.historyDate}>{formatDateShort(txn.created_at)}</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.3 },

  scroll: { paddingHorizontal: 20, paddingBottom: 28 },
  scrollHeader: {},
  scrollFooter: {},

  /* Hero (brand-green gradient — stays green in both modes) */
  heroCard: { borderRadius: 18, padding: 18, marginBottom: 14 },
  heroTopRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 8,
  },
  heroLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: '#173404', letterSpacing: 0.5 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontFamily: fonts.bodyBold, fontSize: 9, letterSpacing: 0.5 },
  // Text on the green gradient hero — kept dark (onGreen-like) for both modes
  heroAmount: {
    fontFamily: fonts.heading, fontSize: 36, color: '#0a0c0b',
    letterSpacing: -1.4, lineHeight: 38,
  },
  heroSub: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12, color: '#173404', opacity: 0.75 },

  /* Cards */
  card: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 14,
    marginBottom: 10,
  },
  cardLabel: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3, letterSpacing: 0.6, marginBottom: 8 },
  cardDivider: { height: colors.hairline, backgroundColor: colors.border, marginVertical: 11 },

  /* Your share */
  shareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shareAmount: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, letterSpacing: -0.6 },
  shareSub: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3 },
  refundablePill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
    backgroundColor: colors.greenSub,
  },
  refundablePillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.greenD, letterSpacing: -0.2 },

  /* Refund expected */
  refundRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  refundDate: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink, letterSpacing: -0.2 },
  refundRel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },
  refundExplain: { fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3, lineHeight: 17 },

  /* Pool history */
  sectionTitle: { marginTop: 12, marginBottom: 8, fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink, letterSpacing: -0.2 },
  historyCard: { backgroundColor: colors.surface, borderRadius: 14, paddingVertical: 4, marginBottom: 14 },
  historyCellWrap: { backgroundColor: colors.surface },
  historyCellFirst: { paddingTop: 4, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  historyCellLast: { paddingBottom: 4, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, marginBottom: 14 },
  historyRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 11,
  },
  historyRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  historyIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  historyTitle: { fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink, letterSpacing: -0.2 },
  historySub: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  historyRight: { alignItems: 'flex-end' },
  historyAmount: { fontFamily: fonts.bodyBold, fontSize: 13.5, letterSpacing: -0.2 },
  historyDate: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },
  historyEmpty: { backgroundColor: colors.surface, borderRadius: 14, padding: 18, marginBottom: 14 },
  historyEmptyText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink3, textAlign: 'center', lineHeight: 18 },

  /* UCR */
  ucrCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    padding: 12, borderRadius: 12,
    backgroundColor: colors.blueSub,
    borderWidth: colors.hairline, borderColor: colors.blue,
  },
  ucrText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink2, lineHeight: 17 },
  ucrTextBold: { fontFamily: fonts.bodyBold, color: colors.ink },
});
