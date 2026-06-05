import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, ScrollView,
  ActivityIndicator, Modal, FlatList, Keyboard, TouchableOpacity, Switch, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { fetchPaystackBanks } from '../lib/paystack';
import { useToast } from '../components/Toast';

/* ─────────────────────────── screen ─────────────────────────── */

export default function AddBankAccount({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const { show: showToast } = useToast();

  const [bank, setBank] = useState(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState(null);
  const [isResolving, setIsResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [setPrimary, setSetPrimary] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isLinking, setIsLinking] = useState(false);

  // Bank list
  const [banks, setBanks] = useState([]);
  const [banksLoading, setBanksLoading] = useState(true);

  // Existing accounts (so we know whether to default the "primary" toggle).
  const [hasExistingAccounts, setHasExistingAccounts] = useState(false);

  /* ── Load banks + check existing accounts on mount ──────────── */
  useEffect(() => {
    let cancelled = false;

    fetchPaystackBanks()
      .then((list) => { if (!cancelled) setBanks(list); })
      .finally(() => { if (!cancelled) setBanksLoading(false); });

    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) return;
      const { data } = await supabase
        .from('linked_bank_accounts')
        .select('id', { count: 'exact', head: false })
        .eq('user_id', uid)
        .limit(1);
      if (!cancelled) {
        const exists = (data || []).length > 0;
        setHasExistingAccounts(exists);
        // If no existing accounts, this WILL be primary regardless of the
        // toggle — show that as the default state and lock the toggle.
        setSetPrimary(!exists);
      }
    })();

    return () => { cancelled = true; };
  }, []);

  /* ── Resolve account when bank + 10 digits ready ────────────── */
  // Resolution runs server-side (Supabase Edge Function) so the Paystack
  // secret never ships in the app.
  useEffect(() => {
    if (bank && accountNumber.length === 10) {
      setIsResolving(true);
      setResolveError(null);
      setResolvedName(null);

      supabase.functions
        .invoke('resolve-account', {
          body: { account_number: accountNumber, bank_code: bank.code },
        })
        .then(({ data, error }) => {
          if (error) throw new Error(error.message || 'Could not verify account.');
          if (!data?.account_name) throw new Error(data?.error || 'Could not verify account.');
          setResolvedName(data.account_name);
        })
        .catch((e) => setResolveError(e.message || 'Could not verify account.'))
        .finally(() => setIsResolving(false));
    } else {
      setResolvedName(null);
      setResolveError(null);
      setIsResolving(false);
    }
  }, [bank, accountNumber]);

  const formattedAccount = useMemo(() => {
    const s = accountNumber;
    const parts = [];
    if (s.length > 0) parts.push(s.slice(0, 4));
    if (s.length > 4) parts.push(s.slice(4, 7));
    if (s.length > 7) parts.push(s.slice(7, 10));
    return parts.join(' ');
  }, [accountNumber]);

  const handleAccountChange = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, 10);
    setAccountNumber(digits);
  };

  const isValid =
    bank && accountNumber.length === 10 && resolvedName && confirmed && !isLinking;

  /* ── Save (link) ─────────────────────────────────────────── */
  const handleLink = async () => {
    if (!isValid) return;
    setIsLinking(true);

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error('Not signed in');

      // If no existing account, force is_primary true regardless of toggle.
      const will_be_primary = setPrimary || !hasExistingAccounts;

      const { error } = await supabase
        .from('linked_bank_accounts')
        .insert({
          user_id: user.id,
          bank_name: bank.name,
          bank_code: bank.code,
          account_number: accountNumber,
          account_name: resolvedName,
          is_primary: will_be_primary,
          verified_at: new Date().toISOString(),
        });

      if (error) throw error;

      showToast({ title: 'Account linked', body: `${resolvedName} added.` });
      navigation.goBack();
    } catch (e) {
      const raw = e.message || '';
      // Handle our typed exceptions from the DB.
      if (raw.startsWith('BANK_ACCOUNT_CAP_EXCEEDED:')) {
        showToast({
          title: 'Limit reached',
          body: 'You can link up to 5 bank accounts. Remove one to add a new one.',
        });
      } else if (raw.includes('duplicate key') || raw.includes('unique')) {
        showToast({
          title: 'Already linked',
          body: 'You\'ve already linked this account.',
        });
      } else {
        showToast({ title: 'Could not link', body: raw || 'Please try again.' });
      }
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Add bank account</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Bank */}
        <View style={styles.field}>
          <Text style={styles.label}>Select bank</Text>
          <Pressable
            style={styles.bankSelector}
            onPress={() => { Keyboard.dismiss(); setPickerOpen(true); }}
            disabled={isLinking}
          >
            <View style={styles.bankSelectorLeft}>
              <View style={styles.bankSelectorIcon}>
                <MaterialCommunityIcons name="bank-outline" size={16} color="#fff" />
              </View>
              <Text style={[styles.bankSelectorText, bank && { color: colors.ink }]} numberOfLines={1}>
                {bank ? bank.name : 'Select bank'}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.ink3} />
          </Pressable>
        </View>

        {/* Account number */}
        <View style={styles.field}>
          <Text style={styles.label}>Account number</Text>
          <View
            style={[
              styles.accountInputWrap,
              accountNumber.length === 10 && styles.accountInputWrapActive,
              resolveError && styles.accountInputWrapError,
            ]}
          >
            <TextInput
              style={styles.accountInput}
              value={formattedAccount}
              onChangeText={handleAccountChange}
              keyboardType="number-pad"
              placeholder="0000 000 000"
              placeholderTextColor={colors.ink3}
              maxLength={12}
              editable={!isLinking}
            />
          </View>
        </View>

        {/* Looking up… */}
        {isResolving && (
          <View style={styles.lookupRow}>
            <ActivityIndicator size="small" color={colors.green} />
            <Text style={styles.lookupText}>Looking up account…</Text>
          </View>
        )}

        {/* Resolved name */}
        {resolvedName && !isResolving && (
          <View style={styles.resolvedBox}>
            <View style={styles.resolvedCheck}>
              <Feather name="check" size={14} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.resolvedLabel}>ACCOUNT NAME</Text>
              <Text style={styles.resolvedName} numberOfLines={1}>{resolvedName}</Text>
            </View>
          </View>
        )}

        {/* Resolve error */}
        {resolveError && !isResolving && (
          <View style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color={colors.red} />
            <Text style={styles.errorText}>{resolveError}</Text>
          </View>
        )}

        {/* Set as primary (locked-on if no existing accounts) */}
        <View style={styles.primaryRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.primaryRowTitle}>Set as primary account</Text>
            <Text style={styles.primaryRowSub}>
              {hasExistingAccounts
                ? 'Use for auto-debit and payouts'
                : 'Your first account is always primary'}
            </Text>
          </View>
          <Switch
            value={hasExistingAccounts ? setPrimary : true}
            onValueChange={(v) => hasExistingAccounts && setSetPrimary(v)}
            disabled={!hasExistingAccounts || isLinking}
            trackColor={{ true: colors.green, false: colors.borderS }}
            thumbColor="#fff"
          />
        </View>

        {/* Yellow KYC notice */}
        <View style={styles.notice}>
          <Feather name="shield" size={14} color={colors.amberD} style={{ marginTop: 1 }} />
          <Text style={styles.noticeText}>
            The account name must match your verified identity, or linking will fail.
          </Text>
        </View>

        {/* Auto-debit callout */}
        <View style={styles.callout}>
          <Feather name="alert-triangle" size={14} color={colors.amberD} style={{ marginTop: 1 }} />
          <Text style={styles.calloutText}>
            Your account is debited{' '}
            <Text style={styles.calloutBold}>only on contribution dates</Text>{' '}
            you've authorised. You can pause auto-debit any time.
          </Text>
        </View>

        {/* Confirm checkbox */}
        <Pressable
          style={styles.checkboxRow}
          onPress={() => setConfirmed(!confirmed)}
          disabled={isLinking}
          hitSlop={6}
        >
          <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
            {confirmed && <Feather name="check" size={12} color="#fff" />}
          </View>
          <Text style={styles.checkboxLabel}>
            I confirm this account belongs to me and my details are correct
          </Text>
        </Pressable>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={styles.ctaBar}>
        <Pressable
          onPress={handleLink}
          disabled={!isValid}
          style={({ pressed }) => [
            styles.ctaBtn,
            !isValid && styles.ctaBtnDisabled,
            pressed && isValid && { opacity: 0.85 },
          ]}
        >
          {isLinking ? (
            <ActivityIndicator color={colors.onGreen} />
          ) : (
            <Text style={[styles.ctaText, !isValid && { color: colors.ink3 }]}>
              Link account
            </Text>
          )}
        </Pressable>
      </View>

      {/* Bank picker */}
      <BankPickerModal
        visible={pickerOpen}
        banks={banks}
        banksLoading={banksLoading}
        onClose={() => setPickerOpen(false)}
        onSelect={(b) => { setBank(b); setPickerOpen(false); }}
        selectedCode={bank?.code}
      />
    </SafeAreaView>
  );
}

