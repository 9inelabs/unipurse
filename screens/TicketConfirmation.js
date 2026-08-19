import { useEffect, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Animated, Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { useToast } from '../components/Toast';
import Reveal from '../components/Reveal';

const STEPS = [
  'Our team reviews your submission and the evidence you attached.',
  'We may contact you through the ticket if we need more details.',
  'The resolution is communicated via notification and email.',
];

export default function TicketConfirmation({ navigation, route }) {
  const { reference, disputeId } = route?.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
  }, [scale]);

  const backToHome = () => navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] });
  const trackTicket = () => navigation.navigate('DisputeDetail', { disputeId, reference });

  const copyRef = async () => {
    if (!reference) return;
    try {
      await Clipboard.setStringAsync(String(reference));
      showToast({ title: 'Copied', body: 'Ticket reference copied.' });
    } catch { /* ignore */ }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable onPress={backToHome} hitSlop={8} style={styles.closeBtn}>
          <Feather name="x" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Check hero */}
        <Reveal index={0} style={{ alignItems: 'center' }}>
          <View style={styles.heroBlock}>
            <View style={[styles.ring, styles.ringOuter]} />
            <View style={[styles.ring, styles.ringMid]} />
            <Animated.View style={[styles.checkCircle, { transform: [{ scale }] }]}>
              <Feather name="check" size={44} color={colors.onGreen} />
            </Animated.View>
          </View>

          <Text style={styles.title}>Dispute submitted 🎯</Text>
          <Text style={styles.subtitle}>
            We'll review your case and respond within 2 hours. You'll be notified by push and email.
          </Text>
        </Reveal>

        {/* Reference card */}
        <Reveal index={1} style={{ alignSelf: 'stretch' }}>
          <View style={styles.refCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.refLabel}>TICKET REFERENCE</Text>
              <Text style={styles.refValue}>{reference || 'Pending…'}</Text>
            </View>
            <Pressable style={styles.copyBtn} onPress={copyRef} hitSlop={6}>
              <Feather name="copy" size={16} color={colors.posText} />
            </Pressable>
          </View>
        </Reveal>

        {/* What happens next */}
        <Reveal index={2} style={{ alignSelf: 'stretch' }}>
          <Text style={styles.sectionLabel}>WHAT HAPPENS NEXT</Text>
          <View style={styles.stepsCard}>
            {STEPS.map((s, i) => (
              <View key={i} style={[styles.stepRow, i < STEPS.length - 1 && styles.stepRowBorder]}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
                <Text style={styles.stepText}>{s}</Text>
              </View>
            ))}
          </View>
        </Reveal>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton label="Track this ticket" onPress={trackTicket} />
        <Pressable style={styles.homeLink} onPress={backToHome} hitSlop={8}>
          <Text style={styles.homeLinkText}>Back to home</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  closeBtn: {
    width: 39, height: 39, borderRadius: 11, backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, alignItems: 'center', justifyContent: 'center',
  },

  scroll: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, alignItems: 'center' },

  heroBlock: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center', marginTop: 24, marginBottom: 18 },
  ring: { position: 'absolute', borderColor: colors.greenD, borderWidth: 1, opacity: 0.3 },
  ringOuter: { width: 156, height: 156, borderRadius: 78, opacity: 0.18 },
  ringMid: { width: 128, height: 128, borderRadius: 64, opacity: 0.3 },
  checkCircle: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },

  title: { fontFamily: fonts.heading, fontSize: 26, color: colors.ink, letterSpacing: -0.8, textAlign: 'center' },
  subtitle: {
    marginTop: 10, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3,
    textAlign: 'center', lineHeight: 20, paddingHorizontal: 8, marginBottom: 22,
  },

  refCard: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch',
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderS,
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 24,
  },
  refLabel: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink3, letterSpacing: 0.6 },
  refValue: { marginTop: 4, fontFamily: fonts.monoBold, fontSize: 18, color: colors.ink, letterSpacing: 0.5 },
  copyBtn: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: colors.greenSub,
    alignItems: 'center', justifyContent: 'center',
  },

  sectionLabel: {
    alignSelf: 'flex-start', fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3,
    letterSpacing: 0.6, marginBottom: 10,
  },
  stepsCard: {
    alignSelf: 'stretch', backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14 },
  stepRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  stepNum: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: colors.greenSub,
    alignItems: 'center', justifyContent: 'center', marginTop: 1,
  },
  stepNumText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.posText },
  stepText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink2, lineHeight: 19 },

  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  homeLink: { alignItems: 'center', paddingVertical: 14 },
  homeLinkText: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink2, letterSpacing: -0.2 },
});
