import { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { supabase } from '../lib/supabase';
import { useProfile } from '../lib/useProfile';

const PIN_LENGTH = 4;

// Mask phone for display: "+2348012345678" → "+234 801 ••• 5678"
function maskPhone(phone) {
  if (!phone) return '';
  const national = phone.replace(/^\+234/, '');
  if (national.length < 10) return phone;
  return `+234 ${national.slice(0, 3)} ••• ${national.slice(6)}`;
}

export default function PinLoginScreen({ navigation }) {
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const { profile } = useProfile();

  // Auto-submit when 4 digits entered
  useEffect(() => {
    if (pin.length === PIN_LENGTH && !isLoading) {
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const handleNumberPress = (digit) => {
    if (pin.length >= PIN_LENGTH || isLoading) return;
    setPin((prev) => prev + digit);
    if (error) setError(null);
  };

  const handleBackspace = () => {
    if (isLoading) return;
    setPin((prev) => prev.slice(0, -1));
    if (error) setError(null);
  };

  const handleVerify = async () => {
    setError(null);
    setIsLoading(true);

    const { data, error: rpcError } = await supabase.rpc('verify_pin', {
      p_pin: pin,
    });

    setIsLoading(false);

    if (rpcError) {
      setError('Something went wrong. Please try again.');
      setPin('');
      return;
    }

    if (data === true) {
      navigation.reset({
        index: 0,
        routes: [{ name: 'Dashboard' }],
      });
    } else {
      setError('Incorrect PIN. Try again.');
      setPin('');
    }
  };

  const handleForgotPin = () => {
    Alert.alert(
      'Forgot your PIN?',
      'You will be signed out. To get back in, sign in again with your phone number and create a new PIN.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            await supabase.auth.signOut();
            navigation.reset({
              index: 0,
              routes: [{ name: 'Onboarding' }],
            });
          },
        },
      ]
    );
  };

  const fullName = profile
    ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
    : '';
  const phoneMasked = profile ? maskPhone(profile.phone) : '';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Logo stage — concentric rings + placeholder */}
        <View style={styles.logoStage}>
          <View style={styles.outerRing}>
            <View style={styles.middleRing} />
            <View style={styles.logoCircle}>
              <Image
  source={require('../assets/logo.png')}
  style={{ width: 56, height: 56, resizeMode: 'contain' }}
/>
            </View>
          </View>
        </View>

        {/* Welcome block */}
        <View style={styles.welcomeBlock}>
          <Text style={styles.title}>Welcome back</Text>
          {fullName ? <Text style={styles.userName}>{fullName}</Text> : null}
          {phoneMasked ? <Text style={styles.userPhone}>{phoneMasked}</Text> : null}
        </View>

        {/* PIN dots */}
        <View style={styles.dotsRow}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => {
            const filled = pin.length > i;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  filled && styles.dotFilled,
                  error && styles.dotError,
                ]}
              />
            );
          })}
        </View>

        {/* Status row */}
        <View style={styles.statusRow}>
          {isLoading ? (
            <Text style={styles.loadingText}>Verifying…</Text>
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : (
            <Text style={styles.hintText}>Enter your 4-digit PIN</Text>
          )}
        </View>

        {/* Forgot PIN */}
        <TouchableOpacity
          onPress={handleForgotPin}
          hitSlop={14}
          style={styles.forgotBtn}
        >
          <Text style={styles.forgotText}>Forgot PIN?  →</Text>
        </TouchableOpacity>

        {/* Spacer */}
        <View style={{ flex: 1 }} />

        {/* Secure keypad label */}
        <View style={styles.secureLabel}>
          <Feather name="shield" size={13} color={colors.green} />
          <Text style={styles.secureLabelText}>UniPurse Secure Keypad</Text>
        </View>

        {/* Custom keypad */}
        <View style={styles.keypadGrid}>
          <View style={styles.keypadRow}>
            <KeyButton value="1" onPress={() => handleNumberPress('1')} />
            <KeyButton value="2" onPress={() => handleNumberPress('2')} />
            <KeyButton value="3" onPress={() => handleNumberPress('3')} />
          </View>
          <View style={styles.keypadRow}>
            <KeyButton value="4" onPress={() => handleNumberPress('4')} />
            <KeyButton value="5" onPress={() => handleNumberPress('5')} />
            <KeyButton value="6" onPress={() => handleNumberPress('6')} />
          </View>
          <View style={styles.keypadRow}>
            <KeyButton value="7" onPress={() => handleNumberPress('7')} />
            <KeyButton value="8" onPress={() => handleNumberPress('8')} />
            <KeyButton value="9" onPress={() => handleNumberPress('9')} />
          </View>
          <View style={styles.keypadRow}>
            <KeyButton isEmpty />
            <KeyButton value="0" onPress={() => handleNumberPress('0')} />
            <KeyButton
              icon={<Feather name="delete" size={22} color={colors.ink2} />}
              onPress={handleBackspace}
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─── Single keypad button ───────────────────────────────────────────────────
function KeyButton({ value, onPress, icon, isEmpty }) {
  if (isEmpty) {
    return <View style={[styles.keypadButton, styles.keypadButtonEmpty]} />;
  }
  return (
    <Pressable
      style={({ pressed }) => [
        styles.keypadButton,
        pressed && styles.keypadButtonPressed,
      ]}
      onPress={onPress}
      android_ripple={{ color: '#e8e8e3', borderless: false }}
    >
      {icon ? icon : <Text style={styles.keypadNumber}>{value}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 12,
  },

  // ─── Logo stage ──────────────────────────────────────────────────────────
  logoStage: { alignItems: 'center', marginTop: 4 },
  outerRing: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 1.5,
    borderColor: '#c9e8c3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  middleRing: {
    position: 'absolute',
    width: 94,
    height: 94,
    borderRadius: 47,
    borderWidth: 1,
    borderColor: '#dceabe',
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#eaf3de',
    borderWidth: 0,
    borderColor: '#97c459',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  logoLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    color: '#3b6d11',
    letterSpacing: 1.5,
  },

  // ─── Welcome block ───────────────────────────────────────────────────────
  welcomeBlock: { alignItems: 'center', marginTop: 16, marginBottom: 16 },
  title: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    letterSpacing: -0.8,
    marginBottom: 6,
  },
  userName: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 3,
  },
  userPhone: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
    letterSpacing: 0.5,
  },

  // ─── PIN dots ────────────────────────────────────────────────────────────
  dotsRow: {
    flexDirection: 'row',
    gap: 20,
    justifyContent: 'center',
    paddingVertical: 6,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#d3d1c7',
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  dotError: {
    backgroundColor: colors.red,
    borderColor: colors.red,
  },

  // ─── Status row ──────────────────────────────────────────────────────────
  statusRow: {
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  hintText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
    letterSpacing: 0.3,
  },
  loadingText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink2,
  },
  errorText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.red,
  },

  // ─── Forgot PIN ──────────────────────────────────────────────────────────
  forgotBtn: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  forgotText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: '#3b6d11',
    textDecorationLine: 'underline',
  },

  // ─── Secure keypad label ─────────────────────────────────────────────────
  secureLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 12,
  },
  secureLabelText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: '#3b6d11',
    letterSpacing: 0.3,
  },

  // ─── Custom keypad ───────────────────────────────────────────────────────
  keypadGrid: {},
  keypadRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  keypadButton: {
    flex: 1,
    height: 58,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: '#ededed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    // iOS shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    // Android shadow
    elevation: 1,
  },
  keypadButtonPressed: {
    backgroundColor: '#f1f1ee',
  },
  keypadButtonEmpty: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    elevation: 0,
    shadowOpacity: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 0,
  },
  keypadNumber: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.5,
  },
});