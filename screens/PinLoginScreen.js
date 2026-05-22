import { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { supabase } from '../lib/supabase';

const PIN_LENGTH = 4;

export default function PinLoginScreen({ navigation }) {
  const inputRef = useRef(null);
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Auto-submit when PIN is fully entered
  useEffect(() => {
    if (pin.length === PIN_LENGTH && !isLoading) {
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const handleChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  };

  const focusInput = () => {
    inputRef.current?.focus();
  };

  // Verify PIN against the stored hash via verify_pin RPC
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
      // PIN correct — wipe stack and land on Dashboard
      navigation.reset({
        index: 0,
        routes: [{ name: 'Dashboard' }],
      });
    } else {
      // PIN wrong
      setError('Incorrect PIN. Try again.');
      setPin('');
      // Re-focus the hidden input so they can retype immediately
      setTimeout(() => inputRef.current?.focus(), 100);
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

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Brand mark at top */}
        <View style={styles.brandMark}>
          <View style={styles.brandCircle}>
            <Text style={styles.brandEmoji}>🛡️</Text>
          </View>
        </View>

        {/* Greeting */}
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Enter your PIN to continue</Text>

        {/* PIN dots */}
        <Pressable style={styles.dotsRow} onPress={focusInput}>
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
        </Pressable>

        {/* Hidden input */}
        <TextInput
          ref={inputRef}
          value={pin}
          onChangeText={handleChange}
          keyboardType="number-pad"
          maxLength={PIN_LENGTH}
          autoFocus
          caretHidden
          contextMenuHidden
          style={styles.hiddenInput}
          editable={!isLoading}
        />

        {/* Error / loading message */}
        <View style={styles.statusRow}>
          {isLoading ? (
            <Text style={styles.loadingText}>Verifying...</Text>
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : (
            <Text style={styles.hintText}>4-digit PIN you created on signup</Text>
          )}
        </View>

        <View style={{ flex: 1 }} />

        {/* Forgot PIN link */}
        <TouchableOpacity
          onPress={handleForgotPin}
          style={styles.forgotRow}
          hitSlop={12}
        >
          <Text style={styles.forgotText}>Forgot PIN?</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },

  brandMark: {
    alignItems: 'center',
    marginBottom: 28,
  },
  brandCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.greenSub,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.greenB || colors.green,
  },
  brandEmoji: {
    fontSize: 40,
  },

  title: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    letterSpacing: -1,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
    marginBottom: 44,
  },

  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginBottom: 20,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.border,
  },
  dotFilled: {
    backgroundColor: colors.green,
  },
  dotError: {
    backgroundColor: colors.red,
  },

  hiddenInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    top: 0,
    left: 0,
  },

  statusRow: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintText: {
    fontFamily: fonts.bodyRegular,
    fontSize: 12,
    color: colors.ink3,
  },
  loadingText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink2,
  },
  errorText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.red,
  },

  forgotRow: {
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 8,
  },
  forgotText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.greenD,
  },
});