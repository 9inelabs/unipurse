import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Share, ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

const INSURANCE_RATE = 0.10;

function naira(n) {
  return Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function nairaPlain(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
    + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
function fmtDay(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
function maskAcct(n) {
  if (!n) return '';
  return '*** ' + String(n).slice(-4);
}

export default function ContributionReceipt({ navigation, route }) {
  const { contributionId, circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data: c } = await supabase
        .from('contributions').select('*').eq('id', contributionId).single();
      if (!c) { setLoading(false); return; }

      const { data: circle } = await supabase
        .from('circles').select('name, frequency, next_contribution_date, member_limit, interval_days')
        .eq('id', c.circle_id).single();

      const { data: mem } = await supabase
        .from('circle_members').select('user_id, slot_number')
        .eq('id', c.member_id).single();

      // Bank details are private to each member and are no longer shown on
      // receipts. Read the contributor's name only (a safe field on profiles).
      let memberName = null;
      if (mem?.user_id) {
        const { data: prof } = await supabase
          .from('profiles').select('first_name, last_name')
          .eq('id', mem.user_id).single();
        memberName = [prof?.first_name, prof?.last_name].filter(Boolean).join(' ') || null;
      }

      setData({
        amount: c.amount,
        paidAt: c.paid_at || c.created_at,
        round: c.round_number,
        slot: mem?.slot_number,
        circleName: circle?.name || 'Circle',
        payoutDate: circle?.next_contribution_date,
        insuranceHeld: Math.round(Number(c.amount || 0) * INSURANCE_RATE),
        reference: c.paystack_reference || c.id?.slice(0, 18)?.toUpperCase(),
        memberName,
      });
    } catch (e) {
      console.error('[ContributionReceipt] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [contributionId]);

  useEffect(() => { load(); }, [load]);

  const onShare = async () => {
    if (!data) return;
    try {
      await Share.share({
        message: `UniPurse contribution receipt\n₦${naira(data.amount)} — ${data.circleName}\nRound ${data.round} · Ref ${data.reference}`,
      });
    } catch {}
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      </SafeAreaView>
    );
  }
  if (!data) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />
        <View style={styles.center}><Text style={styles.muted}>Receipt not found.</Text></View>
      </SafeAreaView>
    );
  }

  const backToCircle = () => {
    const cid = circleId || undefined;
    if (cid) {
      navigation.reset({
        index: 1,
        routes: [
          { name: 'Dashboard' },
          { name: 'CircleDetail', params: { circleId: cid } },
        ],
      });
    } else {
      navigation.navigate('Dashboard');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Reveal index={0}>
        <Header onBack={() => navigation.goBack()} onShare={onShare} colors={colors} styles={styles} />
      </Reveal>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        {/* Hero (amber, outgoing) */}
        <Reveal index={1}>
          <LinearGradient
            colors={isDark ? ['#231a00', colors.surface] : ['#fff6e0', '#ffeccb']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.amountRow}>
              <Text style={styles.currency}>₦</Text>
              <Text style={styles.amount}>{naira(data.amount)}</Text>
            </View>
            <View style={styles.sentPill}>
              <Feather name="check" size={12} color={colors.onGreen} />
              <Text style={styles.sentText}>CONTRIBUTION SENT</Text>
            </View>
            <Text style={styles.dateText}>{fmtDateTime(data.paidAt)}</Text>
          </LinearGradient>
        </Reveal>

        {/* Flow bank -> circle */}
        <Reveal index={2}>
          <View style={styles.flowCard}>
            <View style={styles.flowEnd}>
              <View style={styles.flowIconBlue}><Feather name="user" size={16} color={colors.blueD} /></View>
              <Text style={styles.flowName}>{data.memberName || 'Member'}</Text>
              <Text style={styles.flowSub}>Contributor</Text>
            </View>
            <Text style={styles.flowDashes}>– – – – – –</Text>
            <View style={styles.flowEnd}>
              <View style={styles.flowIconGreen}><Feather name="users" size={16} color={colors.posText} /></View>
              <Text style={styles.flowName}>{data.circleName}</Text>
              <Text style={styles.flowSub}>Circle</Text>
            </View>
          </View>
        </Reveal>

        {/* Detail rows */}
        <Reveal index={3}>
          <View style={styles.detailCard}>
            <Row label="Your Payout slot" value={`SLOT #${data.slot || '—'}${data.payoutDate ? ` · ${fmtDay(data.payoutDate)}` : ''}`} green colors={colors} styles={styles} />
            <Row label="From" value={data.memberName || 'Member'} bold colors={colors} styles={styles} />
            <Row label="Insurance Held" value={`₦${nairaPlain(data.insuranceHeld)}`} bold colors={colors} styles={styles} />
            <Row label="Reference" value={data.reference} muted last colors={colors} styles={styles} />
          </View>
        </Reveal>

        <Reveal index={4}>
          <Pressable onPress={backToCircle} style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}>
            <Text style={styles.primaryBtnText}>Back to Circle</Text>
          </Pressable>
          <Pressable onPress={() => navigation.goBack()} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Submit a Dispute</Text>
          </Pressable>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

function Header({ onBack, onShare, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.hBtn}>
        <Feather name="chevron-left" size={18} color={colors.ink} />
      </Pressable>
      <Text style={styles.hTitle}>Transaction detail</Text>
      {onShare ? (
        <Pressable onPress={onShare} hitSlop={8} style={styles.hBtn}>
          <Feather name="share" size={15} color={colors.ink} />
        </Pressable>
      ) : <View style={styles.hBtn} />}
    </View>
  );
}

function Row({ label, value, bold, green, muted, last, colors, styles }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[
        styles.rowValue,
        bold && { fontFamily: fonts.bodyBold },
        green && { color: colors.posText, fontFamily: fonts.bodyBold },
        muted && { color: colors.ink3, fontFamily: fonts.monoMedium },
      ]}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { fontFamily: fonts.bodyMedium, color: colors.ink2 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 },
  hBtn: { width: 35, height: 35, borderRadius: 11, backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS, alignItems: 'center', justifyContent: 'center' },
  hTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },

  content: { paddingHorizontal: 20 },

  hero: { borderRadius: 18, paddingVertical: 26, alignItems: 'center', marginBottom: 12 },
  amountRow: { flexDirection: 'row', alignItems: 'flex-start' },
  currency: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink2, marginTop: 6, marginRight: 2 },
  amount: { fontFamily: fonts.heading, fontSize: 40, color: colors.ink, letterSpacing: -1.5 },
  sentPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.amber, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, marginTop: 10 },
  sentText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.onGreen, letterSpacing: 0.5 },
  dateText: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },

  flowCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, padding: 16, marginBottom: 12 },
  flowEnd: { alignItems: 'center', width: 90 },
  flowIconGreen: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(116,255,94,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  flowIconBlue: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(51,157,255,0.14)', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  flowName: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink },
  flowSub: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3, marginTop: 1 },
  flowDashes: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, letterSpacing: 1 },

  detailCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, paddingHorizontal: 14, marginBottom: 24 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13 },
  rowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  rowLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },

  primaryBtn: { height: 54, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  primaryBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  secondaryBtn: { height: 50, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },
});
