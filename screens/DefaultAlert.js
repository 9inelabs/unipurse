import { useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

function nairaPlain(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}
function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join('');
}

export default function DefaultAlert({ navigation, route }) {
  const {
    circleId, circleName, memberName, amount, round, memberLimit,
  } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const steps = [
    { icon: 'check', tone: 'done', title: 'Member notified', body: 'Automatic reminder sent by push and SMS.', tag: 'DONE' },
    { icon: 'check', tone: 'done', title: 'Insurance covering the shortfall', body: `₦${nairaPlain(amount)} drawn from the circle's insurance pool.`, tag: 'DONE' },
    { icon: 'clock', tone: 'active', title: 'Contacting member for recovery', body: 'Our team is reaching out to arrange repayment.', tag: 'ACTIVE' },
    { icon: null, tone: 'pending', title: 'Credit bureau report', body: 'Only if unresolved within 14 days.', tag: 'IF NEEDED' },
  ];

  const viewCircle = () => {
    if (circleId) navigation.navigate('CircleDetail', { circleId });
    else navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.hBtn}>
          <Feather name="x" size={18} color={colors.ink} />
        </Pressable>
        <Text style={styles.hTitle}>Circle update</Text>
        <View style={styles.hBtn} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.heroIcon}>
          <Feather name="alert-triangle" size={30} color={colors.onGreen} />
        </View>
        <Text style={styles.title}>A member missed{'\n'}a contribution</Text>
        <Text style={styles.subtitle}>
          Insurance has stepped in automatically — here is exactly what is happening.
        </Text>

        {/* Summary */}
        <View style={styles.summaryCard}>
          <SumRow label="Circle" value={circleName || 'Your circle'} bold styles={styles} colors={colors} />
          <SumRow label="Member" value={memberName || 'A member'} avatar styles={styles} colors={colors} />
          <SumRow label="Missed amount" value={`₦${nairaPlain(amount)}`} bold styles={styles} colors={colors} />
          <SumRow label="Round" value={`#${round || '—'}${memberLimit ? ` of ${memberLimit}` : ''}`} bold last styles={styles} colors={colors} />
        </View>

        <Text style={styles.sectionTitle}>What we're doing</Text>
        <View style={styles.stepsCard}>
          {steps.map((s, i) => (
            <View key={i} style={[styles.step, i < steps.length - 1 && styles.stepBorder]}>
              <View style={[
                styles.stepIcon,
                s.tone === 'done' && { backgroundColor: '#22c55e' },
                s.tone === 'active' && { backgroundColor: colors.amber },
                s.tone === 'pending' && { backgroundColor: colors.elev },
              ]}>
                {s.icon
                  ? <Feather name={s.icon} size={13} color={s.tone === 'pending' ? colors.ink3 : '#fff'} />
                  : <Text style={styles.stepIconNum}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepTitle, s.tone === 'pending' && { color: colors.ink3 }]}>{s.title}</Text>
                <Text style={styles.stepBody}>{s.body}</Text>
              </View>
              <View style={[
                styles.stepTag,
                s.tone === 'done' && { backgroundColor: 'rgba(34,197,94,0.14)' },
                s.tone === 'active' && { backgroundColor: colors.amberSub },
              ]}>
                <Text style={[
                  styles.stepTagText,
                  s.tone === 'done' && { color: colors.posText },
                  s.tone === 'active' && { color: colors.amberD },
                ]}>{s.tag}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Safe banner */}
        <View style={styles.safeBanner}>
          <View style={styles.safeIcon}><Feather name="shield" size={15} color={colors.posText} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.safeTitle}>Your payout is safe</Text>
            <Text style={styles.safeBody}>
              Your payout schedule is not affected. The insurance pool has fully covered the shortfall.
            </Text>
          </View>
        </View>

        <Pressable onPress={() => navigation.goBack()} style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}>
          <Text style={styles.primaryBtnText}>Understood</Text>
        </Pressable>
        <Pressable onPress={viewCircle} style={styles.linkBtn}>
          <Text style={styles.linkBtnText}>View circle</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function SumRow({ label, value, bold, avatar, last, styles, colors }) {
  return (
    <View style={[styles.sumRow, !last && styles.sumRowBorder]}>
      <Text style={styles.sumLabel}>{label}</Text>
      <View style={styles.sumRight}>
        {avatar && (
          <View style={styles.sumAvatar}>
            <Text style={styles.sumAvatarText}>{getInitials(value)}</Text>
          </View>
        )}
        <Text style={[styles.sumValue, bold && { fontFamily: fonts.bodyBold }]}>{value}</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 },
  hBtn: { width: 35, height: 35, borderRadius: 11, backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS, alignItems: 'center', justifyContent: 'center' },
  hTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },

  content: { paddingHorizontal: 20 },

  // Hero uses amber bg — icon on amber is '#fff' which is fine in both modes
  heroIcon: { alignSelf: 'center', width: 64, height: 64, borderRadius: 18, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 16 },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, textAlign: 'center', marginBottom: 8, lineHeight: 28 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', lineHeight: 20, marginBottom: 18, paddingHorizontal: 12 },

  summaryCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, paddingHorizontal: 14, marginBottom: 22 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
  sumRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  sumLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  sumRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sumValue: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  sumAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fb7185', alignItems: 'center', justifyContent: 'center' },
  sumAvatarText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff' },

  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 10 },

  stepsCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS, paddingHorizontal: 14, marginBottom: 16 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14 },
  stepBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  stepIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stepIconNum: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3 },
  stepTitle: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, marginBottom: 2 },
  stepBody: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, lineHeight: 17 },
  stepTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.elev },
  stepTagText: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.ink3, letterSpacing: 0.4 },

  safeBanner: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(116,255,94,0.10)', borderWidth: colors.hairline, borderColor: 'rgba(116,255,94,0.25)', borderRadius: 14, padding: 14, marginBottom: 22 },
  safeIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: 'rgba(116,255,94,0.2)', alignItems: 'center', justifyContent: 'center' },
  safeTitle: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, marginBottom: 2 },
  safeBody: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17 },

  primaryBtn: { height: 54, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  // Text on green button — must use onGreen
  primaryBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  linkBtn: { height: 44, alignItems: 'center', justifyContent: 'center' },
  linkBtnText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },
});
