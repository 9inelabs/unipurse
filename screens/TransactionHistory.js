import { useCallback, useMemo, useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet, Pressable, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import Skeleton from '../components/Skeleton';
import { formatNaira } from '../data/dashboardMockData';

const TABS = ['All', 'Contributions', 'Payouts', 'Refunds'];
const TAB_TYPES = { Contributions: ['contribution'], Payouts: ['payout'], Refunds: ['refund'] };

/* ─── date helpers ─── */
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function endOfDay(d) { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; }
function time12(iso) { return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); }
function shortDate(iso) { return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }); }
function dayMonthYear(d) { return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }

function presetRange(key) {
  const now = new Date();
  const end = endOfDay(now).getTime();
  if (key === 'last30')    return { key, startMs: startOfDay(new Date(now.getTime() - 29 * 86400000)).getTime(), endMs: end, label: 'Last 30 days' };
  if (key === 'thisMonth') return { key, startMs: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), endMs: end, label: 'This month' };
  if (key === 'last3')     return { key, startMs: startOfDay(new Date(now.getTime() - 89 * 86400000)).getTime(), endMs: end, label: 'Last 3 months' };
  if (key === 'thisYear')  return { key, startMs: new Date(now.getFullYear(), 0, 1).getTime(), endMs: end, label: 'This year' };
  return { key: 'all', startMs: 0, endMs: end, label: 'All time' };
}

