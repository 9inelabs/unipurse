import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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

function formatRefundDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function deterministicTint(id) {
  const palette = [
    { bg: '#5be346', fg: '#173404' }, // green
    { bg: '#339dff', fg: '#fff' },    // blue
    { bg: '#f59e0b', fg: '#fff' },    // amber
    { bg: '#a78bfa', fg: '#fff' },    // purple
    { bg: '#fb7185', fg: '#fff' },    // pink
    { bg: '#22c55e', fg: '#fff' },    // emerald
  ];
  let hash = 0;
  for (let i = 0; i < (id || '').length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return palette[hash % palette.length];
}

// Estimate cycle end date: start_date + (member_limit × cadence_days)
function estimateCycleEndDate(circle) {
  if (!circle.start_date) return null;
  const cadenceDays = intervalDays(circle);
  const rounds = circle.member_limit || 1;
  const start = new Date(circle.start_date);
  start.setDate(start.getDate() + rounds * cadenceDays);
  return start.toISOString();
}

function poolStatusLabel(used, balance, colors) {
  if (used === 0) return { text: 'ACTIVE · UNUSED', color: colors.greenD };
  if (balance === 0) return { text: 'FULLY USED', color: colors.red };
  return { text: 'PARTIALLY USED', color: colors.amberD };
}

export default function InsurancePool({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]); // [{ circle, myShare, used, refundDate }]

  const load = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) { setRows([]); return; }

      // 1. Find my circle memberships (active and completed).
      const { data: memberships } = await supabase
        .from('circle_members')
        .select('id, circle_id, status')
        .eq('user_id', uid);
      const myMemberships = (memberships || []).filter(m => m.status !== 'removed');
      const myMembershipIds = myMemberships.map(m => m.id);
      const circleIds = [...new Set(myMemberships.map(m => m.circle_id))];

      if (circleIds.length === 0) { setRows([]); return; }

      // 2. Pull circles + my personal transactions + total debits-out per circle in parallel.
      const [circlesRes, myTxnsRes, allDebitsRes] = await Promise.all([
        supabase.from('circles')
          .select('id, name, status, member_limit, contribution_amount, cadence, start_date, insurance_pool_balance, completed_at, archived_at, interval_days')
          .in('id', circleIds)
          .is('archived_at', null),
        supabase.from('insurance_pool_transactions')
          .select('circle_id, amount, kind')
          .in('circle_id', circleIds)
          .eq('user_id', uid)
          .eq('kind', 'credit_contribution'),
        supabase.from('insurance_pool_transactions')
          .select('circle_id, amount, kind')
          .in('circle_id', circleIds)
          .eq('kind', 'debit_cover_default'),
      ]);

      const myShareByCircle = new Map();
      (myTxnsRes.data || []).forEach(t => {
        myShareByCircle.set(t.circle_id, (myShareByCircle.get(t.circle_id) || 0) + Number(t.amount || 0));
      });

      const usedByCircle = new Map();
      (allDebitsRes.data || []).forEach(t => {
        usedByCircle.set(t.circle_id, (usedByCircle.get(t.circle_id) || 0) + Number(t.amount || 0));
      });

      const composed = (circlesRes.data || []).map(c => ({
        circle: c,
        myShare: myShareByCircle.get(c.id) || 0,
        used: usedByCircle.get(c.id) || 0,
        refundDate: c.completed_at || estimateCycleEndDate(c),
      })).filter(row => row.myShare > 0); // only show circles where I have a share

      setRows(composed);
    } catch (e) {
      console.error('[InsurancePool] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Live ledger updates. RLS already scopes delivered rows to the user's circles,
  // so any INSERT here is relevant to me. Debounce briefly (a single contribution
  // can write more than one row) and re-run the load so per-circle balances, my
  // share, and the total refresh without a manual pull.
  useEffect(() => {
    let timer = null;
    const channel = supabase
      .channel('insurance_pool_transactions:self')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'insurance_pool_transactions' },
        () => {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => { load(); }, 400);
        }
      )
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [load]);

  const totalHeld = rows.reduce((s, r) => s + r.myShare, 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Insurance pool</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading && rows.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {/* How your pool works */}
          <Reveal index={0}>
            <View style={[styles.banner, styles.bannerAmber]}>
              <View style={[styles.bannerIcon, { backgroundColor: colors.amber }]}>
                <Feather name="shield" size={18} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>How your pool works</Text>
                <Text style={styles.bannerBody}>
                  10% of every contribution is held here. It protects your circles against defaults and is refunded to you at cycle end if unused.
                </Text>
              </View>
            </View>
          </Reveal>

          {/* UCR explainer */}
          <Reveal index={1}>
            <View style={[styles.banner, styles.bannerBlue]}>
              <View style={[styles.bannerIcon, { backgroundColor: colors.blue }]}>
                <Feather name="home" size={18} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.bannerTitleRow}>
                  <Text style={styles.bannerTitle}>And if the pool runs short</Text>
                  <View style={styles.ucrPill}>
                    <Text style={styles.ucrPillText}>UCR</Text>
                  </View>
                </View>
                <Text style={styles.bannerBody}>
                  The UniPurse Central Reserve — a UniPurse-funded reserve, never built from member contributions — steps in if a default is bigger than your pool can cover.
                </Text>
              </View>
            </View>
          </Reveal>

          {rows.length === 0 ? (
            <Reveal index={2}>
              <View style={styles.emptyWrap}>
                <Feather name="shield" size={28} color={colors.ink3} />
                <Text style={styles.emptyText}>
                  You'll see your insurance pool here once you've made your first contribution.
                </Text>
              </View>
            </Reveal>
          ) : (
            <>
              {/* Held per circle */}
              <Reveal index={2}>
                <Text style={styles.sectionLabel}>Held per circle</Text>
                <View style={styles.listCard}>
                  {rows.map((row, idx) => {
                    const tint = deterministicTint(row.circle.id);
                    const status = poolStatusLabel(row.used, row.circle.insurance_pool_balance, colors);
                    return (
                      <Pressable
                        key={row.circle.id}
                        onPress={() => navigation.navigate('CircleInsuranceDetail', { circleId: row.circle.id })}
                        style={({ pressed }) => [
                          styles.listRow,
                          idx < rows.length - 1 && styles.listRowBorder,
                          pressed && { backgroundColor: 'rgba(0,0,0,0.02)' },
                        ]}
                      >
                        <View style={[styles.tintAvatar, { backgroundColor: tint.bg }]}>
                          <Text style={[styles.tintAvatarText, { color: tint.fg }]}>
                            {(row.circle.name || '?').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.circleName} numberOfLines={1}>{row.circle.name}</Text>
                        <View style={styles.listRowRight}>
                          <Text style={styles.shareAmount}>{formatNaira(row.myShare)}</Text>
                          <Text style={[styles.statusText, { color: status.color }]}>
                            {status.text}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}

                  {/* Total held footer */}
                  <View style={styles.totalFooter}>
                    <Text style={styles.totalLabel}>
                      Total held · {rows.length} {rows.length === 1 ? 'circle' : 'circles'}
                    </Text>
                    <Text style={styles.totalAmount}>{formatNaira(totalHeld)}</Text>
                  </View>
                </View>
              </Reveal>

              {/* Projected refund */}
              <Reveal index={3}>
                <Text style={styles.sectionLabel}>Projected refund</Text>
                <View style={styles.refundCard}>
                  <Text style={styles.refundSummary}>
                    If every circle finishes with no defaults, you could receive{' '}
                    <Text style={styles.refundSummaryBold}>{formatNaira(totalHeld)}</Text>
                    {' '}back at cycle end.
                  </Text>
                  <View style={styles.refundDivider} />
                  {rows.map((row, idx) => (
                    <View
                      key={row.circle.id}
                      style={[styles.refundRow, idx < rows.length - 1 && styles.refundRowBorder]}
                    >
                      <Text style={styles.refundCircleName} numberOfLines={1}>{row.circle.name}</Text>
                      <Text style={styles.refundDate}>
                        Refund est. {formatRefundDate(row.refundDate)}
                      </Text>
                    </View>
                  ))}
                </View>
              </Reveal>

              {/* Footnote */}
              <Reveal index={4}>
                <View style={styles.footnote}>
                  <Feather name="info" size={14} color={colors.blueD} />
                  <Text style={styles.footnoteText}>
                    Refunds are sent straight to your linked bank account — no action needed from you.
                  </Text>
                </View>
              </Reveal>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink },

  scroll: { paddingHorizontal: 20, paddingBottom: 28 },

  /* Top banners */
  banner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    padding: 14, borderRadius: 16, marginBottom: 10,
    borderWidth: colors.hairline,
  },
  bannerAmber: { backgroundColor: colors.amberSub, borderColor: colors.amberB },
  bannerBlue: { backgroundColor: colors.blueSub, borderColor: colors.blue },
  bannerIcon: {
    width: 36, height: 36, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  bannerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bannerTitle: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink, letterSpacing: -0.2 },
  bannerBody: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2, lineHeight: 18, letterSpacing: -0.1 },
  ucrPill: {
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5,
    backgroundColor: colors.blue,
  },
  ucrPillText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff', letterSpacing: 0.5 },

  /* Section labels */
  sectionLabel: {
    marginTop: 18, marginBottom: 8,
    fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2,
  },

  /* Held-per-circle list */
  listCard: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingTop: 4, paddingBottom: 0,
  },
  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  listRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  tintAvatar: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  tintAvatarText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  circleName: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  listRowRight: { alignItems: 'flex-end' },
  shareAmount: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  statusText: { marginTop: 2, fontFamily: fonts.bodyBold, fontSize: 9, letterSpacing: 0.4 },

  /* Total footer (green band inside the list card) */
  totalFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 13,
    backgroundColor: 'rgba(116,255,94,0.16)',
    borderBottomLeftRadius: 14, borderBottomRightRadius: 14,
    borderTopWidth: colors.hairline, borderTopColor: 'rgba(116,255,94,0.32)',
  },
  totalLabel: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.greenD, letterSpacing: -0.2 },
  totalAmount: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.greenD, letterSpacing: -0.4 },

  /* Projected refund card */
  refundCard: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4,
  },
  refundSummary: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2,
    lineHeight: 18, letterSpacing: -0.1,
  },
  refundSummaryBold: { fontFamily: fonts.bodyBold, color: colors.ink },
  refundDivider: { height: colors.hairline, backgroundColor: colors.border, marginVertical: 10 },
  refundRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10,
  },
  refundRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  refundCircleName: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, letterSpacing: -0.2 },
  refundDate: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.ink, letterSpacing: -0.2 },

  /* Footnote */
  footnote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    marginTop: 16, padding: 12, borderRadius: 12,
    backgroundColor: colors.blueSub, borderWidth: colors.hairline, borderColor: colors.blue,
  },
  footnoteText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5,
    color: colors.ink2, lineHeight: 17, letterSpacing: -0.1,
  },

  /* Empty state */
  emptyWrap: { marginTop: 40, alignItems: 'center', gap: 12 },
  emptyText: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2,
    textAlign: 'center', paddingHorizontal: 40, lineHeight: 18,
  },
});
