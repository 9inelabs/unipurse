import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator,
  Modal, Animated, Easing, Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { useToast } from '../components/Toast';
import PremiumConfirmModal from '../components/PremiumConfirmModal';
import Reveal from '../components/Reveal';

/* ─────────────────────────── helpers ─────────────────────────── */

// Two-letter brand initials for the colored avatar tile.
function bankInitials(name) {
  if (!name) return '??';
  const cleaned = name.replace(/\bbank\b|\bof\b|\bnigeria\b/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || name).slice(0, 2).toUpperCase();
}

// Stable color per bank, from a tiny palette.
const BANK_COLORS = ['#D2691E', '#5B2A8C', '#1A7A4F', '#0B61B0', '#9C3553', '#C2410C', '#0E7490', '#5B5BD6'];
function bankColor(name) {
  if (!name) return BANK_COLORS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xffffffff;
  return BANK_COLORS[Math.abs(hash) % BANK_COLORS.length];
}

function maskAccount(num) {
  if (!num) return '';
  const s = String(num);
  return s.length >= 4 ? s.slice(-4) : s;
}

const MAX_ACCOUNTS = 5;

/* ─────────────────────────── screen ─────────────────────────── */

export default function BankAccountsList({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const { show: showToast } = useToast();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [menuFor, setMenuFor] = useState(null);     // account row whose menu is open
  const [confirmRemove, setConfirmRemove] = useState(null); // account row pending confirm
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) return;

      const { data, error } = await supabase
        .from('linked_bank_accounts')
        .select('id, bank_name, bank_code, account_number, account_name, is_primary, created_at')
        .eq('user_id', uid)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAccounts(data || []);
    } catch (e) {
      console.error('[BankAccountsList] load failed:', e);
      showToast({ title: 'Could not load', body: e.message || 'Please try again.' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  /* ── Actions ──────────────────────────────────────────────── */
  const handleSetPrimary = useCallback(async (account) => {
    if (account.is_primary) return;
    setMenuFor(null);
    setBusy(true);
    try {
      const { error } = await supabase
        .from('linked_bank_accounts')
        .update({ is_primary: true })
        .eq('id', account.id);
      if (error) throw error;
      showToast({ title: 'Primary account updated' });
      await load();
    } catch (e) {
      showToast({ title: 'Could not update', body: e.message || 'Please try again.' });
    } finally {
      setBusy(false);
    }
  }, [load, showToast]);

  const handleRemove = useCallback(async () => {
    if (!confirmRemove) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from('linked_bank_accounts')
        .delete()
        .eq('id', confirmRemove.id);
      if (error) throw error;
      setConfirmRemove(null);
      showToast({ title: 'Account removed' });
      await load();
    } catch (e) {
      const raw = e.message || '';
      setConfirmRemove(null);
      if (raw.startsWith('CANNOT_REMOVE_ONLY_ACCOUNT:')) {
        showToast({
          title: 'Cannot remove',
          body: 'This is your only linked account. Add another first.',
        });
      } else {
        showToast({ title: 'Could not remove', body: raw || 'Please try again.' });
      }
    } finally {
      setBusy(false);
    }
  }, [confirmRemove, load, showToast]);

  const handleAddAccount = useCallback(() => {
    if (accounts.length >= MAX_ACCOUNTS) {
      showToast({
        title: 'Limit reached',
        body: `You can link up to ${MAX_ACCOUNTS} bank accounts.`,
      });
      return;
    }
    navigation.navigate('AddBankAccount');
  }, [accounts.length, navigation, showToast]);

  /* ── Loading guard ────────────────────────────────────────── */
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Bank accounts</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  const primary = accounts.find((a) => a.is_primary);
  const others = accounts.filter((a) => !a.is_primary);
  const atLimit = accounts.length >= MAX_ACCOUNTS;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Bank accounts</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Empty state */}
        {accounts.length === 0 && (
          <Reveal index={0}>
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <MaterialCommunityIcons name="bank-outline" size={28} color={colors.ink2} />
              </View>
              <Text style={styles.emptyTitle}>No bank account yet</Text>
              <Text style={styles.emptyBody}>
                Add a bank account to receive your circle payouts.
              </Text>
            </View>
          </Reveal>
        )}

        {/* Primary */}
        {primary && (
          <Reveal index={1}>
            <Text style={styles.sectionLabel}>PRIMARY ACCOUNT</Text>
            <AccountCard
              account={primary}
              primary
              onMenuPress={() => setMenuFor(primary)}
            />
          </Reveal>
        )}

        {/* Others */}
        {others.length > 0 && (
          <Reveal index={2}>
            <Text style={[styles.sectionLabel, { marginTop: 16 }]}>OTHER ACCOUNTS</Text>
            {others.map((a) => (
              <AccountCard
                key={a.id}
                account={a}
                onMenuPress={() => setMenuFor(a)}
              />
            ))}
          </Reveal>
        )}

        {/* Inline add row — visible when not at limit */}
        {!atLimit && (
          <Reveal index={3}>
            <Pressable
              onPress={handleAddAccount}
              style={({ pressed }) => [
                styles.addInline,
                pressed && { opacity: 0.85 },
              ]}
            >
              <View style={styles.addInlinePlus}>
                <Feather name="plus" size={16} color={colors.posText} />
              </View>
              <Text style={styles.addInlineText}>Add new bank account</Text>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>
          </Reveal>
        )}

        {/* Info card */}
        <Reveal index={4}>
          <View style={styles.infoCard}>
            <MaterialCommunityIcons name="bank-outline" size={14} color={colors.blueD} style={{ marginTop: 1 }} />
            <Text style={styles.infoText}>
              You can link up to <Text style={{ fontFamily: fonts.bodyBold }}>{MAX_ACCOUNTS} accounts</Text>.
              Only the primary is used for automatic transactions.
            </Text>
          </View>
        </Reveal>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={styles.ctaBar}>
        <Pressable
          onPress={handleAddAccount}
          disabled={atLimit}
          style={({ pressed }) => [
            styles.ctaBtn,
            atLimit && styles.ctaBtnDisabled,
            pressed && !atLimit && { opacity: 0.85 },
          ]}
        >
          <Text style={[styles.ctaText, atLimit && { color: colors.ink3 }]}>
            {atLimit ? `Limit reached (${MAX_ACCOUNTS}/${MAX_ACCOUNTS})` : 'Add Bank Account'}
          </Text>
        </Pressable>
      </View>

      {/* 3-dot action sheet */}
      <AccountMenuSheet
        account={menuFor}
        onDismiss={() => setMenuFor(null)}
        onSetPrimary={() => menuFor && handleSetPrimary(menuFor)}
        onRemove={() => {
          const acct = menuFor;
          setMenuFor(null);
          setConfirmRemove(acct);
        }}
      />

      {/* Remove-confirmation modal */}
      <PremiumConfirmModal
        visible={!!confirmRemove}
        onDismiss={() => setConfirmRemove(null)}
        iconName="trash-2"
        iconBg="rgba(244,113,113,0.18)"
        iconColor={colors.red}
        title="Remove this account?"
        subtitle={
          confirmRemove
            ? `${confirmRemove.bank_name} account ending ${maskAccount(confirmRemove.account_number)} will be unlinked.`
            : ''
        }
        rows={[]}
        confirmLabel="Remove"
        confirmTone="danger"
        loading={busy}
        onConfirm={handleRemove}
      />
    </SafeAreaView>
  );
}

