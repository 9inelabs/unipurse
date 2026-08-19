import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

export const ONBOARDING_FLAG = 'hasSeenOnboarding';

export default function TwoLayerProtection({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const handleContinue = async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_FLAG, 'true');
    } catch (e) {
      console.error('[Onboarding] could not persist flag:', e);
    }
    // Go to sign up. Change 'SignUp' if your route name differs.
    navigation.navigate('PhoneNumber');
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.content}>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Reveal index={0}>
              {/* Hero shield */}
              <View style={styles.heroIcon}>
                <Feather name="shield" size={34} color={colors.onGreen} />
              </View>

              <Text style={styles.title}>Your savings are{'\n'}double-protected</Text>
              <Text style={styles.subtitle}>
                Every UniPurse circle has two layers of cover, so a defaulted contribution never breaks your payout.
              </Text>
            </Reveal>

            <Reveal index={1}>
              {/* Layer 1 */}
              <View style={[styles.layerCard, styles.layer1Card]}>
                <View style={[styles.layerIcon, { backgroundColor: 'rgba(116,255,94,0.18)' }]}>
                  <Feather name="users" size={20} color={colors.posText} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.layerTopRow}>
                    <Text style={[styles.layerLabel, { color: colors.posText }]}>Layer 1</Text>
                    <View style={[styles.tag, { backgroundColor: 'rgba(116,255,94,0.18)' }]}>
                      <Text style={[styles.tagText, { color: colors.posText }]}>YOUR CIRCLE</Text>
                    </View>
                  </View>
                  <Text style={styles.layerTitle}>Circle insurance pool</Text>
                  <Text style={styles.layerBody}>
                    10% of every contribution is pooled to cover anyone in your circle who misses a payment.
                  </Text>
                </View>
              </View>
            </Reveal>

            <Reveal index={2}>
              {/* Layer 2 */}
              <View style={[styles.layerCard, styles.layer2Card]}>
                <View style={[styles.layerIcon, { backgroundColor: 'rgba(51,157,255,0.18)' }]}>
                  <Feather name="home" size={20} color={colors.blueD} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.layerTopRow}>
                    <Text style={[styles.layerLabel, { color: colors.blueD }]}>Layer 2</Text>
                    <View style={[styles.tag, { backgroundColor: 'rgba(51,157,255,0.16)' }]}>
                      <Text style={[styles.tagText, { color: colors.blueD }]}>UNIPURSE-FUNDED</Text>
                    </View>
                  </View>
                  <Text style={styles.layerTitle}>UniPurse Central Reserve</Text>
                  <Text style={styles.layerBody}>
                    If the pool runs short, the UCR — funded by UniPurse alone, never by members — covers the rest.
                  </Text>
                </View>
              </View>
            </Reveal>
          </View>
        </View>
      </SafeAreaView>

      <View style={[styles.ctaBar, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <Pressable
          onPress={handleContinue}
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
        >
          <Text style={styles.ctaText}>Continue</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24 },

  heroIcon: {
    alignSelf: 'center',
    width: 86, height: 86, borderRadius: 26, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center', marginBottom: 22,
  },
  title: {
    fontFamily: fonts.heading, fontSize: 27, color: colors.ink,
    textAlign: 'center', lineHeight: 34, letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 12, marginBottom: 26,
    fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink2,
    textAlign: 'center', lineHeight: 22, paddingHorizontal: 6,
  },

  layerCard: {
    flexDirection: 'row', gap: 14, padding: 16, borderRadius: 18, marginBottom: 14,
    borderWidth: colors.hairline,
  },
  layer1Card: { backgroundColor: colors.surface, borderColor: colors.borderS },
  layer2Card: { backgroundColor: 'rgba(51,157,255,0.05)', borderColor: 'rgba(51,157,255,0.22)' },
  layerIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  layerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  layerLabel: { fontFamily: fonts.bodyBold, fontSize: 12 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontFamily: fonts.bodyBold, fontSize: 9, letterSpacing: 0.4 },
  layerTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 5 },
  layerBody: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, lineHeight: 19 },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 24, paddingTop: 12,
    backgroundColor: colors.bg, borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  cta: { height: 56, borderRadius: 18, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  // Text on green CTA button — must use onGreen
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
});
