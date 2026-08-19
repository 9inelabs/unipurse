import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  FlatList,
  StyleSheet,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { getScreenCache, setScreenCache } from '../lib/screenCache';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Skeleton from '../components/Skeleton';
import Reveal from '../components/Reveal';
import { formatNaira } from '../data/dashboardMockData';

const FILTERS = ['All', 'Contributions', 'Payouts', 'Refunds'];

// Map filter label → transaction types it includes
const FILTER_TYPES = {
  Contributions: ['contribution'],
  Payouts: ['payout'],
  Refunds: ['refund'],
};

/* ─── helpers ─── */

function firstOfMonthMs() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// "14:32"
function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

// "Today" / "Yesterday" / "23 May" / "23 May 2024"
function formatRelativeDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfDate = new Date(d);
  startOfDate.setHours(0, 0, 0, 0);
  const diffDays = Math.round((startOfToday - startOfDate) / dayMs);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';

  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export default function Activity() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [activeFilter, setActiveFilter] = useState('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);

  /* ─── Load real data ─── */
  const load = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) {
        setTransactions([]);
        return;
      }

      // 1. My membership rows (id is FK for contributions.member_id +
      //    payouts.recipient_member_id)
      const { data: myMemberships } = await supabase
        .from('circle_members')
        .select('id')
        .eq('user_id', userId);
      const myMembershipIds = (myMemberships || []).map((m) => m.id);
      if (myMembershipIds.length === 0) {
        setTransactions([]);
        return;
      }

      // 2. Contributions (money out)
      const { data: contribs } = await supabase
        .from('contributions')
        .select('id, circle_id, round_number, amount, paid_at')
        .in('member_id', myMembershipIds)
        .eq('status', 'paid')
        .order('paid_at', { ascending: false });

      // 3. Payouts (money in)
      const { data: payouts } = await supabase
        .from('payouts')
        .select('id, circle_id, round_number, amount, paid_at')
        .in('recipient_member_id', myMembershipIds)
        .eq('status', 'paid')
        .order('paid_at', { ascending: false });

      // 4. Insurance refunds — table doesn't exist yet in the schema.
      //    When it does, fetch them here and shape like below:
      //      { id: 'r_<uuid>', type: 'refund', title: 'Insurance refund',
      //        circle, meta, amount, paid_at, sign: 'positive', date }
      const refunds = [];

      // 5. Fetch circle names for the rows
      const allCircleIds = [
        ...new Set([
          ...(contribs || []).map((c) => c.circle_id),
          ...(payouts  || []).map((p) => p.circle_id),
        ]),
      ];
      const nameMap = new Map();
      if (allCircleIds.length > 0) {
        const { data: circles } = await supabase
          .from('circles')
          .select('id, name, interval_days')
          .in('id', allCircleIds);
        (circles || []).forEach((c) => nameMap.set(c.id, c.name));
      }

      // 6. Build unified list
      const all = [
        ...(contribs || []).map((c) => ({
          id: 'c_' + c.id,
          type: 'contribution',
          title: 'Paid into',
          circle: nameMap.get(c.circle_id) || 'Circle',
          meta: `Round ${c.round_number} · ${formatTime(c.paid_at)}`,
          amount: Number(c.amount || 0),
          paid_at: c.paid_at,
          date: formatRelativeDate(c.paid_at),
          sign: 'negative',
        })),
        ...(payouts || []).map((p) => ({
          id: 'p_' + p.id,
          type: 'payout',
          title: 'Received from',
          circle: nameMap.get(p.circle_id) || 'Circle',
          meta: `Round ${p.round_number} · ${formatTime(p.paid_at)}`,
          amount: Number(p.amount || 0),
          paid_at: p.paid_at,
          date: formatRelativeDate(p.paid_at),
          sign: 'positive',
        })),
        ...refunds,
      ];

      all.sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
      setTransactions(all);
      setScreenCache(`activity:${userId}`, all);
    } catch (e) {
      console.error('[Activity] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // Cache-first: render last-known transactions instantly, then refresh in the
  // background. Only a true first run (no cache) shows the skeleton.
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id;
      if (!uid) return;
      const cached = await getScreenCache(`activity:${uid}`);
      if (alive && cached && cached.length) {
        setTransactions(cached);
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useFocusEffect(
    useCallback(() => { load(); }, [load])
  );

  // Auto-focus the search input when it opens
  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  /* ─── Derived: filter counts ─── */
  const counts = useMemo(() => ({
    All:           transactions.length,
    Contributions: transactions.filter((t) => t.type === 'contribution').length,
    Payouts:       transactions.filter((t) => t.type === 'payout').length,
    Refunds:       transactions.filter((t) => t.type === 'refund').length,
  }), [transactions]);

  /* ─── Derived: this-month summary ─── */
  const summary = useMemo(() => {
    const startMs = firstOfMonthMs();
    const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long' });

    let total = 0;
    let contribCount = 0;
    let payoutCount = 0;
    let refundCount = 0;

    transactions.forEach((t) => {
      if (!t.paid_at) return;
      if (new Date(t.paid_at).getTime() < startMs) return;
      total += t.amount;
      if (t.type === 'contribution') contribCount++;
      else if (t.type === 'payout')  payoutCount++;
      else if (t.type === 'refund')  refundCount++;
    });

    return {
      monthLabel,
      contributions:  contribCount,
      payouts:        payoutCount,
      insuranceFund:  refundCount,
      totalNet:       total,
    };
  }, [transactions]);

  /* ─── Derived: filtered + searched list ─── */
  const visibleList = useMemo(() => {
    let list = transactions;

    if (activeFilter !== 'All') {
      const types = FILTER_TYPES[activeFilter];
      list = list.filter((t) => types.includes(t.type));
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        (t.title  || '').toLowerCase().includes(q) ||
        (t.circle || '').toLowerCase().includes(q) ||
        (t.meta   || '').toLowerCase().includes(q) ||
        String(t.amount).includes(q)
      );
    }

    return list;
  }, [transactions, activeFilter, searchQuery]);

  if (loading) {
    return <ActivitySkeleton />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header — title or search input */}
      <Reveal index={0}>
        <View style={styles.header}>
          {searchOpen ? (
            <>
              <TextInput
                ref={searchInputRef}
                style={styles.searchInput}
                placeholder="Search transactions..."
                placeholderTextColor={colors.ink3}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable
                style={styles.iconBtn}
                onPress={() => { setSearchOpen(false); setSearchQuery(''); }}
                hitSlop={8}
              >
                <Feather name="x" size={18} color={colors.ink} />
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.headerTitle}>Activity</Text>
              <Pressable
                style={styles.iconBtn}
                onPress={() => setSearchOpen(true)}
                hitSlop={8}
              >
                <Feather name="search" size={18} color={colors.ink} />
              </Pressable>
            </>
          )}
        </View>
      </Reveal>

      <FlatList
        data={visibleList}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <TransactionRow
            tx={item}
            isLast={index === visibleList.length - 1}
          />
        )}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            {/* Month summary card */}
            <Reveal index={1}>
              <SummaryCard summary={summary} />
            </Reveal>

            {/* See full transaction history */}
            <Reveal index={2}>
              <Pressable
                style={styles.historyPill}
                onPress={() => navigation.navigate('TransactionHistory')}
              >
                <View style={styles.historyPillLeft}>
                  <View style={styles.historyPillIcon}>
                    <Feather name="clock" size={15} color={colors.ink} />
                  </View>
                  <Text style={styles.historyPillText}>See transaction history</Text>
                </View>
                <Feather name="chevron-right" size={18} color={colors.ink3} />
              </Pressable>
            </Reveal>

            {/* Filter pills (horizontally scrollable so they don't squash) */}
            <Reveal index={3}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {FILTERS.map((f) => {
                  const active = f === activeFilter;
                  return (
                    <Pressable
                      key={f}
                      onPress={() => setActiveFilter(f)}
                      style={[styles.filterPill, active && styles.filterPillActive]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          active && styles.filterPillTextActive,
                        ]}
                      >
                        {f}
                      </Text>
                      <Text
                        style={[
                          styles.filterPillCount,
                          active && styles.filterPillCountActive,
                        ]}
                      >
                        {counts[f]}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Reveal>
          </>
        }
        ListEmptyComponent={
          <View style={styles.transactionCard}>
            <View style={styles.emptyState}>
              <Feather name="inbox" size={32} color={colors.ink3} />
              <Text style={styles.emptyText}>
                {searchQuery.trim()
                  ? `No transactions match "${searchQuery.trim()}"`
                  : activeFilter === 'All'
                  ? 'No activity yet'
                  : `No ${activeFilter.toLowerCase()} yet`}
              </Text>
            </View>
          </View>
        }
        CellRendererComponent={({ index, children, style, ...props }) => (
          <View
            style={[
              style,
              styles.cardCell,
              index === 0 && styles.cardCellFirst,
              index === visibleList.length - 1 && styles.cardCellLast,
            ]}
            {...props}
          >
            {children}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

/* ─── Summary card ─── */
function SummaryCard({ summary }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <LinearGradient
      colors={isDark ? ['#15231a', colors.surface] : ['#e5ffe1', '#ffffff']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.summaryCard}
    >
      <View style={styles.summaryLeft}>
        <View style={styles.summaryIconBox}>
          <Feather name="trending-up" size={22} color={colors.onGreen} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryTitle}>
            <Text style={{ fontFamily: fonts.bodySemiBold }}>{summary.monthLabel} </Text>
            <Text style={styles.summaryTitleLight}>so far</Text>
          </Text>
          <Text style={styles.summarySub}>
            {summary.contributions} {summary.contributions === 1 ? 'contribution' : 'contributions'}
            {' · '}
            {summary.payouts} {summary.payouts === 1 ? 'payout' : 'payouts'}
            {' · '}
            {summary.insuranceFund} insurance fund
          </Text>
        </View>
      </View>
      <Text style={styles.summaryAmount}>
        ₦{formatNaira(summary.totalNet)}
      </Text>
    </LinearGradient>
  );
}

/* ─── Transaction row ─── */
function TransactionRow({ tx, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  // Icon + color per type
  let iconName = 'arrow-down-left';
  let iconBg = colors.greenSub;
  let iconColor = colors.greenD;

  if (tx.type === 'contribution') {
    iconName = 'arrow-up-right';
    iconBg = colors.amberSub;
    iconColor = colors.amberD;
  } else if (tx.type === 'refund') {
    iconName = 'shield';
    iconBg = colors.blueSub;
    iconColor = colors.blueD;
  } else if (tx.type === 'payout') {
    iconName = 'trending-up';
    iconBg = colors.greenSub;
    iconColor = colors.greenD;
  }

  return (
    <View style={[styles.txRow, !isLast && styles.txRowBorder]}>
      <View style={[styles.txIconBox, { backgroundColor: iconBg }]}>
        <Feather name={iconName} size={18} color={iconColor} />
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.txTitle} numberOfLines={1}>
          {tx.title}
          {tx.circle && (
            <Text style={styles.txTitleLight}>{' · '}{tx.circle}</Text>
          )}
        </Text>
        <Text style={styles.txMeta}>{tx.meta}</Text>
      </View>

      <View style={styles.txRight}>
        <Text
          style={[
            styles.txAmount,
            { color: tx.sign === 'positive' ? colors.greenD : colors.ink },
          ]}
        >
          {tx.sign === 'positive' ? '+ ' : '- '}₦{formatNaira(tx.amount)}
        </Text>
        <Text style={styles.txDate}>{tx.date}</Text>
      </View>
    </View>
  );
}

/* ─── Skeleton ─── */
function ActivitySkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Skeleton width={80} height={20} borderRadius={4} />
        <Skeleton width={36} height={36} borderRadius={8} />
      </View>
      <View style={styles.scrollContent}>
        <Skeleton width="100%" height={76} borderRadius={18} style={{ marginBottom: 14 }} />
        <View style={[styles.filterRow, { marginBottom: 12 }]}>
          <Skeleton width={70} height={34} borderRadius={11} />
          <Skeleton width={120} height={34} borderRadius={11} />
          <Skeleton width={90} height={34} borderRadius={11} />
          <Skeleton width={90} height={34} borderRadius={11} />
        </View>
        <View style={styles.transactionCard}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[styles.txRow, i < 3 && styles.txRowBorder]}
            >
              <Skeleton width={44} height={44} borderRadius={12} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="60%" height={13} borderRadius={3} />
                <Skeleton width="40%" height={10} borderRadius={3} />
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Skeleton width={80} height={13} borderRadius={3} />
                <Skeleton width={40} height={9} borderRadius={3} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

/* ─── Styles ─── (matching your existing design) */
const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 10,
  },
  headerTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  searchInput: {
    flex: 1,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },

  // Summary card
  summaryCard: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: colors.hairline,
    borderColor: colors.green,
    marginBottom: 14,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  summaryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    fontSize: 15,
    color: colors.ink,
    marginBottom: 3,
  },
  summaryTitleLight: {
    fontFamily: fonts.bodyRegular,
  },
  summarySub: {
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: colors.ink3,
  },
  summaryAmount: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.greenD,
  },

  // See transaction history pill
  historyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  historyPillLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyPillIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.elev,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyPillText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
    letterSpacing: -0.2,
  },

  // Filter row
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 20,
    marginBottom: 12,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterPillActive: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  filterPillText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  filterPillTextActive: {
    color: colors.onGreen,
  },
  filterPillCount: {
    fontFamily: fonts.bodyRegular,
    fontSize: 10,
    color: colors.ink3,
  },
  filterPillCountActive: {
    color: '#5a7d50',
  },

  // Transaction list card
  transactionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingHorizontal: 12,
  },
  // Each virtualized row cell carries the card surface + horizontal padding;
  // first/last cells round the outer corners so the rows read as one card.
  cardCell: {
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
  },
  cardCellFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  cardCellLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  txRowBorder: {
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.border,
  },
  txIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 3,
  },
  txTitleLight: {
    fontFamily: fonts.bodyRegular,
    color: colors.ink,
  },
  txMeta: {
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: colors.ink3,
  },
  txRight: {
    alignItems: 'flex-end',
  },
  txAmount: {
    fontFamily: fonts.heading,
    fontSize: 14,
    marginBottom: 4,
  },
  txDate: {
    fontFamily: fonts.bodyMedium,
    fontSize: 9,
    color: colors.ink3,
  },

  // Empty state
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});