/* ─────────────────────────── card ─────────────────────────── */
function AccountCard({ account, primary, onMenuPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const color = bankColor(account.bank_name);
  return (
    <View style={[styles.card, primary && styles.cardPrimary]}>
      <View style={styles.cardTopRow}>
        <View style={[styles.bankTile, { backgroundColor: color }]}>
          <Text style={styles.bankTileText}>{bankInitials(account.bank_name)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.bankName} numberOfLines={1}>{account.bank_name}</Text>
          <Text style={styles.bankSub}>Account ending {maskAccount(account.account_number)}</Text>
        </View>
        <Pressable onPress={onMenuPress} hitSlop={10} style={styles.menuBtn}>
          <Feather name="more-vertical" size={18} color={colors.ink2} />
        </Pressable>
      </View>

      <Text style={styles.holderName} numberOfLines={1}>{account.account_name}</Text>

      {primary && (
        <View style={styles.primaryPill}>
          <Feather name="check" size={10} color={colors.onGreen} />
          <Text style={styles.primaryPillText}>PRIMARY · auto-debit & payouts</Text>
        </View>
      )}
    </View>
  );
}

/* ─────────────────────────── menu sheet ─────────────────────────── */
function AccountMenuSheet({ account, onDismiss, onSetPrimary, onRemove }) {
  const { colors } = useTheme();
  const menuStyles = useMemo(() => makeMenuStyles(colors), [colors]);

  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(60)).current;
  const visible = !!account;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(slide, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    } else {
      opacity.setValue(0);
      slide.setValue(60);
    }
  }, [visible, opacity, slide]);

  if (!account) return null;
  const close = (after) => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 60, duration: 180, useNativeDriver: true }),
    ]).start(() => {
      onDismiss();
      if (after) after();
    });
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => close()}>
      <Animated.View style={[menuStyles.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} />
      </Animated.View>
      <Animated.View
        style={[
          menuStyles.sheet,
          { paddingBottom: Math.max(insets.bottom, 12) + 12, transform: [{ translateY: slide }] },
        ]}
      >
        <View style={menuStyles.handle} />
        <Text style={menuStyles.title} numberOfLines={1}>
          {account.bank_name} · {maskAccount(account.account_number)}
        </Text>
        {!account.is_primary && (
          <Pressable
            style={({ pressed }) => [menuStyles.row, pressed && { backgroundColor: 'rgba(0,0,0,0.04)' }]}
            onPress={() => close(onSetPrimary)}
          >
            <View style={menuStyles.icon}>
              <Feather name="star" size={17} color={colors.ink} />
            </View>
            <Text style={menuStyles.label}>Set as primary</Text>
          </Pressable>
        )}
        <Pressable
          style={({ pressed }) => [menuStyles.row, pressed && { backgroundColor: 'rgba(0,0,0,0.04)' }]}
          onPress={() => close(onRemove)}
        >
          <View style={menuStyles.icon}>
            <Feather name="trash-2" size={17} color={colors.red} />
          </View>
          <Text style={[menuStyles.label, { color: colors.red }]}>Remove account</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [menuStyles.cancelBtn, pressed && { opacity: 0.85 }]}
          onPress={() => close()}
        >
          <Text style={menuStyles.cancelText}>Cancel</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

