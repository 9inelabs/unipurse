import { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Switch,
  Alert,
  Modal,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

const DAYS_OF_WEEK = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];
const MAX_NAME_LENGTH = 30;

/* ───────────────────────────── helpers ───────────────────────────── */

function formatNaira(amount) {
  const n = Math.round(amount || 0);
  return `₦${n.toLocaleString('en-NG')}`;
}

function getDayName(date) {
  if (!date) return null;
  const d = new Date(date);
  // JS getDay: 0=Sun ... 6=Sat — convert so Monday is first in our array
  return DAYS_OF_WEEK[(d.getDay() + 6) % 7];
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function EditCircleSettings({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [circle, setCircle] = useState(null);

  // Form state
  const [name, setName] = useState('');
  const [payoutDay, setPayoutDay] = useState('');
  const [autoDebit, setAutoDebit] = useState(true);
  const [initial, setInitial] = useState({
    name: '', payoutDay: '', autoDebit: true,
  });

  const [dayPickerOpen, setDayPickerOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data, error } = await supabase
        .from('circles')
        .select('*')
        .eq('id', circleId)
        .single();
      if (error) throw error;

      const initName = data.name || '';
      let initPayoutDay = data.payout_day;
      if (!initPayoutDay && data.next_contribution_date) {
        initPayoutDay = getDayName(data.next_contribution_date);
      }
      if (!initPayoutDay) initPayoutDay = 'Friday';
      const initAutoDebit = data.auto_debit_enabled ?? true;

      setCircle(data);
      setName(initName);
      setPayoutDay(initPayoutDay);
      setAutoDebit(initAutoDebit);
      setInitial({
        name: initName,
        payoutDay: initPayoutDay,
        autoDebit: initAutoDebit,
      });
    } catch (e) {
      console.error('[EditCircleSettings] load failed:', e);
      Alert.alert('Could not load settings', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData])
  );

  const isDirty =
    name.trim() !== initial.name ||
    payoutDay !== initial.payoutDay ||
    autoDebit !== initial.autoDebit;
  const canSave = isDirty && name.trim().length > 0 && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('circles')
        .update({
          name: name.trim(),
          payout_day: payoutDay,
          auto_debit_enabled: autoDebit,
        })
        .eq('id', circleId);
      if (error) throw error;
      navigation.goBack();
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not save', e.message || 'Please try again.');
    }
  };

  const explainContribution = () =>
    Alert.alert(
      "Why can't I change this?",
      "The contribution amount affects every member's commitment. Once a cycle starts, this is locked to keep things fair for everyone. You can adjust it when the cycle ends."
    );

  const explainPayoutOrder = () =>
    Alert.alert(
      "Why can't I change this?",
      "Once the first disbursement happens, the payout order is final. Changing it mid-cycle would be unfair to members who've already received their payout."
    );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} />
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Circle not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const cycleInProgress =
    (circle.current_round || 0) >= 1 &&
    circle.status !== 'forming' &&
    circle.status !== 'completed';
  const showLockedSection = cycleInProgress;

  const frequency =
    circle.contribution_frequency ||
    circle.frequency ||
    circle.payout_frequency ||
    null;
  const contributionAmountLabel = frequency
    ? `${formatNaira(circle.contribution_amount)} / ${frequency}`
    : formatNaira(circle.contribution_amount);

  const payoutOrderType = circle.payout_order_type || circle.payout_order || 'manual';
  const payoutOrderLabel =
    payoutOrderType === 'random' ? 'Random' : 'Manually assigned';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Header onBack={() => navigation.goBack()} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Circle Name */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.fieldLabel}>Circle name</Text>
              <Text style={styles.charCount}>
                {name.length} / {MAX_NAME_LENGTH}
              </Text>
            </View>
            <TextInput
              style={styles.textInput}
              value={name}
              onChangeText={(t) => setName(t.slice(0, MAX_NAME_LENGTH))}
              placeholder="Circle name"
              placeholderTextColor={colors.ink3}
              maxLength={MAX_NAME_LENGTH}
              autoCorrect={false}
              autoCapitalize="words"
            />
          </View>

          {/* Payout Day */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Payout Day</Text>
            <Pressable
              onPress={() => setDayPickerOpen(true)}
              style={({ pressed }) => [
                styles.selectButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={styles.selectButtonText}>{payoutDay}</Text>
              <Feather name="chevron-right" size={18} color={colors.ink2} />
            </Pressable>
          </View>

          {/* Auto-debit Toggle */}
          <View style={styles.toggleCard}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.toggleTitle}>Auto-debit on due date</Text>
              <Text style={styles.toggleSubtitle}>
                Members debited automatically
              </Text>
            </View>
            <Switch
              value={autoDebit}
              onValueChange={setAutoDebit}
              trackColor={{ false: '#d1d5db', true: '#74ff5e' }}
              thumbColor="#ffffff"
              ios_backgroundColor="#d1d5db"
            />
          </View>

          {showLockedSection && (
            <>
              <Text style={styles.sectionLabel}>LOCKED FOR THIS CYCLE</Text>

              {/* Contribution Amount */}
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.fieldLabel}>Contribution amount</Text>
                  <Pressable onPress={explainContribution} hitSlop={6}>
                    <Text style={styles.helpLink}>Why can't I change this?</Text>
                  </Pressable>
                </View>
                <View style={styles.lockedInput}>
                  <Text style={styles.lockedInputText}>
                    {contributionAmountLabel}
                  </Text>
                  <Feather name="lock" size={14} color={colors.ink2} />
                </View>
                <View style={styles.lockNote}>
                  <Feather name="lock" size={10} color={colors.ink3} />
                  <Text style={styles.lockNoteText}>
                    Cannot change once a cycle has started
                  </Text>
                </View>
              </View>

              {/* Payout Order */}
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.fieldLabel}>Payout order</Text>
                  <Pressable onPress={explainPayoutOrder} hitSlop={6}>
                    <Text style={styles.helpLink}>Why can't I change this?</Text>
                  </Pressable>
                </View>
                <View style={styles.lockedInput}>
                  <Text style={styles.lockedInputText}>{payoutOrderLabel}</Text>
                  <Feather name="lock" size={14} color={colors.ink2} />
                </View>
                <View style={styles.lockNote}>
                  <Feather name="lock" size={10} color={colors.ink3} />
                  <Text style={styles.lockNoteText}>
                    Locked after the first disbursement
                  </Text>
                </View>
              </View>

              {/* Info Banner */}
              <View style={styles.infoBanner}>
                <Feather name="info" size={14} color="#1568cc" />
                <Text style={styles.infoBannerText}>
                  Changes to editable fields take effect{' '}
                  <Text style={styles.infoBannerStrong}>from the next round.</Text>
                </Text>
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Save Button */}
      <View
        style={[
          styles.ctaBar,
          { paddingBottom: Math.max(insets.bottom, 12) + 12 },
        ]}
      >
        <Pressable
          onPress={handleSave}
          disabled={!canSave}
          style={({ pressed }) => [
            styles.ctaButton,
            !canSave && styles.ctaButtonDisabled,
            pressed && canSave && { opacity: 0.85 },
          ]}
        >
          <Text
            style={[
              styles.ctaButtonText,
              !canSave && styles.ctaButtonTextDisabled,
            ]}
          >
            {saving ? 'Saving…' : 'Save changes'}
          </Text>
        </Pressable>
      </View>

      <DayPickerModal
        visible={dayPickerOpen}
        currentDay={payoutDay}
        onSelect={(day) => {
          setPayoutDay(day);
          setDayPickerOpen(false);
        }}
        onDismiss={() => setDayPickerOpen(false)}
      />
    </View>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Edit circle</Text>
      <View style={{ width: 36 }} />
    </View>
  );
}

