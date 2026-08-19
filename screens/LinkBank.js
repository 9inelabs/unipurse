import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Modal,
  FlatList,
  ActivityIndicator,
  Keyboard,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { NIGERIAN_BANKS, shortBankLabel } from '../data/nigerianBanks';
import { fetchPaystackBanks } from '../lib/paystack';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

export default function LinkBankScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [bank, setBank] = useState(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState(null);
  const [isResolving, setIsResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [saveError, setSaveError] = useState(null);

  // Bank list (fetched from Paystack with local fallback)
  const [banks, setBanks] = useState([]);
  const [banksLoading, setBanksLoading] = useState(true);

  // Fetch the full Nigerian bank list once on mount
  useEffect(() => {
    fetchPaystackBanks()
      .then((list) => setBanks(list))
      .catch((e) => {
        console.log('⚠️ Paystack bank list failed, using local fallback:', e.message);
        setBanks(NIGERIAN_BANKS);
      })
      .finally(() => setBanksLoading(false));
  }, []);

  // Auto-resolve account name when bank + 10 digits ready.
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
    if (saveError) setSaveError(null);
  };

  const isValid =
    bank && accountNumber.length === 10 && resolvedName && confirmed;

  const handleLink = async () => {
    if (!isValid) return;
    setSaveError(null);
    setIsLinking(true);

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        throw new Error('Session expired. Please sign in again.');
      }

      // 1) Canonical store — the same table the rest of the app reads
      //    (Profile bank count, BankAccountsList, AddBankAccount). The first
      //    account linked at signup is always primary.
      const { error: linkErr } = await supabase
        .from('linked_bank_accounts')
        .insert({
          user_id: user.id,
          bank_name: bank.name,
          bank_code: bank.code,
          account_number: accountNumber,
          account_name: resolvedName,
          is_primary: true,
          verified_at: new Date().toISOString(),
        });

      if (linkErr) {
        const raw = linkErr.message || '';
        // Re-entering the signup flow and re-linking the same account is fine.
        const benign = raw.includes('duplicate key') || raw.includes('unique');
        if (!benign) throw linkErr;
      }

      // 2) Keep the bank snapshot in sync in the owner-only profiles_private
      //    table. Upsert so it works even if the private row doesn't exist yet.
      const { error: profErr } = await supabase
        .from('profiles_private')
        .upsert(
          {
            id: user.id,
            bank_name: bank.name,
            bank_code: bank.code,
            bank_account_number: accountNumber,
            bank_account_name: resolvedName,
          },
          { onConflict: 'id' }
        );

      if (profErr) throw profErr;

      navigation.navigate('CreatePIN');
    } catch (e) {
      setSaveError(e.message || 'Failed to link account. Please try again.');
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <Reveal index={0}>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}
            >
              <Text style={styles.backArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.stepText}>STEP 5 OF 5</Text>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View style={styles.progressRow}>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>05</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={styles.progressBarFill} />
            </View>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Text style={styles.title}>Link your bank</Text>
          <Text style={styles.subtitle}>
            Used for automatic contribution debits and receiving your payouts
          </Text>
        </Reveal>

        <Reveal index={3}>
          <View style={styles.field}>
            <Text style={styles.label}>Bank</Text>
            <Pressable
              style={styles.bankSelector}
              onPress={() => {
                Keyboard.dismiss();
                setPickerOpen(true);
              }}
              disabled={isLinking}
            >
              <View style={styles.bankSelectorLeft}>
                <MaterialCommunityIcons
                  name="bank-outline"
                  size={20}
                  color={bank ? colors.ink : colors.ink3}
                />
                <Text
                  style={[
                    styles.bankSelectorText,
                    bank && { color: colors.ink },
                  ]}
                >
                  {bank ? bank.name : 'Select Bank'}
                </Text>
              </View>
              <Feather name="chevron-down" size={18} color={colors.ink3} />
            </Pressable>
          </View>
        </Reveal>

        <Reveal index={4}>
          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Account number</Text>
              <Text style={styles.counter}>{accountNumber.length}/10</Text>
            </View>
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

        {isResolving && (
          <View style={styles.lookupRow}>
            <ActivityIndicator size="small" color={colors.green} />
            <Text style={styles.lookupText}>Looking up account…</Text>
          </View>
        )}

        {resolvedName && !isResolving && (
          <View style={styles.resolvedBox}>
            <View style={styles.resolvedCheck}>
              <Feather name="check" size={16} color={colors.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.resolvedName}>{resolvedName}</Text>
              <Text style={styles.resolvedMeta}>
                {shortBankLabel(bank.name)} · ****{accountNumber.slice(-4)}
              </Text>
            </View>
          </View>
        )}

        {resolveError && !isResolving && (
          <View style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color={colors.redD} />
            <Text style={styles.errorText}>{resolveError}</Text>
          </View>
        )}

        <Reveal index={5}>
          <View style={styles.callout}>
            <Feather name="alert-triangle" size={16} color={colors.amberD} />
            <Text style={styles.calloutText}>
              Your account is debited{' '}
              <Text style={styles.calloutBold}>
                only on contribution dates
              </Text>{' '}
              you've authorised. You can pause auto-debit any time.
            </Text>
          </View>
        </Reveal>

        <Reveal index={6}>
          <Pressable
            style={styles.checkboxRow}
            onPress={() => setConfirmed(!confirmed)}
            disabled={isLinking}
          >
            <View
              style={[
                styles.checkbox,
                confirmed && styles.checkboxChecked,
              ]}
            >
              {confirmed && (
                <Feather name="check" size={14} color={colors.onGreen} />
              )}
            </View>
            <Text style={styles.checkboxLabel}>
              I confirm this account belongs to me and my details are correct
            </Text>
          </Pressable>
        </Reveal>

        {saveError && <Text style={styles.saveErrorText}>{saveError}</Text>}

        <View style={{ flex: 1 }} />

        <PrimaryButton
          label={isLinking ? 'Linking...' : 'Link account'}
          onPress={handleLink}
          disabled={!isValid || isLinking}
        />
      </View>

      <BankPickerModal
        visible={pickerOpen}
        banks={banks}
        banksLoading={banksLoading}
        onClose={() => setPickerOpen(false)}
        onSelect={(b) => {
          setBank(b);
          setPickerOpen(false);
        }}
        selectedCode={bank?.code}
      />
    </SafeAreaView>
  );
}

