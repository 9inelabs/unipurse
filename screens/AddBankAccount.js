import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, ScrollView,
  ActivityIndicator, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { fetchPaystackBanks } from '../lib/paystack';
import { useToast } from '../components/Toast';
import SearchSelectField from '../components/SearchSelectField';
import Reveal from '../components/Reveal';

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

  // Adapt {name, code} bank rows to the generic {id, label} shape SearchSelectField expects.
  const bankItems = useMemo(
    () => banks.map((b) => ({ id: b.code, label: b.name })),
    [banks]
  );
  const selectedBankItem = useMemo(
    () => (bank ? { id: bank.code, label: bank.name } : null),
    [bank]
  );
  const handleBankChange = (item) => {
    const found = banks.find((b) => b.code === item.id);
    if (found) setBank(found);
  };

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
        <Reveal index={0}>
          <View style={styles.field}>
            <Text style={styles.label}>Select bank</Text>
            <SearchSelectField
              items={bankItems}
              loading={banksLoading}
              value={selectedBankItem}
              onChange={handleBankChange}
              placeholder="Select bank"
            />
          </View>
        </Reveal>

        {/* Account number */}
        <Reveal index={1}>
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
        </Reveal>

        {/* Looking up… */}
        {isResolving && (
          <Reveal index={2}>
            <View style={styles.lookupRow}>
              <ActivityIndicator size="small" color={colors.green} />
              <Text style={styles.lookupText}>Looking up account…</Text>
            </View>
          </Reveal>
        )}

        {/* Resolved name */}
        {resolvedName && !isResolving && (
          <Reveal index={2}>
            <View style={styles.resolvedBox}>
              <View style={styles.resolvedCheck}>
                <Feather name="check" size={14} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.resolvedLabel}>ACCOUNT NAME</Text>
                <Text style={styles.resolvedName} numberOfLines={1}>{resolvedName}</Text>
              </View>
            </View>
          </Reveal>
        )}

        {/* Resolve error */}
        {resolveError && !isResolving && (
          <Reveal index={2}>
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={16} color={colors.red} />
              <Text style={styles.errorText}>{resolveError}</Text>
            </View>
          </Reveal>
        )}

        {/* Set as primary (locked-on if no existing accounts) */}
        <Reveal index={3}>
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
        </Reveal>

        {/* Yellow KYC notice */}
        <Reveal index={4}>
          <View style={styles.notice}>
            <Feather name="shield" size={14} color={colors.amberD} style={{ marginTop: 1 }} />
            <Text style={styles.noticeText}>
              The account name must match your verified identity, or linking will fail.
            </Text>
          </View>
        </Reveal>

        {/* Auto-debit callout */}
        <Reveal index={5}>
          <View style={styles.callout}>
            <Feather name="alert-triangle" size={14} color={colors.amberD} style={{ marginTop: 1 }} />
            <Text style={styles.calloutText}>
              Your account is debited{' '}
              <Text style={styles.calloutBold}>only on contribution dates</Text>{' '}
              you've authorised. You can pause auto-debit any time.
            </Text>
          </View>
        </Reveal>

        {/* Confirm checkbox */}
        <Reveal index={6}>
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
        </Reveal>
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

  /* Fields */
  field: { marginBottom: 14 },
  label: {
    fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    letterSpacing: -0.1, marginBottom: 6,
  },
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
