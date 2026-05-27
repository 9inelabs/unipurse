import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import PrimaryButton from '../components/PrimaryButton';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

export default function OnboardingScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.heroSection}>
        <View style={styles.shieldHalo}>
          <View style={styles.shield}>
            <Feather name="shield" size={48} color={colors.ink} />
          </View>
        </View>
      </View>

      <View style={styles.textBlock}>
        <Text style={styles.title}>Run your Ajo with{'\n'}zero drama</Text>
        <Text style={styles.subtitle}>
          Create or join a savings group. Contributions are automatic. Payouts
          are guaranteed.
        </Text>
      </View>

      <View style={styles.bottomBlock}>
        <PrimaryButton
          label="Get Started"
          onPress={() => navigation.navigate('PhoneNumber')}
        />
        <TouchableOpacity
          style={styles.loginLink}
          onPress={() => navigation.navigate('Login')}
          activeOpacity={0.7}
        >
          <Text style={styles.loginText}>
            Already have an account?{' '}
            <Text style={styles.loginAccent}>Log in</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  heroSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
  },
  shieldHalo: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.greenSub || '#e8ffe1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shield: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.green || '#74ff5e',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.green || '#74ff5e',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 10,
  },
  textBlock: {
    paddingHorizontal: 24,
    paddingBottom: 28,
    alignItems: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 32,
    color: colors.ink,
    letterSpacing: -1,
    textAlign: 'center',
    lineHeight: 38,
    marginBottom: 12,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  bottomBlock: {
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  loginLink: {
    marginTop: 16,
    alignSelf: 'center',
  },
  loginText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
  },
  loginAccent: {
    fontFamily: fonts.bodySemiBold,
    color: colors.green || '#74ff5e',
  },
});