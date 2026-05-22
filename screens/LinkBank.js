import { useState, useEffect, useMemo } from 'react';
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
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { NIGERIAN_BANKS, shortBankLabel } from '../data/nigerianBanks';

// ─── Mock account-name resolver ──────────────────────────────────────────────
// In production this hits Paystack /bank/resolve, NIBSS, or Mono's API.
// For now we fake a network call so the full UX flow works end-to-end.
const MOCK_NAMES = [
  'Oluwaseun Adebayo',
  'Chinedu Okeke',
  'Aisha Mohammed',
  'Funke Adeyemi',
  'Tunde Bakare',
  'Ngozi Eze',
  'Ibrahim Yusuf',
  'Folake Ogunleye',
  'Emeka Nwosu',
  'Halima Suleiman',
];

async function resolveAccountName(bankCode, accountNumber) {
  await new Promise((r) => setTimeout(r, 1200)); // fake network delay
  // Pick a deterministic name based on the last digit so the UI feels stable
  const idx = parseInt(accountNumber.slice(-1), 10) % MOCK_NAMES.length;
  return { name: MOCK_NAMES[idx] };
}
// ─────────────────────────────────────────────────────────────────────────────

export default function LinkBankScreen({ navigation }) {
  const [bank, setBank] = useState(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState(null);
  const [isResolving, setIsResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Auto-resolve account name whenever bank + 10 digits are ready
  useEffect(() => {
    if (bank && accountNumber.length === 10) {
      setIsResolving(true);
      setResolveError(null);
      setResolvedName(null);

      resolveAccountName(bank.code, accountNumber)
        .then((res) => setResolvedName(res.name))
        .catch(() => setResolveError('Could not verify account. Try again.'))
        .finally(() => setIsResolving(false));
    } else {
      setResolvedName(null);
      setResolveError(null);
      setIsResolving(false);
    }
  }, [bank, accountNumber]);

  // Format raw digits like "0234567891" → "0234 567 891"
  const formattedAccount = useMemo(() => {
    const s = accountNumber;
    const parts = [];
    if (s.length > 0) parts.push(s.slice(0, 4));
    if (s.length > 4) parts.push(s.slice(4, 7));
    if (s.length > 7) parts.push(s.slice(7, 10));
    return parts.join(' ');
  }, [accountNumber]);

  const handleAccountChange = (text) => {
    // Strip anything that isn't a digit, cap at 10
    const digits = text.replace(/\D/g, '').slice(0, 10);
    setAccountNumber(digits);
  };

  const isValid =
    bank && accountNumber.length === 10 && resolvedName && confirmed;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Top bar */}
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

        {/* Progress */}
        <View style={styles.progressRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>05</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={styles.progressBarFill} />
          </View>
        </View>

        {/* Title */}
        <Text style={styles.title}>Link your bank</Text>
        <Text style={styles.subtitle}>
          Used for automatic contribution debits and receiving your payouts
        </Text>

        {/* Bank selector */}
        <View style={styles.field}>
          <Text style={styles.label}>Bank</Text>
          <Pressable
            style={styles.bankSelector}
            onPress={() => {
              Keyboard.dismiss();
              setPickerOpen(true);
            }}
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

        {/* Account number */}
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
              maxLength={12} // 10 digits + 2 spaces
            />
          </View>
        </View>

        {/* Name preview area — switches between loading / resolved / error */}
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

        {/* Info callout (always visible) */}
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

        {/* Confirmation checkbox */}
        <Pressable
          style={styles.checkboxRow}
          onPress={() => setConfirmed(!confirmed)}
        >
          <View
            style={[
              styles.checkbox,
              confirmed && styles.checkboxChecked,
            ]}
          >
            {confirmed && (
              <Feather name="check" size={14} color={colors.ink} />
            )}
          </View>
          <Text style={styles.checkboxLabel}>
            I confirm this account belongs to me and my details are correct
          </Text>
        </Pressable>

        <View style={{ flex: 1 }} />

        <PrimaryButton
          label="Link account"
          onPress={() => navigation.navigate('CreatePIN')}
          disabled={!isValid}
        />
      </View>

      {/* ─── Bank picker modal ─── */}
      <BankPickerModal
        visible={pickerOpen}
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

// ─── Bank picker modal (in-file component) ──────────────────────────────────
function BankPickerModal({ visible, onClose, onSelect, selectedCode }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NIGERIAN_BANKS;
    return NIGERIAN_BANKS.filter((b) => b.name.toLowerCase().includes(q));
  }, [query]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={modalStyles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <SafeAreaView style={modalStyles.sheet} edges={['bottom']}>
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
        </SafeAreaView>
      </View>
    </Modal>
  );
}

// ─── Main screen styles ─────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 8 },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 22,
    color: colors.ink,
    marginTop: -4,
    fontFamily: fonts.bodyMedium,
  },
  stepText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
    letterSpacing: 0.5,
  },

  // Progress
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 22,
  },
  stepPill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.greenD,
    backgroundColor: colors.greenSub,
  },
  stepPillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.greenD,
  },
  progressBarBg: {
    flex: 1,
    height: 3,
    backgroundColor: colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.green,
    borderRadius: 2,
  },

  // Title
  title: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    letterSpacing: -1,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    lineHeight: 20,
    marginBottom: 28,
  },

  // Field common
  field: { marginBottom: 16 },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink3,
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  counter: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
  },

  // Bank selector
  bankSelector: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bankSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bankSelectorText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.ink3,
  },

  // Account number input
  accountInputWrap: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    justifyContent: 'center',
  },
  accountInputWrapActive: {
    borderWidth: 2,
    borderColor: colors.green,
  },
  accountInputWrapError: {
    borderWidth: 2,
    borderColor: colors.red,
  },
  accountInput: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
    letterSpacing: 4,
    padding: 0,
  },

  // Lookup loading state
  lookupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  lookupText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
  },

  // Resolved name box
  resolvedBox: {
    backgroundColor: colors.greenSub,
    borderWidth: 1,
    borderColor: colors.greenD,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  resolvedCheck: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resolvedName: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
  },
  resolvedMeta: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
    marginTop: 2,
  },

  // Error box
  errorBox: {
    backgroundColor: colors.redSub,
    borderWidth: 1,
    borderColor: colors.red,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  errorText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.redD,
    flex: 1,
  },

  // Info callout
  callout: {
    backgroundColor: colors.amberSub,
    borderWidth: 1,
    borderColor: colors.amber,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  calloutText: {
    fontFamily: fonts.bodyRegular,
    fontSize: 13,
    color: colors.ink,
    lineHeight: 18,
    flex: 1,
  },
  calloutBold: {
    fontFamily: fonts.bodySemiBold,
  },

  // Checkbox
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  checkboxLabel: {
    fontFamily: fonts.bodyRegular,
    fontSize: 13,
    color: colors.ink3,
    flex: 1,
    lineHeight: 18,
  },
});

// ─── Modal styles ───────────────────────────────────────────────────────────
const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.ink,
    padding: 0,
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bankIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankName: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.ink,
    flex: 1,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 24,
    color: colors.ink3,
    fontFamily: fonts.bodyMedium,
  },
});