function DayPickerModal({ visible, currentDay, onSelect, onDismiss }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <Pressable style={styles.modalBackdrop} onPress={onDismiss}>
        <Pressable
          style={[
            styles.modalSheet,
            { paddingBottom: Math.max(insets.bottom, 12) + 8 },
          ]}
          onPress={(e) => e.stopPropagation && e.stopPropagation()}
        >
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>Select payout day</Text>
          <View style={styles.dayList}>
            {DAYS_OF_WEEK.map((day, idx) => (
              <Pressable
                key={day}
                onPress={() => onSelect(day)}
                style={({ pressed }) => [
                  styles.dayRow,
                  idx !== DAYS_OF_WEEK.length - 1 && styles.dayRowBorder,
                  pressed && { backgroundColor: 'rgba(0,0,0,0.04)' },
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    day === currentDay && styles.dayTextSelected,
                  ]}
                >
                  {day}
                </Text>
                {day === currentDay && (
                  <Feather name="check" size={18} color="#1a7a4f" />
                )}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 12,
  },
  headerBackBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 120 },

  fieldGroup: { marginBottom: 16 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  fieldLabel: {
    fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink,
  },
  charCount: {
    fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3,
  },
  helpLink: {
    fontFamily: fonts.bodyMedium, fontSize: 12, color: '#339dff',
  },

  textInput: {
    height: 50, paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink,
  },

  selectButton: {
    height: 50, paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  selectButtonText: {
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink,
  },

  toggleCard: {
    padding: 14, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center',
    marginBottom: 16,
  },
  toggleTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  toggleSubtitle: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },

  sectionLabel: {
    marginTop: 8, marginBottom: 8,
    fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink3, letterSpacing: 0.6,
  },

  lockedInput: {
    height: 50, paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderWidth: 0.5, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  lockedInputText: {
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink2,
  },
  lockNote: {
    marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4,
  },
  lockNoteText: {
    fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3,
  },

  infoBanner: {
    marginTop: 4, padding: 12, borderRadius: 12,
    backgroundColor: 'rgba(51, 157, 255, 0.08)',
    borderWidth: 0.5, borderColor: 'rgba(51, 157, 255, 0.25)',
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  infoBannerText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink, lineHeight: 16,
  },
  infoBannerStrong: { fontFamily: fonts.bodyBold },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: 0.5, borderTopColor: colors.borderS,
  },
  ctaButton: {
    height: 54, borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaButtonDisabled: {
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  ctaButtonText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  ctaButtonTextDisabled: { color: colors.ink3 },

  /* day picker modal */
  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingTop: 8, paddingHorizontal: 20,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.18)',
    marginBottom: 12,
  },
  modalTitle: {
    fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink,
    marginBottom: 8,
  },
  dayList: {
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    overflow: 'hidden',
    marginTop: 4,
  },
  dayRow: {
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  dayRowBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.borderS },
  dayText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  dayTextSelected: { fontFamily: fonts.bodyBold, color: '#1a7a4f' },
});