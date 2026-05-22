import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';

export default function AccountCreatedScreen({ navigation }) {
  // The check circle starts small and springs into view
  const scale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, []);

  const handleGoToDashboard = () => {
    // Wipe the navigation stack so back-button can't return to signup screens
    navigation.reset({
      index: 0,
      routes: [{ name: 'Dashboard' }],
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.heroBlock}>
          {/* Decorative outer rings */}
          <View style={styles.ringOuter}>
            <View style={styles.ringInner}>
              {/* Animated check circle */}
              <Animated.View
                style={[styles.checkCircle, { transform: [{ scale }] }]}
              >
                <Feather name="check" size={56} color={colors.ink} />
              </Animated.View>
            </View>
          </View>

          <Text style={styles.title}>Account created{'\n'}Successfully</Text>
          <Text style={styles.subtitle}>Start Saving Now.</Text>
        </View>

        <PrimaryButton label="Go to Dashboard" onPress={handleGoToDashboard} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  heroBlock: {
    alignItems: 'center',
    marginBottom: 60,
  },
  // Decorative concentric rings around the green check
  ringOuter: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1,
    borderColor: colors.greenD,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    opacity: 0.3,
  },
  ringInner: {
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1,
    borderColor: colors.greenD,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.7,
  },
  checkCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    letterSpacing: -1,
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
  },
});