function customLabel(startMs, endMs) {
  if (!startMs) return 'Custom range';
  if (!endMs || startOfDay(new Date(startMs)).getTime() === startOfDay(new Date(endMs)).getTime()) {
    return dayMonthYear(startMs);
  }
  const a = new Date(startMs).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const b = new Date(endMs).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${a} – ${b}`;
}

/* ─── section grouping ─── */
function sectionFor(iso) {
  const d = new Date(iso); const now = new Date();
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86400000);
  if (diff === 0) return { key: `TODAY · ${dayMonthYear(d).toUpperCase()}`, order: 0 };
  if (diff === 1) return { key: `YESTERDAY · ${dayMonthYear(d).toUpperCase()}`, order: 1 };
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
    return { key: 'EARLIER THIS MONTH', order: 2 };
  }
  return {
    key: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }).toUpperCase(),
    order: 1000 - (d.getFullYear() * 12 + d.getMonth()),
  };
}

export default function TransactionHistory({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [activeTab, setActiveTab] = useState('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef(null);

  const [filterOpen, setFilterOpen] = useState(false);
  const [range, setRange] = useState(() => presetRange('last30'));
  const [circleFilter, setCircleFilter] = useState(null); // null = all circles

  /* ─── Load (all-time) — same shape as the Activity tab ─── */
  const load = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) { setTransactions([]); return; }

      const { data: myMemberships } = await supabase
        .from('circle_members').select('id').eq('user_id', userId);
      const ids = (myMemberships || []).map((m) => m.id);
      if (ids.length === 0) { setTransactions([]); return; }

      const { data: contribs } = await supabase
        .from('contributions')
        .select('id, circle_id, round_number, amount, paid_at')
        .in('member_id', ids).eq('status', 'paid')
        .order('paid_at', { ascending: false });

      const { data: payouts } = await supabase
        .from('payouts')
        .select('id, circle_id, round_number, amount, paid_at')
        .in('recipient_member_id', ids).eq('status', 'paid')
        .order('paid_at', { ascending: false });

      // Insurance refunds: no table yet. When it exists, fetch and shape like:
      //   { id:'r_'+id, type:'refund', title:'Insurance refund', circle, meta,
      //     amount, paid_at, sign:'positive' }
      const refunds = [];

      const circleIds = [...new Set([
        ...(contribs || []).map((c) => c.circle_id),
        ...(payouts  || []).map((p) => p.circle_id),
      ])];
      const nameMap = new Map();
      if (circleIds.length) {
        const { data: circles } = await supabase
          .from('circles').select('id, name').in('id', circleIds);
        (circles || []).forEach((c) => nameMap.set(c.id, c.name));
      }

      const all = [
        ...(contribs || []).map((c) => ({
          id: 'c_' + c.id, type: 'contribution', title: 'Contribution paid',
          circle: nameMap.get(c.circle_id) || 'Circle',
          meta: `Round ${c.round_number}`, amount: Number(c.amount || 0),
          paid_at: c.paid_at, sign: 'negative',
        })),
        ...(payouts || []).map((p) => ({
          id: 'p_' + p.id, type: 'payout', title: 'Payout received',
          circle: nameMap.get(p.circle_id) || 'Circle',
          meta: `Round ${p.round_number}`, amount: Number(p.amount || 0),
          paid_at: p.paid_at, sign: 'positive',
        })),
        ...refunds,
      ];
      all.sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
      setTransactions(all);
    } catch (e) {
      console.error('[TransactionHistory] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => searchRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  // Circles present in the data (for the circle filter list)
  const circleNames = useMemo(
    () => [...new Set(transactions.map((t) => t.circle))].sort(),
    [transactions]
  );

  // Range + circle filtered — the basis for the hero, counts, and list
  const inRange = useMemo(() => transactions.filter((t) => {
    if (!t.paid_at) return false;
    const ms = new Date(t.paid_at).getTime();
    if (ms < range.startMs || ms > range.endMs) return false;
    if (circleFilter && t.circle !== circleFilter) return false;
    return true;
  }), [transactions, range, circleFilter]);

  const hero = useMemo(() => {
    let moneyIn = 0, moneyOut = 0, payoutCount = 0, refundCount = 0, contribCount = 0;
    inRange.forEach((t) => {
      if (t.type === 'payout') { moneyIn += t.amount; payoutCount++; }
      else if (t.type === 'refund') { moneyIn += t.amount; refundCount++; }
      else if (t.type === 'contribution') { moneyOut += t.amount; contribCount++; }
    });
    return { moneyIn, moneyOut, payoutCount, refundCount, contribCount };
  }, [inRange]);

  const counts = useMemo(() => ({
    All: inRange.length,
    Contributions: inRange.filter((t) => t.type === 'contribution').length,
    Payouts: inRange.filter((t) => t.type === 'payout').length,
    Refunds: inRange.filter((t) => t.type === 'refund').length,
  }), [inRange]);

  const sections = useMemo(() => {
    let list = inRange;
    if (activeTab !== 'All') {
      const types = TAB_TYPES[activeTab];
      list = list.filter((t) => types.includes(t.type));
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.circle || '').toLowerCase().includes(q) ||
        (t.meta || '').toLowerCase().includes(q) ||
        String(t.amount).includes(q)
      );
    }

    const map = new Map();
    list.forEach((t) => {
      const { key, order } = sectionFor(t.paid_at);
      if (!map.has(key)) map.set(key, { key, order, items: [] });
      map.get(key).items.push(t);
    });
    return [...map.values()].sort((a, b) => a.order - b.order);
  }, [inRange, activeTab, searchQuery]);

  if (loading) return <HistorySkeleton navigation={navigation} />;

  const filterLabel = `${range.label} · ${circleFilter || 'All circles'}`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        {searchOpen ? (
          <>
            <TextInput
              ref={searchRef}
              style={styles.searchInput}
              placeholder="Search transactions..."
              placeholderTextColor={colors.ink3}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Pressable style={styles.iconBtn} onPress={() => { setSearchOpen(false); setSearchQuery(''); }} hitSlop={8}>
              <Feather name="x" size={18} color={colors.ink} />
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.headerTitle}>Transaction history</Text>
            <Pressable style={styles.iconBtn} onPress={() => setSearchOpen(true)} hitSlop={8}>
              <Feather name="search" size={18} color={colors.ink} />
            </Pressable>
          </>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Filter pill */}
        <Pressable style={styles.filterPill} onPress={() => setFilterOpen(true)}>
          <Feather name="filter" size={16} color={colors.ink3} />
          <View style={{ flex: 1 }}>
            <Text style={styles.filterPillLabel}>Showing</Text>
            <Text style={styles.filterPillValue} numberOfLines={1}>{filterLabel}</Text>
          </View>
          <Feather name="chevron-down" size={18} color={colors.ink3} />
        </Pressable>

        {/* Money in / out hero */}
        <LinearGradient
          colors={['#17160f', '#16361f']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.hero}
        >
          <View style={styles.heroCol}>
            <View style={styles.heroLabelRow}>
              <View style={styles.heroDotIn}>
                <Feather name="arrow-down" size={11} color="#0a2a05" />
              </View>
              <Text style={styles.heroLabel}>MONEY IN</Text>
            </View>
            <Text style={styles.heroAmount}>₦{formatNaira(hero.moneyIn)}</Text>
            <Text style={styles.heroSub}>
              {hero.payoutCount} {hero.payoutCount === 1 ? 'payout' : 'payouts'} · {hero.refundCount} {hero.refundCount === 1 ? 'refund' : 'refunds'}
            </Text>
          </View>

          <View style={styles.heroDivider} />

          <View style={[styles.heroCol, { alignItems: 'flex-end' }]}>
            <View style={styles.heroLabelRow}>
              <Feather name="arrow-up" size={11} color="rgba(255,255,255,0.7)" />
              <Text style={[styles.heroLabel, styles.heroLabelOut]}>MONEY OUT</Text>
            </View>
            <Text style={styles.heroAmount}>₦{formatNaira(hero.moneyOut)}</Text>
            <Text style={styles.heroSub}>
              {hero.contribCount} {hero.contribCount === 1 ? 'contribution' : 'contributions'}
            </Text>
          </View>
        </LinearGradient>

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {TABS.map((t) => {
            const active = t === activeTab;
            return (
              <Pressable key={t} onPress={() => setActiveTab(t)} style={[styles.tab, active && styles.tabActive]}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t}</Text>
                <Text style={[styles.tabCount, active && styles.tabCountActive]}>{counts[t]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Grouped list */}
        {sections.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="inbox" size={32} color={colors.ink3} />
            <Text style={styles.emptyText}>
              {searchQuery.trim()
                ? `No transactions match "${searchQuery.trim()}"`
                : 'No transactions in this range'}
            </Text>
          </View>
        ) : (
          sections.map((section) => (
            <View key={section.key} style={{ marginBottom: 8 }}>
              <Text style={styles.sectionLabel}>{section.key}</Text>
              <View style={styles.txCard}>
                {section.items.map((tx, i) => (
                  <TxRow key={tx.id} tx={tx} isLast={i === section.items.length - 1} />
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        range={range}
        circleFilter={circleFilter}
        circleNames={circleNames}
        onApply={(newRange, newCircle) => {
          setRange(newRange);
          setCircleFilter(newCircle);
          setFilterOpen(false);
        }}
      />
    </SafeAreaView>
  );
}

/* ─── Transaction row ─── */
function TxRow({ tx, isLast }) {
  let iconName = 'arrow-down-left', iconBg = colors.greenSub, iconColor = colors.greenD;
  if (tx.type === 'contribution') { iconName = 'arrow-up-right'; iconBg = colors.amberSub; iconColor = colors.amberD; }
  else if (tx.type === 'refund') { iconName = 'gift'; iconBg = colors.blueSub; iconColor = colors.blueD; }

  const d = new Date(tx.paid_at); const now = new Date();
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86400000);
  const stamp = (diff === 0 || diff === 1) ? time12(tx.paid_at) : shortDate(tx.paid_at);

  return (
    <View style={[styles.txRow, !isLast && styles.txRowBorder]}>
      <View style={[styles.txIcon, { backgroundColor: iconBg }]}>
        <Feather name={iconName} size={18} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.txTitle} numberOfLines={1}>{tx.title}</Text>
        <Text style={styles.txMeta} numberOfLines={1}>{tx.circle} · {tx.meta}</Text>
      </View>
      <View style={styles.txRight}>
        <Text style={[styles.txAmount, { color: tx.sign === 'positive' ? colors.greenD : colors.ink }]}>
          {tx.sign === 'positive' ? '+' : '−'}₦{formatNaira(tx.amount)}
        </Text>
        <View style={styles.txStampRow}>
          <View style={styles.txDot} />
          <Text style={styles.txStamp}>{stamp}</Text>
        </View>
      </View>
    </View>
  );
}

/* ─── Filter sheet ─── */
function FilterSheet({ visible, onClose, range, circleFilter, circleNames, onApply }) {
  const [pendingKey, setPendingKey] = useState(range.key);
  const [customStart, setCustomStart] = useState(range.key === 'custom' ? range.startMs : null);
  const [customEnd, setCustomEnd] = useState(range.key === 'custom' ? range.endMs : null);
  const [pendingCircle, setPendingCircle] = useState(circleFilter);

  // Re-sync pending state each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setPendingKey(range.key);
      setCustomStart(range.key === 'custom' ? range.startMs : null);
      setCustomEnd(range.key === 'custom' ? range.endMs : null);
      setPendingCircle(circleFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const presets = [
    { key: 'last30', label: 'Last 30 days' },
    { key: 'thisMonth', label: 'This month' },
    { key: 'last3', label: 'Last 3 months' },
    { key: 'thisYear', label: 'This year' },
    { key: 'all', label: 'All time' },
  ];

  const apply = () => {
    let newRange;
    if (pendingKey === 'custom') {
      if (!customStart) {
        newRange = presetRange('last30');
      } else {
        const s = startOfDay(new Date(customStart)).getTime();
        const e = endOfDay(new Date(customEnd || customStart)).getTime();
        newRange = { key: 'custom', startMs: s, endMs: e, label: customLabel(customStart, customEnd) };
      }
    } else {
      newRange = presetRange(pendingKey);
    }
    onApply(newRange, pendingCircle);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={sheet.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <SafeAreaView style={sheet.sheet} edges={['bottom']}>
          <View style={sheet.handle} />
          <View style={sheet.header}>
            <Text style={sheet.title}>Filter</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
            <Text style={sheet.sectionLabel}>DATE RANGE</Text>
            <View style={sheet.chips}>
              {presets.map((p) => {
                const active = pendingKey === p.key;
                return (
                  <Pressable key={p.key} onPress={() => setPendingKey(p.key)} style={[sheet.chip, active && sheet.chipActive]}>
                    <Text style={[sheet.chipText, active && sheet.chipTextActive]}>{p.label}</Text>
                  </Pressable>
                );
              })}
              <Pressable onPress={() => setPendingKey('custom')} style={[sheet.chip, pendingKey === 'custom' && sheet.chipActive]}>
                <Text style={[sheet.chipText, pendingKey === 'custom' && sheet.chipTextActive]}>Custom range</Text>
              </Pressable>
            </View>

            {pendingKey === 'custom' && (
              <RangeCalendar
                start={customStart}
                end={customEnd}
                onChange={(s, e) => { setCustomStart(s); setCustomEnd(e); }}
              />
            )}

            {circleNames.length > 0 && (
              <>
                <Text style={sheet.sectionLabel}>CIRCLE</Text>
                <View style={sheet.chips}>
                  <Pressable onPress={() => setPendingCircle(null)} style={[sheet.chip, !pendingCircle && sheet.chipActive]}>
                    <Text style={[sheet.chipText, !pendingCircle && sheet.chipTextActive]}>All circles</Text>
                  </Pressable>
                  {circleNames.map((name) => {
                    const active = pendingCircle === name;
                    return (
                      <Pressable key={name} onPress={() => setPendingCircle(name)} style={[sheet.chip, active && sheet.chipActive]}>
                        <Text style={[sheet.chipText, active && sheet.chipTextActive]} numberOfLines={1}>{name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>

          <Pressable style={sheet.applyBtn} onPress={apply}>
            <Text style={sheet.applyText}>Apply filter</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/* ─── Pure-JS range calendar (no native dependency) ─── */
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function RangeCalendar({ start, end, onChange }) {
  const [view, setView] = useState(() => {
    const base = start ? new Date(start) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const year = view.getFullYear();
  const month = view.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const sDay = start ? startOfDay(new Date(start)).getTime() : null;
  const eDay = end ? startOfDay(new Date(end)).getTime() : null;

  const onTapDay = (day) => {
    const ms = new Date(year, month, day).getTime();
    if (!start || (start && end)) {
      onChange(ms, null);            // begin a new selection
    } else if (ms >= start) {
      onChange(start, ms);           // complete the range
    } else {
      onChange(ms, null);            // tapped before start → restart
    }
  };

  const dayMs = (day) => new Date(year, month, day).getTime();
  const inSel = (day) => {
    if (!sDay) return false;
    const ms = dayMs(day);
    if (eDay) return ms >= sDay && ms <= eDay;
    return ms === sDay;
  };
  const isEndpoint = (day) => {
    const ms = dayMs(day);
    return ms === sDay || ms === eDay;
  };

  const monthLabel = view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <View style={cal.wrap}>
      <View style={cal.head}>
        <Pressable hitSlop={8} onPress={() => setView(new Date(year, month - 1, 1))}>
          <Feather name="chevron-left" size={18} color={colors.ink} />
        </Pressable>
        <Text style={cal.month}>{monthLabel}</Text>
        <Pressable hitSlop={8} onPress={() => setView(new Date(year, month + 1, 1))}>
          <Feather name="chevron-right" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <View style={cal.weekRow}>
        {WEEKDAYS.map((w, i) => <Text key={i} style={cal.weekday}>{w}</Text>)}
      </View>

      <View style={cal.grid}>
        {cells.map((day, i) => {
          if (day === null) return <View key={'b' + i} style={cal.cell} />;
          const selected = inSel(day);
          const endpoint = isEndpoint(day);
          return (
            <Pressable key={day} style={cal.cell} onPress={() => onTapDay(day)}>
              <View style={[cal.dayWrap, selected && cal.daySelected, endpoint && cal.dayEndpoint]}>
                <Text style={[cal.dayText, endpoint && cal.dayTextEndpoint]}>{day}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={cal.hint}>Tap one day for a single date, or a start and end day for a range.</Text>
    </View>
  );
}

/* ─── Skeleton ─── */
function HistorySkeleton({ navigation }) {
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Skeleton width={150} height={20} borderRadius={4} />
        <Skeleton width={36} height={36} borderRadius={8} />
      </View>
      <View style={styles.scroll}>
        <Skeleton width="100%" height={56} borderRadius={14} style={{ marginBottom: 12 }} />
        <Skeleton width="100%" height={92} borderRadius={16} style={{ marginBottom: 14 }} />
        <View style={[styles.tabRow, { marginBottom: 12 }]}>
          <Skeleton width={64} height={32} borderRadius={11} />
          <Skeleton width={120} height={32} borderRadius={11} />
          <Skeleton width={90} height={32} borderRadius={11} />
        </View>
        <View style={styles.txCard}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.txRow, i < 3 && styles.txRowBorder]}>
              <Skeleton width={40} height={40} borderRadius={12} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="55%" height={13} borderRadius={3} />
                <Skeleton width="35%" height={10} borderRadius={3} />
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Skeleton width={70} height={13} borderRadius={3} />
                <Skeleton width={40} height={9} borderRadius={3} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

/* ─── Styles ─── */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: '#ededed',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.heading, fontSize: 18, color: colors.ink, letterSpacing: -0.5 },
  searchInput: {
    flex: 1, height: 36, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border,
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },

  scroll: { paddingHorizontal: 20, paddingBottom: 30 },

  /* Filter pill */
  filterPill: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: '#ededed',
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14,
  },
  filterPillLabel: { fontFamily: fonts.bodyMedium, fontSize: 10.5, color: colors.ink3, letterSpacing: 0.3 },
  filterPillValue: { marginTop: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },

  /* Money in / out hero */
  hero: {
    borderRadius: 18, padding: 16, marginBottom: 16,
    flexDirection: 'row', alignItems: 'center',
  },
  heroCol: { flex: 1 },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  heroDotIn: {
    width: 18, height: 18, borderRadius: 9, backgroundColor: '#74ff5e',
    alignItems: 'center', justifyContent: 'center',
  },
  heroLabel: { fontFamily: fonts.bodyBold, fontSize: 10, color: 'rgba(255,255,255,0.65)', letterSpacing: 1 },
  heroLabelOut: { color: 'rgba(255,255,255,0.55)' },
  heroAmount: { fontFamily: fonts.heading, fontSize: 24, color: '#fff', letterSpacing: -0.8 },
  heroSub: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 11, color: 'rgba(255,255,255,0.55)' },
  heroDivider: { width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.12)', marginHorizontal: 16 },

  /* Tabs */
  tabRow: { flexDirection: 'row', gap: 8, paddingRight: 20, marginBottom: 14 },
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11,
    borderWidth: 0.5, borderColor: colors.border, backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.green, borderColor: colors.green },
  tabText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: '#747474' },
  tabTextActive: { color: colors.ink },
  tabCount: { fontFamily: fonts.bodyRegular, fontSize: 10, color: colors.ink3 },
  tabCountActive: { color: '#5a7d50' },

  /* Section + list */
  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3,
    letterSpacing: 0.6, marginBottom: 8, marginTop: 6,
  },
  txCard: { backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 12 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  txRowBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  txIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink, marginBottom: 3 },
  txMeta: { fontFamily: fonts.bodyRegular, fontSize: 11, color: colors.ink3 },
  txRight: { alignItems: 'flex-end' },
  txAmount: { fontFamily: fonts.heading, fontSize: 14, marginBottom: 4 },
  txStampRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  txDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.greenD },
  txStamp: { fontFamily: fonts.bodyMedium, fontSize: 9, color: '#9ca3af' },

  /* Empty */
  emptyState: { paddingVertical: 50, alignItems: 'center', gap: 10 },
  emptyText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3, textAlign: 'center', paddingHorizontal: 20 },
});

const sheet = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '90%', paddingHorizontal: 20, paddingTop: 8,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, letterSpacing: -0.5 },

  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3,
    letterSpacing: 0.6, marginTop: 14, marginBottom: 10,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 11,
    borderWidth: 0.5, borderColor: colors.border, backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2, maxWidth: 200 },
  chipTextActive: { color: colors.ink, fontFamily: fonts.bodyBold },

  applyBtn: {
    height: 54, borderRadius: 16, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center', marginTop: 16, marginBottom: 8,
  },
  applyText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.3 },
});

const cal = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface, borderRadius: 16,
    borderWidth: 0.5, borderColor: '#ededed',
    padding: 12, marginTop: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  month: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 10, color: colors.ink3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dayWrap: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  daySelected: { backgroundColor: 'rgba(116,255,94,0.25)', borderRadius: 0, width: '100%' },
  dayEndpoint: { backgroundColor: colors.green, borderRadius: 17, width: 34 },
  dayText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  dayTextEndpoint: { fontFamily: fonts.bodyBold, color: colors.ink },
  hint: { marginTop: 10, fontFamily: fonts.bodyRegular, fontSize: 11, color: colors.ink3, lineHeight: 15 },
});