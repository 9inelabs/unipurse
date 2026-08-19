import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Switch,
  Modal, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';

import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useToast } from '../components/Toast';
import { supabase } from '../lib/supabase';
import {
  getBiometricCapability,
  biometricLabel,
  isBiometricLoginEnabled,
  promptBiometric,
  enableBiometricLogin,
  disableBiometricLogin,
} from '../lib/biometricAuth';
import Reveal from '../components/Reveal';

const PIN_LENGTH = 4;

/* ─────────────────────────── screen ─────────────────────────── */

export default function SecuritySettings({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [twoStepOn, setTwoStepOn] = useState(false);

  // Biometric login state.
  const [bioCap, setBioCap] = useState({ available: false, types: [] });
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  // PIN-entry modal shown after the biometric confirm during enrollment.
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [enrollPin, setEnrollPin] = useState('');
  const [enrollError, setEnrollError] = useState(null);
  const [enrolling, setEnrolling] = useState(false);

  const bioName = useMemo(() => biometricLabel(bioCap.types), [bioCap.types]);

  // Refresh capability + enabled state whenever the screen gains focus
  // (e.g. user just enrolled a fingerprint in device settings and came back).
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const [cap, enabled] = await Promise.all([
          getBiometricCapability(),
          isBiometricLoginEnabled(),
        ]);
        if (cancelled) return;
        setBioCap(cap);
        // If the OS no longer reports biometrics, force the UI off — the stored
        // key is effectively dead and PinLogin will self-heal on next unlock.
        setBioEnabled(enabled && cap.available);
      })();
      return () => { cancelled = true; };
    }, [])
  );

  const comingSoon = useCallback((feature) => {
    showToast({
      title: 'Coming soon',
      body: `${feature} is on the way.`,
    });
  }, [showToast]);

  /* ── Biometric login enroll / disable ─────────────────────────── */
  const handleBiometricToggle = async (v) => {
    if (bioBusy) return;
    if (!v) {
      // Turning OFF — delete the stored PIN.
      setBioBusy(true);
      await disableBiometricLogin();
      setBioEnabled(false);
      setBioBusy(false);
      showToast({ title: `${bioName} login off`, body: 'Your PIN still works as normal.' });
      return;
    }

    // Turning ON — confirm with a biometric prompt, then collect the PIN.
    setBioBusy(true);
    const res = await promptBiometric(`Confirm to turn on ${bioName} login`);
    setBioBusy(false);
    if (!res?.success) return; // user cancelled/failed — leave it off, no noise

    setEnrollPin('');
    setEnrollError(null);
    setPinModalVisible(true);
  };

  // Modal submit: verify the typed PIN server-side, then store it.
  const handleEnrollSubmit = useCallback(async () => {
    if (enrollPin.length !== PIN_LENGTH || enrolling) return;
    setEnrolling(true);
    setEnrollError(null);
    try {
      const { data, error } = await supabase.rpc('verify_pin', { p_pin: enrollPin });
      if (error) throw error;
      if (data !== true) {
        setEnrollError('That PIN is incorrect.');
        setEnrollPin('');
        return;
      }
      await enableBiometricLogin(enrollPin);
      setBioEnabled(true);
      setPinModalVisible(false);
      setEnrollPin('');
      showToast({ title: `${bioName} login on`, body: `Use ${bioName} next time you log in.` });
    } catch (e) {
      setEnrollError(e.message || 'Could not enable. Please try again.');
    } finally {
      setEnrolling(false);
    }
  }, [enrollPin, enrolling, bioName, showToast]);

  // Keypad input — mirrors PinLoginScreen/ConfirmPIN. No OS keyboard / hidden input.
  const handleKeyPress = (digit) => {
    if (enrolling) return;
    setEnrollPin((prev) => (prev.length >= PIN_LENGTH ? prev : prev + digit));
    if (enrollError) setEnrollError(null);
  };
  const handleKeyBackspace = () => {
    if (enrolling) return;
    setEnrollPin((prev) => prev.slice(0, -1));
    if (enrollError) setEnrollError(null);
  };

  // Auto-submit on the 4th digit, exactly like the lock screen.
  useEffect(() => {
    if (pinModalVisible && enrollPin.length === PIN_LENGTH && !enrolling) {
      handleEnrollSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollPin, pinModalVisible]);

  const handleTwoStepToggle = (v) => {
    setTwoStepOn(v);
    comingSoon('Two-step verification');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Security</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* AUTHENTICATION group */}
        <Reveal index={0}>
          <Text style={styles.sectionLabel}>AUTHENTICATION</Text>
          <View style={styles.card}>
            {/* Transaction PIN — leads to Change PIN screen */}
            <Pressable
              onPress={() => navigation.navigate('ChangePin')}
              style={({ pressed }) => [
                styles.row,
                styles.rowBorder,
                pressed && { backgroundColor: 'rgba(0,0,0,0.025)' },
              ]}
            >
              <View style={styles.rowIconBox}>
                <Feather name="key" size={16} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Transaction PIN</Text>
                <Text style={styles.rowSub}>Required for login &amp; payouts</Text>
              </View>
              <View style={styles.changePinPill}>
                <Text style={styles.changePinPillText}>CHANGE PIN</Text>
              </View>
              <Feather name="chevron-right" size={16} color={colors.ink3} />
            </Pressable>

            {/* Biometric login toggle — only interactive when the device has
                biometric hardware AND an enrolled fingerprint/face. */}
            <View style={[styles.row, styles.rowBorder]}>
              <View style={styles.rowIconBox}>
                <MaterialCommunityIcons name="face-recognition" size={16} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{bioName} login</Text>
                <Text style={styles.rowSub}>
                  {bioCap.available
                    ? `Unlock the app with ${bioName} instead of typing your PIN`
                    : `Set up ${bioName} in your device settings to use this`}
                </Text>
              </View>
              {bioBusy ? (
                <ActivityIndicator color={colors.green} style={{ marginRight: 6 }} />
              ) : (
                <Switch
                  value={bioEnabled}
                  onValueChange={handleBiometricToggle}
                  disabled={!bioCap.available}
                  trackColor={{ true: colors.green, false: '#cfcfc9' }}
                  thumbColor="#0a2a05"
                />
              )}
            </View>

            {/* Two-step verification toggle */}
            <View style={styles.row}>
              <View style={styles.rowIconBox}>
                <Feather name="shield" size={16} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Two-step verification</Text>
                <Text style={styles.rowSub}>SMS code on every new device</Text>
              </View>
              <Switch
                value={twoStepOn}
                onValueChange={handleTwoStepToggle}
                trackColor={{ true: colors.green, false: '#cfcfc9' }}
                thumbColor="#0a2a05"
              />
            </View>
          </View>
        </Reveal>

        {/* APP LOCK group */}
        <Reveal index={1}>
          <Text style={[styles.sectionLabel, { marginTop: 18 }]}>APP LOCK</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => comingSoon('Auto-lock')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: 'rgba(0,0,0,0.025)' },
              ]}
            >
              <View style={styles.rowIconBox}>
                <Feather name="lock" size={16} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Auto-lock after</Text>
                <Text style={styles.rowSub}>App locks when idle</Text>
              </View>
              <Text style={styles.rowValue}>5 min</Text>
              <Feather name="chevron-right" size={16} color={colors.ink3} />
            </Pressable>
          </View>
        </Reveal>
      </ScrollView>

      {/* Enrollment PIN entry — confirm the current PIN once, then we store it
          behind the biometric gate. */}
      <Modal
        visible={pinModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!enrolling) setPinModalVisible(false); }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconBox}>
              <Feather name="lock" size={20} color={colors.posText} />
            </View>
            <Text style={styles.modalTitle}>Enter your PIN</Text>
            <Text style={styles.modalSub}>
              Confirm your current PIN once to turn on {bioName} login.
            </Text>

            <View style={styles.modalDotsRow}>
              {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                <View
                  key={i}
                  style={[styles.modalDot, enrollPin.length > i && styles.modalDotFilled]}
                />
              ))}
            </View>

            {enrollError ? (
              <Text style={styles.modalError}>{enrollError}</Text>
            ) : null}

            {/* In-app numeric keypad — the OS keyboard won't summon reliably
                inside a Modal on Android, so we reuse the lock-screen keypad. */}
            <View style={styles.keypad}>
              {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']].map((row) => (
                <View key={row[0]} style={styles.keypadRow}>
                  {row.map((d) => (
                    <Pressable
                      key={d}
                      onPress={() => handleKeyPress(d)}
                      disabled={enrolling}
                      style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
                      android_ripple={{ color: 'rgba(116,255,94,0.22)', borderless: false }}
                    >
                      <Text style={styles.keyText}>{d}</Text>
                    </Pressable>
                  ))}
                </View>
              ))}
              <View style={styles.keypadRow}>
                <View style={styles.keySpacer} />
                <Pressable
                  onPress={() => handleKeyPress('0')}
                  disabled={enrolling}
                  style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
                  android_ripple={{ color: 'rgba(116,255,94,0.22)', borderless: false }}
                >
                  <Text style={styles.keyText}>0</Text>
                </Pressable>
                <Pressable
                  onPress={handleKeyBackspace}
                  disabled={enrolling}
                  hitSlop={6}
                  style={({ pressed }) => [styles.keyBackspace, pressed && { opacity: 0.5 }]}
                >
                  <Feather name="delete" size={22} color={colors.ink2} />
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={handleEnrollSubmit}
              disabled={enrollPin.length !== PIN_LENGTH || enrolling}
              style={({ pressed }) => [
                styles.modalPrimary,
                (enrollPin.length !== PIN_LENGTH || enrolling) && { opacity: 0.5 },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={styles.modalPrimaryText}>
                {enrolling ? 'Turning on…' : `Turn on ${bioName}`}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => { if (!enrolling) { setPinModalVisible(false); setEnrollPin(''); } }}
              style={styles.modalCancel}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* ─────────────────────────── styles ─────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },

  scroll: { paddingHorizontal: 20, paddingBottom: 28 },

  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3,
    letterSpacing: 0.6, marginBottom: 8,
  },

  card: {
    backgroundColor: colors.surface, borderRadius: 14,
    overflow: 'hidden',
  },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 14, paddingVertical: 14,
  },
  rowBorder: {
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.border,
  },
  rowIconBox: {
    width: 32, height: 32, borderRadius: 9,
    backgroundColor: colors.elev,
    alignItems: 'center', justifyContent: 'center',
  },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  rowSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3, letterSpacing: -0.1 },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink3 },

  changePinPill: {
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6,
    backgroundColor: colors.greenSub,
  },
  changePinPillText: {
    fontFamily: fonts.bodyBold, fontSize: 10, color: colors.posText, letterSpacing: 0.6,
  },

  /* Enrollment PIN modal */
  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28,
  },
  modalCard: {
    width: '100%', backgroundColor: colors.surface, borderRadius: 20,
    padding: 24, alignItems: 'center',
  },
  modalIconBox: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: colors.greenSub,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  modalTitle: {
    fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3,
  },
  modalSub: {
    marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3,
    textAlign: 'center', lineHeight: 18,
  },
  modalDotsRow: { flexDirection: 'row', gap: 16, marginTop: 22, marginBottom: 6 },
  modalDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.border },
  modalDotFilled: { backgroundColor: colors.green },
  keypad: { marginTop: 20, alignSelf: 'stretch', gap: 8 },
  keypadRow: { flexDirection: 'row', gap: 8 },
  key: {
    flex: 1, aspectRatio: 1.9, borderRadius: 12,
    backgroundColor: colors.bg,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  keyPressed: { backgroundColor: 'rgba(116,255,94,0.18)', borderColor: 'rgba(116,255,94,0.4)' },
  keyText: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, letterSpacing: -0.5 },
  keySpacer: { flex: 1, aspectRatio: 1.9 },
  keyBackspace: { flex: 1, aspectRatio: 1.9, alignItems: 'center', justifyContent: 'center' },
  modalError: {
    marginTop: 12, fontFamily: fonts.bodySemiBold, fontSize: 12.5, color: colors.red,
    textAlign: 'center',
  },
  modalPrimary: {
    marginTop: 22, alignSelf: 'stretch', backgroundColor: colors.green,
    borderRadius: 14, paddingVertical: 15, alignItems: 'center',
  },
  modalPrimaryText: {
    fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onGreen, letterSpacing: -0.2,
  },
  modalCancel: { marginTop: 4, paddingVertical: 12, alignItems: 'center' },
  modalCancelText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink3 },
});
