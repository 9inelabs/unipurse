import { useCallback, useMemo, useState } from 'react';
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
  ActivityIndicator,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { intervalDays, intervalLabel } from '../lib/cycleMath';
import { deriveCircleSchedule } from '../lib/CircleDates';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

const DAYS_OF_WEEK = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];
const MAX_NAME_LENGTH = 30;
// Frequency presets → interval in days (mirrors the create flow). Custom is 1–90.
const PRESET_INTERVAL = { weekly: 7, monthly: 30 };

/* ───────────────────────────── helpers ───────────────────────────── */

function formatNaira(amount) {
  const n = Math.round(amount || 0);
  return `₦${n.toLocaleString('en-NG')}`;
}

function getDayName(date) {
  if (!date) return null;
  const d = new Date(date);
  return DAYS_OF_WEEK[(d.getDay() + 6) % 7];
}

function nextDateForWeekday(dayName) {
  const idx = DAYS_OF_WEEK.indexOf(dayName);
  if (idx < 0) return null;
  const jsTarget = (idx + 1) % 7;

  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const todayJs = now.getDay();

  let delta = (jsTarget - todayJs + 7) % 7;
  if (delta === 0) delta = 7;

  const result = new Date(now);
  result.setDate(now.getDate() + delta);
  return result.toISOString();
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function EditCircleSettings({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [circle, setCircle] = useState(null);

  // Form state
  const [name, setName] = useState('');
  const [payoutDay, setPayoutDay] = useState('');
  const [autoDebit, setAutoDebit] = useState(true);
  const [cadence, setCadence] = useState('weekly');
  const [intervalDaysValue, setIntervalDaysValue] = useState(7);
  const [initial, setInitial] = useState({
    name: '', payoutDay: '', autoDebit: true, cadence: 'weekly', intervalDays: 7,
  });

  const [dayPickerOpen, setDayPickerOpen] = useState(false);

  // Delete state
  const [deletable, setDeletable] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

      const initIntervalDays = intervalDays(data); // reuse cycleMath (interval_days, fallback 7)
      const initCadence =
        initIntervalDays === 7 ? 'weekly'
        : initIntervalDays === 30 ? 'monthly'
        : 'custom';

      setCircle(data);
      setName(initName);
      setPayoutDay(initPayoutDay);
      setAutoDebit(initAutoDebit);
      setCadence(initCadence);
      setIntervalDaysValue(initIntervalDays);
      setInitial({
        name: initName,
        payoutDay: initPayoutDay,
        autoDebit: initAutoDebit,
        cadence: initCadence,
        intervalDays: initIntervalDays,
      });

      // ── Evaluate delete eligibility (mirrors the delete_circle RPC) ──
      await evaluateDeletable(data);
    } catch (e) {
      console.error('[EditCircleSettings] load failed:', e);
      Alert.alert('Could not load settings', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  const evaluateDeletable = async (data) => {
    try {
      if (data.status !== 'completed') {
        setDeletable(false);
        setDeleteReason('You can delete this circle once its cycle has ended.');
        return;
      }
      const round = data.current_round || 1;

      // any outstanding (missed / overdue / defaulted / pending) contribution?
      const { data: badRows } = await supabase
        .from('contributions')
        .select('id')
        .eq('circle_id', circleId)
        .in('status', ['missed', 'overdue', 'defaulted', 'pending'])
        .limit(1);
      if ((badRows || []).length > 0) {
        setDeletable(false);
        setDeleteReason('This circle still has outstanding payments.');
        return;
      }

      // did everyone pay the final round?
      const { data: memberRows } = await supabase
        .from('circle_members')
        .select('id, status')
        .eq('circle_id', circleId);
      const activeMembers = (memberRows || []).filter(m => m.status !== 'removed');

      const { data: paidRows } = await supabase
        .from('contributions')
        .select('member_id')
        .eq('circle_id', circleId)
        .eq('round_number', round)
        .eq('status', 'paid');
      const paidSet = new Set((paidRows || []).map(r => r.member_id));

      const allPaid = activeMembers.every(m => paidSet.has(m.id));
      if (!allPaid) {
        setDeletable(false);
        setDeleteReason('Not all members have paid the final round.');
        return;
      }

      setDeletable(true);
      setDeleteReason('');
    } catch (e) {
      console.error('[EditCircleSettings] delete check failed:', e);
      setDeletable(false);
      setDeleteReason('Could not verify circle status.');
    }
  };

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData])
  );

  const payoutDayChanged = payoutDay !== initial.payoutDay;

  // Frequency is editable ONLY while the circle is still forming.
  const isForming = circle?.status === 'forming';
  const isCustom = cadence === 'custom';
  const intervalNum = Number(intervalDaysValue);
  const customValid = !isCustom || (Number.isInteger(intervalNum) && intervalNum >= 1 && intervalNum <= 90);
  const freqChanged =
    isForming &&
    (cadence !== initial.cadence || Number(intervalDaysValue) !== Number(initial.intervalDays));

  const onCadence = (key) => {
    if (key === 'custom') setCadence('custom');
    else { setCadence(key); setIntervalDaysValue(PRESET_INTERVAL[key]); }
  };

  const isDirty =
    name.trim() !== initial.name ||
    payoutDayChanged ||
    autoDebit !== initial.autoDebit ||
    freqChanged;
  const canSave = isDirty && name.trim().length > 0 && customValid && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        payout_day: payoutDay,
        auto_debit_enabled: autoDebit,
      };

      if (freqChanged) {
        // New interval + matching keyword, and recompute the first deadline so it
        // stays consistent with the new cycle length (esp. sub-weekly). Reuses
        // deriveCircleSchedule with a minimal draft from the circle's own settings.
        const newInterval = isCustom ? Number(intervalDaysValue) : PRESET_INTERVAL[cadence];
        const schedule = deriveCircleSchedule(
          {
            startDate: circle.start_date || new Date(),
            payoutDay: DAYS_OF_WEEK.indexOf(payoutDay), // Mon-first index
            reminderOffset: circle.reminder_days ?? 2,
          },
          newInterval,
        );
        payload.interval_days = newInterval;
        payload.frequency = cadence; // 'weekly' | 'monthly' | 'custom'
        payload.next_contribution_date = schedule.next_contribution_date;
        payload.payout_day = schedule.payout_day;
      } else if (payoutDayChanged) {
        const nextIso = nextDateForWeekday(payoutDay);
        if (nextIso) payload.next_contribution_date = nextIso;
      }

      const { error } = await supabase
        .from('circles')
        .update(payload)
        .eq('id', circleId);
      if (error) throw error;
      navigation.goBack();
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not save', e.message || 'Please try again.');
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_circle', { p_circle_id: circleId });
      if (error) throw error;
      setConfirmOpen(false);
      setDeleting(false);
      // Drop the stack and return to the main tabs; the circles list reloads
      // on focus and the deleted circle is gone everywhere.
      navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] });
    } catch (e) {
      setDeleting(false);
      Alert.alert('Could not delete', e.message || 'Please try again.');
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
        <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />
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

  const contributionAmountLabel = `${formatNaira(circle.contribution_amount)} / ${intervalLabel(circle)}`;

  const payoutOrderType = circle.payout_order_type || circle.payout_order || 'manual';
  const payoutOrderLabel =
    payoutOrderType === 'random' ? 'Random' : 'Manually assigned';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Reveal index={0}>
          <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />
        </Reveal>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Circle Name */}
          <Reveal index={1}>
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
          </Reveal>

          {/* Contribution frequency — editable only while forming */}
          <Reveal index={2}>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Contribution frequency</Text>
              {isForming ? (
                <>
                  <View style={styles.freqRow}>
                    {[
                      { key: 'weekly', label: 'Weekly' },
                      { key: 'monthly', label: 'Monthly' },
                      { key: 'custom', label: 'Custom' },
                    ].map((opt) => {
                      const selected = opt.key === cadence;
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => onCadence(opt.key)}
                          style={[styles.freqItem, selected && styles.freqItemSelected]}
                        >
                          <Text style={[styles.freqText, selected && styles.freqTextSelected]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {isCustom && (
                    <View style={styles.customCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.customLabelText}>Repeat every (days)</Text>
                        <Text style={[styles.freqHint, !customValid && styles.freqHintError]}>
                          {customValid ? 'Between 1 and 90 days' : 'Enter a whole number from 1 to 90'}
                        </Text>
                      </View>
                      <View style={styles.customInputBox}>
                        <TextInput
                          style={styles.customInput}
                          value={intervalDaysValue != null ? String(intervalDaysValue) : ''}
                          onChangeText={(t) => {
                            const digits = t.replace(/[^0-9]/g, '');
                            setIntervalDaysValue(digits === '' ? '' : parseInt(digits, 10));
                          }}
                          keyboardType="number-pad"
                          maxLength={2}
                          placeholder="5"
                          placeholderTextColor={colors.ink3}
                        />
                      </View>
                    </View>
                  )}
                </>
              ) : (
                <>
                  <View style={styles.lockedInput}>
                    <Text style={styles.lockedInputText}>{intervalLabel(circle)}</Text>
                    <Feather name="lock" size={14} color={colors.ink2} />
                  </View>
                  <View style={styles.lockNote}>
                    <Feather name="lock" size={10} color={colors.ink3} />
                    <Text style={styles.lockNoteText}>Locked once the circle is full.</Text>
                  </View>
                </>
              )}
            </View>
          </Reveal>

          {/* Payout Day */}
          <Reveal index={3}>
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
              {payoutDayChanged && (
                <Text style={styles.payoutHint}>
                  Next payout will move to the next {payoutDay}.
                </Text>
              )}
            </View>
          </Reveal>

          {/* Auto-debit Toggle */}
          <Reveal index={4}>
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
                trackColor={{ false: colors.border, true: colors.green }}
                thumbColor="#ffffff"
                ios_backgroundColor={colors.border}
              />
            </View>
          </Reveal>

          {showLockedSection && (
            <Reveal index={5}>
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
                  <Feather name="info" size={14} color={colors.blue} />
                  <Text style={styles.infoBannerText}>
                    Changes to editable fields take effect{' '}
                    <Text style={styles.infoBannerStrong}>from the next round.</Text>
                  </Text>
                </View>
              </>
            </Reveal>
          )}

          {/* ── Danger zone ── */}
          <Reveal index={6}>
            <>
              <Text style={[styles.sectionLabel, { marginTop: 24, color: colors.red }]}>DANGER ZONE</Text>
              <View style={styles.dangerCard}>
                <View style={styles.dangerTextWrap}>
                  <Text style={styles.dangerTitle}>Delete this circle</Text>
                  <Text style={styles.dangerSub}>
                    {deletable
                      ? "Permanently removes it from everyone’s lists. History is kept for records."
                      : deleteReason}
                  </Text>
                </View>
                <Pressable
                  onPress={() => deletable && setConfirmOpen(true)}
                  disabled={!deletable}
                  style={({ pressed }) => [
                    styles.deleteBtn,
                    !deletable && styles.deleteBtnDisabled,
                    pressed && deletable && { opacity: 0.85 },
                  ]}
                >
                  <Feather name="trash-2" size={15} color={deletable ? colors.red : colors.ink3} />
                  <Text style={[styles.deleteBtnText, !deletable && { color: colors.ink3 }]}>
                    Delete circle
                  </Text>
                </Pressable>
              </View>
            </>
          </Reveal>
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
        colors={colors}
        styles={styles}
      />

      <DeleteConfirmModal
        visible={confirmOpen}
        circleName={circle.name}
        deleting={deleting}
        onConfirm={handleDelete}
        onCancel={() => !deleting && setConfirmOpen(false)}
        colors={colors}
        styles={styles}
      />
    </View>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack, colors, styles }) {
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

function DeleteConfirmModal({ visible, circleName, deleting, onConfirm, onCancel, colors, styles }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.confirmBackdrop}>
        <View style={[styles.confirmCard, { marginBottom: insets.bottom }]}>
          <View style={styles.confirmIcon}>
            <Feather name="trash-2" size={24} color={colors.red} />
          </View>
          <Text style={styles.confirmTitle}>Delete this circle?</Text>
          <Text style={styles.confirmBody}>
            <Text style={styles.confirmBodyStrong}>{circleName}</Text> will be removed from every
            member's lists, chats, and dashboard. This can't be undone (records are kept internally).
          </Text>

          <Pressable
            onPress={onConfirm}
            disabled={deleting}
            style={({ pressed }) => [styles.confirmDelete, pressed && { opacity: 0.9 }]}
          >
            {deleting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.confirmDeleteText}>Delete circle</Text>
            )}
          </Pressable>
          <Pressable onPress={onCancel} disabled={deleting} style={styles.confirmCancel}>
            <Text style={styles.confirmCancelText}>Keep circle</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function DayPickerModal({ visible, currentDay, onSelect, onDismiss, colors, styles }) {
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
                  pressed && { backgroundColor: colors.elev },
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
                  <Feather name="check" size={18} color={colors.posText} />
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

const makeStyles = (colors) => StyleSheet.create({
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
    borderWidth: colors.hairline, borderColor: colors.borderS,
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
    fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.blue,
  },
  payoutHint: {
    marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.posText,
  },

  textInput: {
    height: 50, paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink,
  },

  selectButton: {
    height: 50, paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  selectButtonText: {
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink,
  },

  /* Frequency picker (forming only) — mirrors the create flow's cadence control */
  freqRow: {
    height: 50, paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  freqItem: {
    flex: 1, paddingVertical: 9, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  freqItemSelected: { backgroundColor: colors.amber },
  freqText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },
  freqTextSelected: { color: colors.onGreen }, // dark text on bright amber
  freqHint: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink3 },
  freqHintError: { color: colors.red },
  customCard: {
    marginTop: 10, padding: 12, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  customLabelText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  customInputBox: {
    minWidth: 64, height: 40, borderRadius: 10,
    borderWidth: 1, borderColor: colors.borderS, backgroundColor: colors.bg,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10,
  },
  customInput: {
    fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink,
    textAlign: 'center', minWidth: 40, padding: 0,
  },

  toggleCard: {
    padding: 14, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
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
    backgroundColor: colors.elev,
    borderWidth: colors.hairline, borderColor: colors.borderS,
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
    borderWidth: colors.hairline, borderColor: 'rgba(51, 157, 255, 0.25)',
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  infoBannerText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink, lineHeight: 16,
  },
  infoBannerStrong: { fontFamily: fonts.bodyBold },

  /* danger zone */
  dangerCard: {
    padding: 16, borderRadius: 14,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
  },
  dangerTextWrap: { marginBottom: 14 },
  dangerTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  dangerSub: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17 },
  deleteBtn: {
    height: 46, borderRadius: 12,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  deleteBtnDisabled: {
    backgroundColor: colors.elev,
    borderColor: colors.borderS,
  },
  deleteBtnText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.red },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  ctaButton: {
    height: 54, borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaButtonDisabled: {
    backgroundColor: colors.elev,
  },
  ctaButtonText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
  ctaButtonTextDisabled: { color: colors.ink3 },

  /* delete confirm modal */
  confirmBackdrop: {
    flex: 1, backgroundColor: 'rgba(10,12,11,0.55)',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28,
  },
  confirmCard: {
    width: '100%', maxWidth: 360, borderRadius: 22, padding: 22,
    backgroundColor: colors.surface, alignItems: 'center',
  },
  confirmIcon: {
    width: 56, height: 56, borderRadius: 28, marginBottom: 14,
    backgroundColor: colors.redSub,
    alignItems: 'center', justifyContent: 'center',
  },
  confirmTitle: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink, marginBottom: 8 },
  confirmBody: {
    fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink2,
    textAlign: 'center', lineHeight: 20, marginBottom: 20,
  },
  confirmBodyStrong: { fontFamily: fonts.bodyBold, color: colors.ink },
  confirmDelete: {
    width: '100%', height: 50, borderRadius: 14,
    backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center',
  },
  confirmDeleteText: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#fff' },
  confirmCancel: { width: '100%', height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  confirmCancelText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },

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
    backgroundColor: colors.borderS,
    marginBottom: 12,
  },
  modalTitle: {
    fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink,
    marginBottom: 8,
  },
  dayList: {
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    overflow: 'hidden',
    marginTop: 4,
  },
  dayRow: {
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  dayRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  dayText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  dayTextSelected: { fontFamily: fonts.bodyBold, color: colors.posText },
});
