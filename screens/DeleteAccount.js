import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { useToast } from '../components/Toast';
import PremiumAlert from '../components/PremiumAlert';
import Reveal from '../components/Reveal';

// A circle in one of these statuses no longer blocks account deletion.
// ⚠️ Confirm these match your circles.status enum.
const TERMINAL_STATUSES = ['completed', 'cancelled'];

export default function DeleteAccount({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const { show: showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [ongoing, setOngoing] = useState([]); // [{ id, name, status }]
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [blockedVisible, setBlockedVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  /* ── Check whether the account is eligible for deletion ─────── */
  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) { setOngoing([]); return; }

      const { data: memberships } = await supabase
        .from('circle_members')
        .select('id, circle_id, status')
        .eq('user_id', uid);

      const mine = (memberships || []).filter((m) => m.status !== 'removed');
      const circleIds = [...new Set(mine.map((m) => m.circle_id))];

      if (circleIds.length === 0) { setOngoing([]); return; }

      const { data: circles } = await supabase
        .from('circles')
        .select('id, name, status, archived_at, interval_days')
        .in('id', circleIds);

      const blocking = (circles || []).filter(
        (c) => !c.archived_at && !TERMINAL_STATUSES.includes(c.status)
      );
      setOngoing(blocking);
    } catch (e) {
      console.error('[DeleteAccount] status load failed:', e);
      // Fail safe: if we can't verify circles, treat as blocked so we never
      // let a deletion through on bad/incomplete data.
      setOngoing([{ id: 'unknown', name: 'Could not verify your circles — try again', status: 'unknown' }]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadStatus(); }, [loadStatus]));

  const hasOngoing = ongoing.length > 0;

  const onPressDelete = () => {
    if (hasOngoing) setBlockedVisible(true);
    else setConfirmVisible(true);
  };

  const onConfirmDelete = async () => {
    setConfirmVisible(false);
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;

      await supabase.auth.signOut();
      navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
    } catch (e) {
      setDeleting(false);
      const raw = e.message || '';
      if (raw.includes('ONGOING')) {
        // Server caught obligations the client missed — refresh the list.
        showToast({ title: "Can't delete yet", body: 'You still have active circles.' });
        loadStatus();
      } else {
        showToast({ title: 'Could not delete', body: raw || 'Please try again.' });
      }
    }
  };

  const blockedMessage =
    `You're still in ${ongoing.length === 1 ? 'an active circle' : `${ongoing.length} active circles`} that must be completed, or that you must leave, before your account can be deleted:\n\n` +
    ongoing.map((c) => `•  ${c.name}`).join('\n');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Delete account</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            {/* Warning hero */}
            <Reveal index={0}>
              <View style={styles.heroCard}>
                <View style={styles.heroIconWrap}>
                  <Feather name="alert-triangle" size={20} color={colors.redD} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroTitle}>Permanently delete your account</Text>
                  <Text style={styles.heroSub}>This can't be undone.</Text>
                </View>
              </View>
            </Reveal>

            {/* What gets removed */}
            <Reveal index={1}>
              <Text style={styles.sectionLabel}>WHAT GETS DELETED</Text>
              <View style={styles.listCard}>
                {[
                  'Your profile and verification details',
                  'Linked bank accounts',
                  'Transaction and contribution history',
                  'Trust score and circle history',
                ].map((item, i, arr) => (
                  <View
                    key={item}
                    style={[styles.listRow, i !== arr.length - 1 && styles.listRowBorder]}
                  >
                    <Feather name="x-circle" size={16} color={colors.ink3} />
                    <Text style={styles.listText}>{item}</Text>
                  </View>
                ))}
              </View>
            </Reveal>

            {/* Blocking circles, if any */}
            {hasOngoing && (
              <Reveal index={2}>
                <Text style={styles.sectionLabel}>BEFORE YOU CAN DELETE</Text>
                <View style={styles.blockCard}>
                  <Text style={styles.blockText}>
                    You have {ongoing.length === 1 ? 'an active circle' : `${ongoing.length} active circles`}. Finish or leave {ongoing.length === 1 ? 'it' : 'them'} first:
                  </Text>
                  <View style={styles.blockList}>
                    {ongoing.map((c) => (
                      <View key={c.id} style={styles.blockItem}>
                        <Feather name="refresh-cw" size={13} color={colors.amberD} />
                        <Text style={styles.blockItemText}>{c.name}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </Reveal>
            )}
          </ScrollView>

          {/* Bottom delete CTA */}
          <View style={styles.ctaBar}>
            <Pressable
              onPress={onPressDelete}
              disabled={deleting}
              style={({ pressed }) => [
                styles.deleteBtn,
                pressed && !deleting && { opacity: 0.9 },
              ]}
            >
              {deleting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.deleteBtnText}>Delete my account</Text>
              )}
            </Pressable>
          </View>
        </>
      )}

      {/* Blocked — has ongoing circles */}
      <PremiumAlert
        visible={blockedVisible}
        onRequestClose={() => setBlockedVisible(false)}
        icon="refresh-cw"
        iconTint="amber"
        title="You have ongoing circles"
        message={blockedMessage}
        buttons={[
          { label: 'Got it', variant: 'primary', onPress: () => setBlockedVisible(false) },
        ]}
      />

      {/* Confirm — permanent deletion */}
      <PremiumAlert
        visible={confirmVisible}
        onRequestClose={() => setConfirmVisible(false)}
        icon="trash-2"
        iconTint="red"
        title="Delete your account?"
        message="This permanently erases your UniPurse account — your profile, verification, linked bank accounts, and transaction history. It cannot be undone, and you'll need to sign up again to use UniPurse."
        buttons={[
          { label: 'Delete forever', variant: 'destructive', onPress: onConfirmDelete },
          { label: 'Cancel', variant: 'secondary', onPress: () => setConfirmVisible(false) },
        ]}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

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

  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    borderRadius: 16, padding: 14,
  },
  heroIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: 'rgba(200,40,40,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { fontFamily: fonts.bodyBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.3 },
  heroSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.redD },

  sectionLabel: {
    marginTop: 20, marginBottom: 8,
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3, letterSpacing: 0.6,
  },

  listCard: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 14,
  },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  listRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  listText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink2, letterSpacing: -0.1 },

  blockCard: {
    backgroundColor: colors.amberSub, borderRadius: 14,
    borderWidth: colors.hairline, borderColor: colors.amberB,
    padding: 14,
  },
  blockText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, lineHeight: 18, letterSpacing: -0.1 },
  blockList: { marginTop: 10, gap: 8 },
  blockItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blockItemText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, letterSpacing: -0.2 },

  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.border,
  },
  deleteBtn: {
    height: 56, borderRadius: 16,
    backgroundColor: colors.red,
    alignItems: 'center', justifyContent: 'center',
  },
  deleteBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: '#fff', letterSpacing: -0.3 },
});
