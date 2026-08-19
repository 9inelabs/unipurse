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

function naira(n) {
  return Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
    + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
function maskAcct(n) {
  if (!n) return '';
  const s = String(n);
  return '*** ' + s.slice(-4);
}

export default function PayoutReceipt({ navigation, route }) {
  const { payoutId, circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data: p } = await supabase
        .from('payouts').select('*').eq('id', payoutId).single();
      if (!p) { setLoading(false); return; }

      const { data: circle } = await supabase
        .from('circles').select('name, member_limit, interval_days').eq('id', p.circle_id).single();

      const { data: mem } = await supabase
        .from('circle_members').select('user_id, slot_number')
        .eq('id', p.recipient_member_id).single();

      // Bank details are private to each member and are no longer shown on
      // receipts. Read the recipient's name only (a safe field on profiles).
      let memberName = null;
      if (mem?.user_id) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('first_name, last_name')
          .eq('id', mem.user_id).single();
        memberName = [prof?.first_name, prof?.last_name].filter(Boolean).join(' ') || null;
      }

      setData({
        amount: p.amount,
        paidAt: p.paid_at || p.created_at,
        round: p.round_number,
        memberLimit: circle?.member_limit,
        slot: mem?.slot_number,
        circleName: circle?.name || 'Circle',
        reference: p.paystack_transfer_reference || p.id?.slice(0, 18)?.toUpperCase(),
        memberName,
        status: p.status,
      });
    } catch (e) {
      console.error('[PayoutReceipt] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [payoutId]);

  useEffect(() => { load(); }, [load]);

  const onShare = async () => {
    if (!data) return;
    try {
      await Share.share({
        message: `UniPurse payout receipt\n₦${naira(data.amount)} — ${data.circleName}\nRound ${data.round} · Ref ${data.reference}`,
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
      // Reset so the receipt is dropped: back from the circle lands on the tabs.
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
        {/* Hero */}
        <Reveal index={1}>
          <LinearGradient
            colors={isDark ? ['#15231a', colors.surface] : ['#eafff0', '#dafbe6']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.heroPill}>
              <Feather name="arrow-up-right" size={11} color={colors.posText} />
              <Text style={styles.heroPillText}>PAYOUT RECEIVED</Text>
            </View>
            <View style={styles.amountRow}>
              <Text style={styles.currency}>₦</Text>
              <Text style={styles.amount}>{naira(data.amount)}</Text>
            </View>
            <View style={styles.settledPill}>
              <Feather name="check" size={12} color={colors.onGreen} />
              <Text style={styles.settledText}>SETTLED TO YOUR BANK</Text>
            </View>
            <Text style={styles.dateText}>{fmtDateTime(data.paidAt)}</Text>
          </LinearGradient>
        </Reveal>

        {/* Flow circle -> bank */}
        <Reveal index={2}>
          <View style={styles.flowCard}>
            <View style={styles.flowEnd}>
              <View style={styles.flowIconGreen}><Feather name="users" size={16} color={colors.posText} /></View>
              <Text style={styles.flowName}>{data.circleName}</Text>
              <Text style={styles.flowSub}>Circle</Text>
            </View>
            <Text style={styles.flowDashes}>– – – – – –</Text>
            <View style={styles.flowEnd}>
              <View style={styles.flowIconBlue}><Feather name="user" size={16} color={colors.blueD} /></View>
              <Text style={styles.flowName}>{data.memberName || 'Member'}</Text>
              <Text style={styles.flowSub}>Recipient</Text>
            </View>
          </View>
        </Reveal>

        {/* Detail rows */}
        <Reveal index={3}>
          <View style={styles.detailCard}>
            <Row label="Movement type" value="Round Payout" bold colors={colors} styles={styles} />
            <Row label="Circle" value={data.circleName} bold colors={colors} styles={styles} />
            <Row label="Round" value={`${data.round} of ${data.memberLimit || '—'}`} bold colors={colors} styles={styles} />
            <Row label="Your Slot" value={`SLOT #${data.slot || '—'}`} green colors={colors} styles={styles} />
            <Row label="Reference" value={data.reference} muted last colors={colors} styles={styles} />
          </View>
        </Reveal>

        {/* Note */}
        <Reveal index={4}>
          <View style={styles.noteCard}>
            <Feather name="check" size={15} color={colors.posText} />
            <Text style={styles.noteText}>
              Money moved straight from the Circle to your linked bank account. UniPurse never held this money.
            </Text>
          </View>
        </Reveal>

        <Reveal index={5}>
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

  hero: { borderRadius: 18, paddingVertical: 24, alignItems: 'center', marginBottom: 12 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.7)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16 },
  heroPillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3, letterSpacing: 0.6 },
  amountRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 12 },
  currency: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink2, marginTop: 6, marginRight: 2 },
  amount: { fontFamily: fonts.heading, fontSize: 40, color: colors.ink, letterSpacing: -1.5 },
  settledPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.green, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, marginTop: 8 },
  settledText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.onGreen, letterSpacing: 0.5 },
  dateText: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },

  flowCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, padding: 16, marginBottom: 12 },
  flowEnd: { alignItems: 'center', width: 90 },
  flowIconGreen: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(116,255,94,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  flowIconBlue: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(51,157,255,0.14)', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  flowName: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink },
  flowSub: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3, marginTop: 1 },
  flowDashes: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, letterSpacing: 1 },

  detailCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, paddingHorizontal: 14, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13 },
  rowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  rowLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },

  noteCard: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(116,255,94,0.10)', borderRadius: 14, padding: 14, marginBottom: 24, borderWidth: colors.hairline, borderColor: 'rgba(116,255,94,0.25)' },
  noteText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 18 },

  primaryBtn: { height: 54, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  primaryBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  secondaryBtn: { height: 50, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },
});