function BankPickerModal({ visible, banks, banksLoading, onClose, onSelect, selectedCode }) {
  const { colors } = useTheme();
  const modalStyles = useMemo(() => makeModalStyles(colors), [colors]);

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
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={modalStyles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <SafeAreaView style={[modalStyles.sheet, { marginBottom: kbHeight }]} edges={['bottom']}>
          <View style={modalStyles.handle} />
          <View style={modalStyles.header}>
            <Text style={modalStyles.title}>Select your bank</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Feather name="x" size={22} color={colors.ink} />
            </TouchableOpacity>
          </View>

          <View style={modalStyles.searchWrap}>
            <Feather name="search" size={18} color={colors.ink3} />
            <TextInput
              style={modalStyles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search banks"
              placeholderTextColor={colors.ink3}
              autoCorrect={false}
            />
          </View>

          {banksLoading ? (
            <View style={modalStyles.loadingState}>
              <ActivityIndicator size="large" color={colors.green} />
              <Text style={modalStyles.loadingText}>Loading banks…</Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const selected = item.code === selectedCode;
                return (
                  <Pressable
                    style={modalStyles.bankRow}
                    onPress={() => onSelect(item)}
                  >
                    <View style={modalStyles.bankIconBox}>
                      <MaterialCommunityIcons
                        name="bank-outline"
                        size={18}
                        color={colors.ink}
                      />
                    </View>
                    <Text style={modalStyles.bankName}>{item.name}</Text>
                    {selected && (
                      <Feather name="check" size={18} color={colors.green} />
                    )}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <Text style={modalStyles.emptyText}>No banks found</Text>
              }
            />
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 8 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyMedium },
  stepText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, letterSpacing: 0.5 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 22 },
  stepPill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderColor: colors.greenD, backgroundColor: colors.greenSub },
  stepPillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.greenD },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  progressBarFill: { width: '100%', height: '100%', backgroundColor: colors.green, borderRadius: 2 },
  title: { fontFamily: fonts.heading, fontSize: 26, color: colors.ink, letterSpacing: -1, marginBottom: 6 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, lineHeight: 20, marginBottom: 28 },
  field: { marginBottom: 16 },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink3, marginBottom: 8 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  counter: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },
  bankSelector: { height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bankSelectorLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bankSelectorText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink3 },
  accountInputWrap: { height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 15, justifyContent: 'center' },
  accountInputWrapActive: { borderWidth: 2, borderColor: colors.green },
  accountInputWrapError: { borderWidth: 2, borderColor: colors.red },
  accountInput: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: 4, padding: 0 },
  lookupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  lookupText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
  resolvedBox: { backgroundColor: colors.greenSub, borderWidth: 1, borderColor: colors.greenD, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  resolvedCheck: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  resolvedName: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  resolvedMeta: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, marginTop: 2 },
  errorBox: { backgroundColor: colors.redSub, borderWidth: 1, borderColor: colors.red, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.redD, flex: 1 },
  callout: { backgroundColor: colors.amberSub, borderWidth: 1, borderColor: colors.amber, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 16 },
  calloutText: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.ink, lineHeight: 18, flex: 1 },
  calloutBold: { fontFamily: fonts.bodySemiBold },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: colors.green, borderColor: colors.green },
  checkboxLabel: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.ink3, flex: 1, lineHeight: 18 },
  saveErrorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, textAlign: 'center', marginTop: 12 },
});

const makeModalStyles = (colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%', paddingHorizontal: 20, paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, letterSpacing: -0.5 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, height: 48, marginBottom: 12 },
  searchInput: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, padding: 0 },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  bankIconBox: { width: 36, height: 36, borderRadius: 8, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  bankName: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, flex: 1 },
  emptyText: { textAlign: 'center', paddingVertical: 24, color: colors.ink3, fontFamily: fonts.bodyMedium },
  loadingState: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
});
