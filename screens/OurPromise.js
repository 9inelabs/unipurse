import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

const POINTS = [
  {
    n: '01',
    title: 'The Insurance Fund',
    body: "10% of each member's contribution is pooled into a group insurance fund. If a cycle ends with no defaults, every member receives their share refunded.",
  },
  {
    n: '02',
    title: 'When someone defaults',
    body: 'We notify them 3 times before the payment date. If still unpaid, the fund covers the shortfall. The cycle continues — your payout is never delayed.',
  },
  {
    n: '03',
    title: 'Our recovery process',
    body: 'Phone and SMS contact, BVN reported to credit bureaus, possible legal action for large amounts. All members are kept informed of status.',
  },
  {
    n: '04',
    title: 'Service fee',
    body: 'A 2% service fee is deducted from every payout to cover platform operations, fraud prevention, and customer support.',
  },
  {
    n: '05',
    title: 'Your responsibilities',
    body: 'Keep your bank account funded, contact details current, and your PIN private. Never share verification codes with anyone.',
  },
];

export default function OurPromise({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [agreed, setAgreed] = useState(false);

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Our Promise to You</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {/* Protected banner */}
          <Reveal index={0}>
            <View style={styles.banner}>
              <View style={styles.bannerIcon}>
                <Feather name="shield" size={20} color={colors.onGreen} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>You are protected</Text>
                <Text style={styles.bannerSub}>
                  Read our insurance and default-protection policy before continuing
                </Text>
              </View>
            </View>
          </Reveal>

          {/* Numbered points */}
          <Reveal index={1}>
            {POINTS.map((p, i) => (
              <View key={p.n} style={[styles.point, i !== POINTS.length - 1 && styles.pointBorder]}>
                <View style={styles.numTile}>
                  <Text style={styles.numText}>{p.n}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pointTitle}>{p.title}</Text>
                  <Text style={styles.pointBody}>{p.body}</Text>
                </View>
              </View>
            ))}
          </Reveal>

          {/* Agreement */}
          <Reveal index={2}>
            <Pressable onPress={() => setAgreed(a => !a)} style={styles.agreeRow}>
              <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
                {agreed && <Feather name="check" size={14} color="#fff" />}
              </View>
              <Text style={styles.agreeText}>
                I have read and agreed to the{' '}
                <Text style={styles.link}>Insurance Policy</Text>,{' '}
                <Text style={styles.link}>Terms of Service</Text> and{' '}
                <Text style={styles.link}>Privacy Policy</Text>
              </Text>
            </Pressable>
          </Reveal>
        </ScrollView>
      </SafeAreaView>

      {/* CTA */}
      <View style={[styles.ctaBar, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <Pressable
          onPress={() => agreed && navigation.navigate('TwoLayerProtection')}
          disabled={!agreed}
          style={({ pressed }) => [
            styles.cta,
            !agreed && styles.ctaDisabled,
            pressed && agreed && { opacity: 0.9 },
          ]}
        >
          <Text style={[styles.ctaText, !agreed && styles.ctaTextDisabled]}>I agree & continue</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safe: { flex: 1, backgroundColor: colors.bg },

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

  scroll: { paddingHorizontal: 20, paddingBottom: 120 },

  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 16, marginBottom: 8,
    backgroundColor: 'rgba(116,255,94,0.10)',
    borderWidth: colors.hairline, borderColor: 'rgba(116,255,94,0.45)',
  },
  bannerIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  bannerTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  bannerSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2, lineHeight: 17 },

  point: { flexDirection: 'row', gap: 14, paddingVertical: 18 },
  pointBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  numTile: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: 'rgba(116,255,94,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  numText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.posText },
  pointTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, marginBottom: 5 },
  pointBody: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, lineHeight: 19 },

  agreeRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 18 },
  checkbox: {
    width: 24, height: 24, borderRadius: 7, marginTop: 1,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: '#22c55e', borderColor: '#22c55e' },
  agreeText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, lineHeight: 19 },
  link: { fontFamily: fonts.bodySemiBold, color: colors.blue },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg, borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  cta: { height: 56, borderRadius: 18, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  ctaDisabled: { backgroundColor: 'rgba(0,0,0,0.08)' },
  // Text on green button — must use onGreen; disabled falls back to ink3
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  ctaTextDisabled: { color: colors.ink3 },
});
