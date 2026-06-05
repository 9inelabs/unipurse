import { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';

import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useToast } from '../components/Toast';

/* ─────────────────────────── screen ─────────────────────────── */

export default function SecuritySettings({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  // Local toggle state — real persistence comes in Tier 2/3.
  const [biometricOn, setBiometricOn] = useState(false);
  const [twoStepOn, setTwoStepOn] = useState(false);

  const comingSoon = useCallback((feature) => {
    showToast({
      title: 'Coming soon',
      body: `${feature} is on the way.`,
    });
  }, [showToast]);

  // Defer-only toggles: visually toggle but show coming-soon.
  // We keep the visual swap so the screen doesn't feel dead.
  const handleBiometricToggle = (v) => {
    setBiometricOn(v);
    comingSoon('Biometric login');
  };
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

          {/* Face ID toggle */}
          <View style={[styles.row, styles.rowBorder]}>
            <View style={styles.rowIconBox}>
              <MaterialCommunityIcons name="face-recognition" size={16} color={colors.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Face ID</Text>
              <Text style={styles.rowSub}>Log in &amp; approve payments with your face</Text>
            </View>
            <Switch
              value={biometricOn}
              onValueChange={handleBiometricToggle}
              trackColor={{ true: colors.green, false: '#cfcfc9' }}
              thumbColor="#0a2a05"
            />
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

        {/* APP LOCK group */}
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
      </ScrollView>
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
});
