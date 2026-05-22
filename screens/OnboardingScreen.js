import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';

// The first screen new users see when they open UniPurse.
// Shows the value proposition and offers Get Started or Log in.
export default function OnboardingScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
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
        <PrimaryButton
          label="Get Started"
          onPress={() => navigation.navigate('PhoneNumber')}
        />

        <TouchableOpacity
          onPress={() => navigation.navigate('Login')}
          style={styles.loginRow}
          hitSlop={12}
        >
          <Text style={styles.loginText}>Already have an account?</Text>
          <Text style={styles.loginLink}>Log in</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 24,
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
    fontSize: 30,
    fontFamily: fonts.heading,
    color: colors.ink,
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 38,
    letterSpacing: -1,
  },
  subtext: {
    fontSize: 15,
    fontFamily: fonts.bodyRegular,
    color: colors.ink2,
    textAlign: 'center',
    lineHeight: 22,
  },
  footer: {
    alignItems: 'center',
  },
  loginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    paddingVertical: 8,
    gap: 6,
  },
  loginText: {
    fontSize: 14,
    fontFamily: fonts.bodyMedium,
    color: colors.ink2,
  },
  loginLink: {
    fontSize: 14,
    fontFamily: fonts.bodySemiBold,
    color: colors.greenD,
  },
});