import { View, Text, StyleSheet, Pressable, Image } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

/* Decorative avatar bubble */
function Bubble({ label, bg, fg, style }) {
  return (
    <View style={[styles.bubble, { backgroundColor: bg }, style]}>
      <Text style={[styles.bubbleText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export default function Onboarding({ navigation }) {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.ringOuter} />
          <View style={styles.ringDashed} />

          {/* center shield tile */}
          <View style={styles.centerTile}>
            <Feather name="shield" size={30} color={colors.ink} />
          </View>

          {/* orbiting members */}
          <Bubble label="OA" bg="#74ff5e" fg="#173404" style={{ top: 8, left: 128 }} />
          <Bubble label="FK" bg="#f59e0b" fg="#fff" style={{ top: 64, right: 16 }} />
          <Bubble label="CT" bg="#3b82f6" fg="#fff" style={{ bottom: 56, right: 40 }} />
          <Bubble label="EM" bg="#fbe6c8" fg="#92400e" style={{ bottom: 18, left: 120 }} />
          <Bubble label="+8" bg="#f1f1f1" fg="#555" style={{ top: 70, left: 18 }} />
        </View>

        {/* Copy */}
        <Text style={styles.title}>Run your Ajo with{'\n'}zero drama</Text>
        <Text style={styles.subtitle}>
          Create or join a savings group. Contributions are automatic. Payouts are guaranteed.
        </Text>

        <View style={{ flex: 1 }} />

        {/* CTA */}
        <Pressable
          onPress={() => navigation.navigate('OurPromise')}
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
        >
          <Text style={styles.ctaText}>Get Started</Text>
        </Pressable>

        <Pressable onPress={() => navigation.navigate('Login')} hitSlop={8} style={styles.loginRow}>
          <Text style={styles.loginText}>
            Already have an account? <Text style={styles.loginLink}>Log in</Text>
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 28, paddingTop: 20 },

  hero: { height: 360, alignItems: 'center', justifyContent: 'center' },
  ringOuter: {
    position: 'absolute', width: 300, height: 300, borderRadius: 150,
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
  ringDashed: {
    position: 'absolute', width: 220, height: 220, borderRadius: 110,
    borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.10)', borderStyle: 'dashed',
  },
  centerTile: {
    width: 88, height: 88, borderRadius: 28, backgroundColor: '#74ff5e',
    alignItems: 'center', justifyContent: 'center',
  },
  bubble: {
    position: 'absolute', width: 52, height: 52, borderRadius: 26,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: colors.bg,
  },
  bubbleText: { fontFamily: fonts.bodyBold, fontSize: 15 },

  title: {
    marginTop: 8, fontFamily: fonts.heading, fontSize: 30, color: colors.ink,
    textAlign: 'center', lineHeight: 38, letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink2,
    textAlign: 'center', lineHeight: 23, paddingHorizontal: 6,
  },

  cta: {
    height: 56, borderRadius: 18, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  loginRow: { alignItems: 'center', paddingVertical: 16 },
  loginText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
  loginLink: { fontFamily: fonts.bodyBold, color: '#1a7a4f' },
});