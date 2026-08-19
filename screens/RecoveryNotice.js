import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

const RECOVERY_FEE_RATE = 0.10;

function nairaPlain(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}
function fmtDay(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

const STEPS = [
  { n: 1, tag: 'NOW',     title: 'Pay now to stop further action', body: 'Clearing the balance today resolves this immediately.', active: true },
  { n: 2, tag: '72 HRS',  title: 'After 72 hours', body: 'A formal recovery notice is issued.' },
  { n: 3, tag: '14 DAYS', title: 'After 14 days', body: 'Your BVN is reported to credit bureaus.' },
  { n: 4, tag: '30 DAYS', title: 'After 30 days', body: 'A legal recovery process may begin.' },
];

export default function RecoveryNotice({ navigation, route }) {
  const { contributionId, circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data: c } = await supabase
        .from('contributions').select('*').eq('id', contributionId).single();
      if (!c) { setLoading(false); return; }
      const { data: circle } = await supabase
        .from('circles').select('name, interval_days').eq('id', c.circle_id).single();
      setData({
        amount: Number(c.amount || 0),
        circleName: circle?.name || 'your circle',
        dueDate: c.due_date,
        circleId: c.circle_id,
      });
    } catch (e) {
      console.error('[RecoveryNotice] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [contributionId]);

  useEffect(() => { load(); }, [load]);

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
        <View style={styles.center}><Text style={styles.muted}>Details not found.</Text></View>
      </SafeAreaView>
    );
  }

  const fee = Math.round(data.amount * RECOVERY_FEE_RATE);
  const total = data.amount + fee;

  const payNow = () => {
    // Wire to Paystack / record_contribution recovery flow later.
    Alert.alert('Pay now', 'Payment flow will be connected to Paystack.');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <Reveal index={0}>
          <View style={styles.heroIcon}>
            <Feather name="alert-triangle" size={30} color="#fff" />
          </View>
          <Text style={styles.title}>Action required</Text>
          <Text style={styles.subtitle}>
            A contribution was missed. Settling it now keeps your trust score and circle standing intact.
          </Text>
        </Reveal>

        <Reveal index={1}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryText}>
              You missed your contribution of{' '}
              <Text style={styles.summaryBold}>₦{nairaPlain(data.amount)}</Text> to{' '}
              <Text style={styles.summaryBold}>{data.circleName}</Text>
              {data.dueDate ? <> on <Text style={styles.summaryBold}>{fmtDay(data.dueDate)}</Text>.</> : '.'}
            </Text>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Text style={styles.sectionTitle}>What happens next</Text>
          <View style={styles.stepsCard}>
            {STEPS.map((s, i) => (
              <View key={s.n} style={[styles.step, i < STEPS.length - 1 && styles.stepBorder]}>
                <View style={[styles.stepNum, s.active && styles.stepNumActive]}>
                  <Text style={[styles.stepNumText, s.active && styles.stepNumTextActive]}>{s.n}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stepTitle, !s.active && { color: colors.ink2 }]}>{s.title}</Text>
                  <Text style={styles.stepBody}>{s.body}</Text>
                </View>
                <View style={[styles.stepTag, s.active && styles.stepTagActive]}>
                  <Text style={[styles.stepTagText, s.active && styles.stepTagTextActive]}>{s.tag}</Text>
                </View>
              </View>
            ))}
          </View>
        </Reveal>

        <Reveal index={3}>
          <Text style={styles.sectionTitle}>Outstanding amount</Text>
          <View style={styles.amountCard}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel}>Original contribution</Text>
              <Text style={styles.amountValue}>₦{nairaPlain(data.amount)}</Text>
            </View>
            <View style={[styles.amountRow, styles.amountRowBorder]}>
              <Text style={styles.amountLabel}>Recovery fee (10%)</Text>
              <Text style={styles.amountValue}>₦{nairaPlain(fee)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total due</Text>
              <Text style={styles.totalValue}>₦{nairaPlain(total)}</Text>
            </View>
          </View>
        </Reveal>

        <Reveal index={4}>
          <Pressable onPress={payNow} style={({ pressed }) => [styles.payBtn, pressed && { opacity: 0.9 }]}>
            <Text style={styles.payBtnText}>Pay ₦{nairaPlain(total)} now</Text>
          </Pressable>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

function Header({ onBack, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.hBtn}>
        <Feather name="chevron-left" size={18} color={colors.ink} />
      </Pressable>
      <Text style={styles.hTitle}>Action required</Text>
      <View style={styles.hBtn} />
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

  content: { paddingHorizontal: 20, alignItems: 'stretch' },

  heroIcon: { alignSelf: 'center', width: 64, height: 64, borderRadius: 18, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 16 },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, textAlign: 'center', marginBottom: 8 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', lineHeight: 20, marginBottom: 18, paddingHorizontal: 8 },

  summaryCard: { borderWidth: colors.hairline, borderColor: colors.borderS, borderRadius: 14, padding: 14, backgroundColor: colors.surface, marginBottom: 20 },
  summaryText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink, lineHeight: 20 },
  summaryBold: { fontFamily: fonts.bodyBold },

  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 10 },

  stepsCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, paddingHorizontal: 14, marginBottom: 22 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14 },
  stepBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.elev, alignItems: 'center', justifyContent: 'center' },
  // Active step uses amber background — text must use onGreen equivalent (here ink is fine, amber is dark enough in both themes)
  stepNumActive: { backgroundColor: colors.amber },
  stepNumText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3 },
  stepNumTextActive: { color: colors.onGreen },
  stepTitle: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, marginBottom: 2 },
  stepBody: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, lineHeight: 17 },
  stepTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.elev },
  stepTagActive: { backgroundColor: colors.amberSub },
  stepTagText: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.ink3, letterSpacing: 0.4 },
  stepTagTextActive: { color: colors.amberD },

  amountCard: { borderWidth: colors.hairline, borderColor: colors.redB, borderRadius: 16, overflow: 'hidden', marginBottom: 20 },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 13, backgroundColor: colors.redSub },
  amountRowBorder: { borderTopWidth: colors.hairline, borderTopColor: colors.redB },
  amountLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  amountValue: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.ink },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14, backgroundColor: colors.redSub },
  totalLabel: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  totalValue: { fontFamily: fonts.monoBold, fontSize: 18, color: colors.redD },

  payBtn: { height: 54, borderRadius: 16, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  payBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: '#fff' },
});