/* ─────────────────────────── styles ─────────────────────────── */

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

  /* Empty */
  emptyCard: {
    alignItems: 'center',
    paddingHorizontal: 24, paddingVertical: 28,
    backgroundColor: colors.surface, borderRadius: 14, marginBottom: 18,
  },
  emptyIcon: {
    width: 56, height: 56, borderRadius: 14,
    backgroundColor: colors.elev,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
  emptyBody: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink3, textAlign: 'center' },

  /* Section labels */
  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3,
    letterSpacing: 0.6, marginBottom: 8,
  },

  /* Account card */
  card: {
    backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12,
    marginBottom: 8,
  },
  cardPrimary: {
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bankTile: {
    width: 38, height: 38, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  bankTileText: { fontFamily: fonts.bodyBold, fontSize: 12, color: '#fff', letterSpacing: 0.4 },
  bankName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  bankSub: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3 },
  menuBtn: {
    width: 30, height: 30, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  holderName: {
    marginTop: 8, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, letterSpacing: -0.1,
  },
  primaryPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8,
    backgroundColor: colors.green,
    marginTop: 8,
  },
  primaryPillText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.onGreen, letterSpacing: 0.3 },

  /* Add inline */
  addInline: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 14, paddingVertical: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderS,
    marginTop: 4, marginBottom: 14,
  },
  addInlinePlus: {
    width: 30, height: 30, borderRadius: 9,
    backgroundColor: 'rgba(26,122,79,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  addInlineText: {
    flex: 1, fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink, letterSpacing: -0.2,
  },

  /* Info card */
  infoCard: {
    marginTop: 0,
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.blueSub,
    borderRadius: 12, padding: 12,
    borderWidth: colors.hairline, borderColor: colors.border,
  },
  infoText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    lineHeight: 17, letterSpacing: -0.1,
  },

  /* CTA bar */
  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.border,
  },
  ctaBtn: {
    height: 56, borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaBtnDisabled: { backgroundColor: colors.elev },
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen, letterSpacing: -0.3 },
});

const makeMenuStyles = (colors) => StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 22, borderTopRightRadius: 22,
    paddingTop: 8, paddingHorizontal: 14,
  },
  handle: {
    alignSelf: 'center', width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.borderS, marginBottom: 12,
  },
  title: {
    fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink3,
    letterSpacing: 0.4, textTransform: 'uppercase',
    marginLeft: 8, marginBottom: 8,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 8, paddingVertical: 14,
    borderRadius: 12,
  },
  icon: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
  cancelBtn: {
    marginTop: 6, height: 52, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
});
