import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme/colors';
import PrimaryButton from '../components/PrimaryButton';

// The first screen new users see when they open UniPurse.
// Shows the value proposition and offers Get Started or Log in.
export default function OnboardingScreen() {
  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* TOP: Illustration placeholder (we'll replace later) */}
      <View style={styles.illustrationWrap}>
        <View style={styles.shieldCircle}>
          <Text style={styles.shieldEmoji}>🛡️</Text>
        </View>
      </View>

      {/* MIDDLE: Headline + subtext */}
      <View style={styles.copyBlock}>
        <Text style={styles.headline}>
          Run your Ajo with{'\n'}zero drama
        </Text>
        <Text style={styles.subtext}>
          Create or join a savings group. Contributions are automatic. Payouts are guaranteed.
        </Text>
      </View>

      {/* BOTTOM: CTA + login link */}
      <View style={styles.footer}>
        <PrimaryButton label="Get Started" onPress={() => console.log('Get Started tapped')} />

        <TouchableOpacity onPress={() => console.log('Log in tapped')} style={styles.loginLinkWrap}>
          <Text style={styles.loginText}>
            Already have an account?{' '}
            {/* TODO. Remove trailing "a" after custom fonts are installed */}
            <Text style={styles.loginLink}>Log in a</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 32,
    justifyContent: 'space-between',
  },
  illustrationWrap: {
    alignItems: 'center',
    marginTop: 40,
  },
  shieldCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.greenSub,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.greenB,
  },
  shieldEmoji: {
    fontSize: 72,
  },
  copyBlock: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headline: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 36,
  },
  subtext: {
    fontSize: 15,
    color: colors.ink2,
    textAlign: 'center',
    lineHeight: 22,
  },
  footer: {
    alignItems: 'center',
  },
  loginLinkWrap: {
    marginTop: 14,
  },
  loginText: {
    fontSize: 13,
    color: colors.ink2,
  },
  loginLink: {
    color: colors.greenD,
    fontWeight: '600',
  },
});