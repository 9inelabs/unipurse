import { useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

function nairaPlain(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}

const RECOVERY_FEE_RATE = 0.10;

export default function InsuranceRestored({ navigation, route }) {
  const {
    circleId, memberName, amount, poolBalance,
  } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const recovered = Number(amount || 0);
  const fee = Math.round(recovered * RECOVERY_FEE_RATE);

  const viewPool = () => {
    // Route to insurance/protection screen if you add one; for now, the circle.
    if (circleId) navigation.navigate('CircleDetail', { circleId });
    else navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.hTitle}>Circle update</Text>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.hBtn}>
          <Feather name="x" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <Reveal index={0}>
          <View style={styles.heroIcon}>
            <Feather name="shield" size={30} color={colors.onGreen} />
          </View>
          <Text style={styles.title}>Insurance pool restored</Text>
          <Text style={styles.subtitle}>
            Good news — <Text style={styles.subtitleBold}>{memberName || 'A member'}</Text> repaid the contribution that insurance had covered. Your circle's pool is topped back up.
          </Text>
        </Reveal>

        <Reveal index={1}>
          <View style={styles.card}>
            <Row label="Recovered from member" value={`₦${nairaPlain(recovered)}`} styles={styles} />
            <Row label="Returned to insurance pool" value={`₦${nairaPlain(recovered)}`} styles={styles} />
            <Row label="Recovery fee · kept by UniPurse" value={`₦${nairaPlain(fee)}`} styles={styles} />
            <View style={styles.balanceRow}>
              <Text style={styles.balanceLabel}>Pool balance now</Text>
              <Text style={styles.balanceValue}>
                {poolBalance != null ? `₦${nairaPlain(poolBalance)}` : '—'}
              </Text>
            </View>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Text style={styles.sectionTitle}>What this means</Text>
          <View style={styles.meaningGreen}>
            <View style={styles.meaningIcon}><Feather name="shield" size={14} color={colors.posText} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.meaningTitle}>Your cover is full again</Text>
              <Text style={styles.meaningBody}>
                The pool is back to full strength to protect every member for the rest of this cycle.
              </Text>
            </View>
          </View>
          <View style={styles.meaningBlue}>
            <Feather name="info" size={14} color={colors.blueD} style={{ marginTop: 1 }} />
            <Text style={styles.meaningBlueText}>
              The recovery fee covers the cost of retrieving the funds — it is not taken from your contributions.
            </Text>
          </View>
        </Reveal>

        <Reveal index={3}>
          <Pressable onPress={viewPool} style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}>
            <Text style={styles.primaryBtnText}>View insurance pool</Text>
          </Pressable>
          <Pressable onPress={() => navigation.goBack()} style={styles.linkBtn}>
            <Text style={styles.linkBtnText}>Dismiss</Text>
          </Pressable>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value, styles }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 },
  hBtn: { width: 35, height: 35, borderRadius: 11, backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS, alignItems: 'center', justifyContent: 'center' },
  hTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },

  content: { paddingHorizontal: 20 },

  heroIcon: { alignSelf: 'center', width: 64, height: 64, borderRadius: 18, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 16 },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.posText, textAlign: 'center', marginBottom: 8 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', lineHeight: 20, marginBottom: 20, paddingHorizontal: 8 },
  subtitleBold: { fontFamily: fonts.bodyBold, color: colors.ink },

  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, paddingHorizontal: 14, marginBottom: 22, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  rowLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  rowValue: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.ink },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, backgroundColor: 'rgba(116,255,94,0.12)', marginHorizontal: -14, paddingHorizontal: 14 },
  balanceLabel: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  balanceValue: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.posText },

  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 10 },

  meaningGreen: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(116,255,94,0.10)', borderWidth: colors.hairline, borderColor: 'rgba(116,255,94,0.25)', borderRadius: 14, padding: 14, marginBottom: 10 },
  meaningIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: 'rgba(116,255,94,0.2)', alignItems: 'center', justifyContent: 'center' },
  meaningTitle: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, marginBottom: 2 },
  meaningBody: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17 },
  meaningBlue: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(51,157,255,0.08)', borderWidth: colors.hairline, borderColor: 'rgba(51,157,255,0.22)', borderRadius: 14, padding: 14, marginBottom: 22 },
  meaningBlueText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17 },

  primaryBtn: { height: 54, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  // Text on green button — must use onGreen
  primaryBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  linkBtn: { height: 44, alignItems: 'center', justifyContent: 'center' },
  linkBtnText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },
});
