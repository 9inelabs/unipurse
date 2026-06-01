import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { supabase } from '../lib/supabase';
import { useProfile } from '../lib/useProfile';
import PremiumAlert from '../components/PremiumAlert';

const PIN_LENGTH = 4;

// Short phone format: "+234 801 234 3346" → "234 ••• 3346"
function shortMaskPhone(phone) {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, ''); // all numeric
  if (digits.length < 7) return phone;
  const last4 = digits.slice(-4);
  const first3 = digits.startsWith('234') ? '234' : digits.slice(0, 3);
  return `${first3} ••• ${last4}`;
}

function relativeLastSignIn(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today - that) / 86400000);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return `Last Sign-In · TODAY, ${time}`;
  if (diffDays === 1) return `Last Sign-In · YESTERDAY, ${time}`;
  return `Last Sign-In · ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase()}, ${time}`;
}

export default function PinLoginScreen({ navigation }) {
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [forgotPinVisible, setForgotPinVisible] = useState(false);
  const [signUpVisible, setSignUpVisible] = useState(false);
  const { profile } = useProfile();

  // Animation driver: 0 = resting (CTA visible), 1 = active (keypad visible)
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: keypadOpen ? 1 : 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [keypadOpen, reveal]);

  // Auto-submit when 4 digits entered
  useEffect(() => {
    if (pin.length === PIN_LENGTH && !isLoading) {
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const handleOpenKeypad = () => {
    if (!keypadOpen) setKeypadOpen(true);
  };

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

  const handleLongPressDot = () => {
    // Long-press the orange "session active" dot to access Forgot PIN —
    // a quiet escape hatch since the Forgot link isn't in the visible design.
    setForgotPinVisible(true);
  };

  const handleSignUp = () => {
    setSignUpVisible(true);
  };

  const firstName = profile?.first_name || '';
  const lastName = profile?.last_name || '';
  const fullName = `${firstName} ${lastName}`.trim();
  const phoneShort = profile ? shortMaskPhone(profile.phone) : '';
  const photoUrl = profile?.profile_photo_url;
  const lastSignIn = relativeLastSignIn(profile?.last_sign_in_at);

  // CTA fades out + slides slightly down as keypad fades in + slides up.
  const ctaOpacity = reveal.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' });
  const ctaTranslate = reveal.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  const keypadOpacity = reveal.interpolate({ inputRange: [0.3, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const keypadTranslate = reveal.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>

        {/* Top spacer — flex when resting (centers content), fixed small gap when active
            (so top block isn't glued to the safe area, but sits comfortably below it) */}
        <View style={keypadOpen ? styles.spacerActiveTop : styles.spacerFlex} />

        {/* TOP BLOCK — logo, headline, subtext, identity card, CTA */}
        <View style={styles.topBlock}>

          {/* Logo — no circle, image renders directly */}
          <View style={styles.logoWrap}>
            <Image
              source={require('../assets/logo.png')}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>

          {/* Headline + subtext */}
          <Text style={styles.headline}>Log in to UniPurse</Text>
          <Text style={styles.subtext}>
            Welcome back, input your PIN to continue
          </Text>

          {/* Identity card */}
          <View style={styles.identityCard}>
            {/* Session-active dot — top-right; long-press is the hidden forgot-PIN entry */}
            <Pressable
              onLongPress={handleLongPressDot}
              hitSlop={12}
              style={styles.statusDotWrap}
            >
              <View style={styles.statusDot} />
            </Pressable>

            <View style={styles.identityRow}>
              {photoUrl ? (
                <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatarPlaceholder} />
              )}
              <View style={styles.identityText}>
                <Text style={styles.identityName} numberOfLines={1}>
                  {fullName || 'Account'}
                </Text>
                {phoneShort ? (
                  <Text style={styles.identityPhone}>{phoneShort}</Text>
                ) : null}
              </View>
            </View>

            {/* Amber pill — bottom-right of card */}
            {lastSignIn ? (
              <View style={styles.lastSignInRow}>
                <View style={styles.amberPill}>
                  <Text style={styles.amberPillText}>{lastSignIn}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Hint — surfaces the otherwise-hidden forgot-PIN gesture on the dot */}
          <Text style={styles.dotHint}>
            Forgot your PIN? Press and hold the orange dot to reset it.
          </Text>

          {/* CTA only appears in resting state, sits right below the card */}
          {!keypadOpen && (
            <Animated.View
              style={{
                opacity: ctaOpacity,
                transform: [{ translateY: ctaTranslate }],
                marginTop: 8,
              }}
            >
              <Pressable
                onPress={handleOpenKeypad}
                style={({ pressed }) => [styles.ctaPill, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.ctaText}>Enter Your Pin</Text>
              </Pressable>
            </Animated.View>
          )}

          {/* Sign Up — start a new/different account; clears the current session */}
          {!keypadOpen && (
            <Animated.View style={{ opacity: ctaOpacity, marginTop: 16 }}>
              <Pressable onPress={handleSignUp} hitSlop={8} style={styles.signUpRow}>
                <Text style={styles.signUpText}>
                  New to UniPurse? <Text style={styles.signUpLink}>Sign Up</Text>
                </Text>
              </Pressable>
            </Animated.View>
          )}
        </View>

        {/* Flexible spacer below — pushes keypad to bottom in active state,
            balances the centering in resting state */}
        <View style={styles.spacerFlex} />

        {/* BOTTOM BLOCK — keypad, only when active, pinned to bottom */}
        {keypadOpen && (
          <Animated.View
            style={{
              opacity: keypadOpacity,
              transform: [{ translateY: keypadTranslate }],
            }}
          >
            {/* Green slot pill */}
            <Pressable
              onPress={handleOpenKeypad}
              style={[styles.slotPill, error && styles.slotPillError]}
            >
              <View style={styles.slotsRow}>
                {Array.from({ length: PIN_LENGTH }).map((_, i) => {
                  const filled = pin.length > i;
                  return (
                    <View key={i} style={styles.slot}>
                      <Text style={styles.slotText}>{filled ? '•' : ' '}</Text>
                      <View style={[
                        styles.slotUnderline,
                        error && styles.slotUnderlineError,
                      ]} />
                    </View>
                  );
                })}
              </View>
            </Pressable>

            {/* Status / hint row */}
            <View style={styles.statusRow}>
              {isLoading ? (
                <Text style={styles.statusLoading}>Verifying…</Text>
              ) : error ? (
                <Text style={styles.statusError}>{error}</Text>
              ) : (
                <Text style={styles.statusKeypadLabel}>UniPurse Secure Keypad</Text>
              )}
            </View>

            {/* Keypad — 3 columns × 4 rows */}
            <View style={styles.keypadGrid}>
              <View style={styles.keypadRow}>
                <KeyTile value="1" onPress={() => handleNumberPress('1')} />
                <KeyTile value="2" onPress={() => handleNumberPress('2')} />
                <KeyTile value="3" onPress={() => handleNumberPress('3')} />
              </View>
              <View style={styles.keypadRow}>
                <KeyTile value="4" onPress={() => handleNumberPress('4')} />
                <KeyTile value="5" onPress={() => handleNumberPress('5')} />
                <KeyTile value="6" onPress={() => handleNumberPress('6')} />
              </View>
              <View style={styles.keypadRow}>
                <KeyTile value="7" onPress={() => handleNumberPress('7')} />
                <KeyTile value="8" onPress={() => handleNumberPress('8')} />
                <KeyTile value="9" onPress={() => handleNumberPress('9')} />
              </View>
              <View style={styles.keypadRow}>
                <View style={styles.keyEmpty} />
                <KeyTile value="0" onPress={() => handleNumberPress('0')} />
                <KeyBackspace onPress={handleBackspace} />
              </View>
            </View>
          </Animated.View>
        )}

      </View>

      {/* Forgot PIN — premium confirm overlay */}
      <PremiumAlert
        visible={forgotPinVisible}
        onRequestClose={() => setForgotPinVisible(false)}
        icon="key"
        iconTint="amber"
        title="Forgot your PIN?"
        message="You'll be signed out. To get back in, sign in again with your phone number and create a new PIN."
        buttons={[
          {
            label: 'Sign out',
            variant: 'destructive',
            onPress: async () => {
              setForgotPinVisible(false);
              await supabase.auth.signOut();
              navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
            },
          },
          {
            label: 'Cancel',
            variant: 'secondary',
            onPress: () => setForgotPinVisible(false),
          },
        ]}
      />

      {/* Sign Up — premium confirm overlay */}
      <PremiumAlert
        visible={signUpVisible}
        onRequestClose={() => setSignUpVisible(false)}
        icon="user-plus"
        iconTint="green"
        title="Create a new account?"
        message="You'll be signed out of this account and taken to sign-up."
        buttons={[
          {
            label: 'Continue',
            variant: 'primary',
            onPress: async () => {
              setSignUpVisible(false);
              await supabase.auth.signOut();
              navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
            },
          },
          {
            label: 'Cancel',
            variant: 'secondary',
            onPress: () => setSignUpVisible(false),
          },
        ]}
      />
    </SafeAreaView>
  );
}

function KeyTile({ value, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.keyTile, pressed && styles.keyTilePressed]}
      android_ripple={{ color: 'rgba(116,255,94,0.22)', borderless: false }}
    >
      <Text style={styles.keyNumber}>{value}</Text>
    </Pressable>
  );
}

function KeyBackspace({ onPress }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.keyBackspace, pressed && { opacity: 0.5 }]}
    >
      <Feather name="delete" size={22} color={colors.ink2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 12 },

  /* Spacers that drive the resting-vs-active layout */
  spacerFlex: { flex: 1 },
  spacerActiveTop: { height: 150 },

  /* Top block — everything above the keypad area */
  topBlock: {},

  /* Logo — no green circle, image is the brand mark itself */
  logoWrap: { alignItems: 'center', marginBottom: 16 },
  logoImg: { width: 88, height: 88 },

  /* Headline + subtext */
  headline: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -1.2,
    marginBottom: 6,
  },
  subtext: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: '#a8a8a3',
    textAlign: 'center',
    lineHeight: 19,
    letterSpacing: -0.4,
    paddingHorizontal: 14,
    marginBottom: 28,
  },

  /* Identity card */
  identityCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 22,
    position: 'relative',
  },
  statusDotWrap: {
    position: 'absolute',
    top: 12,
    right: 12,
    padding: 4, // larger touch target for the long-press
    zIndex: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#f59e0b',
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarPlaceholder: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#d3d1c7',
  },
  avatarImg: { width: 42, height: 42, borderRadius: 21 },
  identityText: { flex: 1, minWidth: 0 },
  identityName: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  identityPhone: {
    marginTop: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: '#a8a8a3',
    letterSpacing: -0.3,
  },
  lastSignInRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 6,
  },
  amberPill: {
    backgroundColor: '#FAEEDA',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  amberPillText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: '#854F0B',
    letterSpacing: -0.2,
  },

  /* Forgot-PIN hint beneath the identity card */
  dotHint: {
    marginTop: -14,
    marginBottom: 18,
    paddingHorizontal: 20,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: '#a8a8a3',
    textAlign: 'center',
    letterSpacing: -0.2,
    lineHeight: 16,
  },

  /* Resting CTA */
  ctaPill: {
    backgroundColor: '#74ff5e',
    borderRadius: 50,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
    letterSpacing: -0.4,
  },
  signUpRow: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  signUpText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: '#a8a8a3',
    letterSpacing: -0.3,
  },
  signUpLink: {
    fontFamily: fonts.bodyBold,
    color: colors.ink,
  },

  /* Active slot pill */
  slotPill: {
    backgroundColor: 'rgba(116,255,94,0.45)',
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 16,
    marginBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPillError: { backgroundColor: 'rgba(244,113,113,0.30)' },
  slotsRow: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-end',
  },
  slot: {
    width: 32,
    alignItems: 'center',
  },
  slotText: {
    fontFamily: fonts.bodyBold,
    fontSize: 20,
    color: colors.ink,
    lineHeight: 22,
    minHeight: 22,
  },
  slotUnderline: {
    width: 24,
    height: 2,
    backgroundColor: colors.ink,
    marginTop: 4,
    borderRadius: 1,
  },
  slotUnderlineError: { backgroundColor: colors.red },

  /* Status row beneath slot pill */
  statusRow: {
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 14,
  },
  statusKeypadLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: 'rgba(59,109,17,0.65)',
    letterSpacing: -0.2,
  },
  statusLoading: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  statusError: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.red,
  },

  /* Keypad grid */
  keypadGrid: {},
  keypadRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 9,
  },
  keyTile: {
    flex: 1,
    aspectRatio: 2,
    backgroundColor: '#fff',
    borderRadius: 13,
    borderWidth: 0.5,
    borderColor: '#ededed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  keyTilePressed: {
    backgroundColor: 'rgba(116,255,94,0.22)',
    borderColor: 'rgba(116,255,94,0.45)',
  },
  keyNumber: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  keyEmpty: { flex: 1 },
  keyBackspace: {
    flex: 1,
    aspectRatio: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});