/* ─────────────────────────── bank picker ─────────────────────────── */

function BankPickerModal({ visible, banks, banksLoading, onClose, onSelect, selectedCode }) {
  const { colors } = useTheme();
  const pickerStyles = useMemo(() => makePickerStyles(colors), [colors]);

  const [query, setQuery] = useState('');
  const [kbHeight, setKbHeight] = useState(0);

  // Lift the sheet above the keyboard while the search field is focused,
  // then drop it back when the keyboard dismisses.
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvt, (e) => setKbHeight(e.endCoordinates?.height ?? 0));
    const hideSub = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter((b) => b.name.toLowerCase().includes(q));
  }, [query, banks]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={pickerStyles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <SafeAreaView style={[pickerStyles.sheet, { marginBottom: kbHeight }]} edges={['bottom']}>
          <View style={pickerStyles.handle} />
          <View style={pickerStyles.header}>
            <Text style={pickerStyles.title}>Select your bank</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Feather name="x" size={22} color={colors.ink} />
            </TouchableOpacity>
          </View>

          <View style={pickerStyles.searchWrap}>
            <Feather name="search" size={18} color={colors.ink3} />
            <TextInput
              style={pickerStyles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search banks"
              placeholderTextColor={colors.ink3}
              autoCorrect={false}
            />
          </View>

          {banksLoading ? (
            <View style={pickerStyles.loadingState}>
              <ActivityIndicator size="large" color={colors.green} />
              <Text style={pickerStyles.loadingText}>Loading banks…</Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const selected = item.code === selectedCode;
                return (
                  <Pressable style={pickerStyles.bankRow} onPress={() => onSelect(item)}>
                    <View style={pickerStyles.bankIconBox}>
                      <MaterialCommunityIcons name="bank-outline" size={18} color={colors.ink} />
                    </View>
                    <Text style={pickerStyles.bankName}>{item.name}</Text>
                    {selected && <Feather name="check" size={18} color={colors.green} />}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <Text style={pickerStyles.emptyText}>No banks found</Text>
              }
            />
          )}
        </SafeAreaView>
      </View>
    </Modal>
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

  /* Fields */
  field: { marginBottom: 14 },
  label: {
    fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    letterSpacing: -0.1, marginBottom: 6,
  },
  bankSelector: {
    height: 52, borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  bankSelectorLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  bankSelectorIcon: {
    width: 26, height: 26, borderRadius: 8,
    backgroundColor: '#1a7a4f',
    alignItems: 'center', justifyContent: 'center',
  },
  bankSelectorText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink3, letterSpacing: -0.2 },

  accountInputWrap: {
    height: 52, borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    justifyContent: 'center',
  },
  accountInputWrapActive: { borderWidth: 1.5, borderColor: colors.green },
  accountInputWrapError: { borderWidth: 1.5, borderColor: colors.red },
  accountInput: {
    fontFamily: fonts.bodyBold, fontSize: 16,
    color: colors.ink, letterSpacing: 3, padding: 0,
  },

  /* Lookup */
  lookupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  lookupText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },

  /* Resolved box */
  resolvedBox: {
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
    borderRadius: 12, padding: 12,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginBottom: 14,
  },
  resolvedCheck: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.posText,
    alignItems: 'center', justifyContent: 'center',
  },
  resolvedLabel: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink3, letterSpacing: 0.6 },
  resolvedName: { marginTop: 2, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },

  /* Error */
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    borderRadius: 12, padding: 12, marginBottom: 14,
  },
  errorText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red },

  /* Primary toggle row */
  primaryRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    marginBottom: 10,
  },
  primaryRowTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  primaryRowSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3 },

  /* KYC notice (yellow) */
  notice: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.amberSub,
    borderRadius: 12, padding: 12,
    borderWidth: colors.hairline, borderColor: colors.amberB,
    marginBottom: 10,
  },
  noticeText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    lineHeight: 17, letterSpacing: -0.1,
  },

  /* Auto-debit callout (also yellow but with bold word) */
  callout: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.amberSub,
    borderRadius: 12, padding: 12,
    borderWidth: colors.hairline, borderColor: colors.amberB,
    marginBottom: 14,
  },
  calloutText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    lineHeight: 17, letterSpacing: -0.1,
  },
  calloutBold: { fontFamily: fonts.bodyBold, color: colors.ink },

  /* Checkbox */
  checkboxRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkbox: {
    width: 20, height: 20, borderRadius: 6,
    borderWidth: 1.5, borderColor: colors.borderS,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: colors.posText, borderColor: colors.posText },
  checkboxLabel: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2,
    lineHeight: 17, letterSpacing: -0.1,
  },

  /* CTA */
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

const makePickerStyles = (colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%', paddingHorizontal: 20, paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderS, alignSelf: 'center', marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, letterSpacing: -0.5 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, height: 48, marginBottom: 12 },
  searchInput: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, padding: 0 },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  bankIconBox: { width: 36, height: 36, borderRadius: 9, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  bankName: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, flex: 1 },
  emptyText: { textAlign: 'center', paddingVertical: 24, color: colors.ink3, fontFamily: fonts.bodyMedium },
  loadingState: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
});
