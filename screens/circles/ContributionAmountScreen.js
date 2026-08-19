import { useMemo, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';

import WizardHeader from '../../components/WizardHeader';
import PrimaryButton from '../../components/PrimaryButton';
import Reveal from '../../components/Reveal';
import { useNewCircle, formatNaira } from './NewCircleContext';
import {
  CADENCES,
  DAY_LABELS,
  QUICK_AMOUNTS,
  REMINDER_OPTIONS,
} from './constants';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/fonts';

function formatStartDate(d) {
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// Presets write a concrete interval_days; Custom is driven by the numeric input.
const PRESET_INTERVAL = { weekly: 7, monthly: 30 };

export default function ContributionAmountScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { draft, update, calc } = useNewCircle();
  const [editingAmount, setEditingAmount] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const amountDisplay = useMemo(
    () => draft.contributionAmount.toLocaleString('en-NG'),
    [draft.contributionAmount]
  );

  // Cadence selection — presets set both cadence + interval_days; Custom sets
  // cadence and lets the numeric input drive interval_days.
  const onCadence = (key) => {
    if (key === 'custom') update({ cadence: 'custom' });
    else update({ cadence: key, interval_days: PRESET_INTERVAL[key] });
  };

  const isCustom = draft.cadence === 'custom';
  const intervalNum = Number(draft.interval_days);
  const customValid = !isCustom || (Number.isInteger(intervalNum) && intervalNum >= 1 && intervalNum <= 90);

  const setMembers = (delta) => {
    const next = Math.min(50, Math.max(2, draft.maxMembers + delta));
    update({ maxMembers: next });
  };

  // Date picker change handler. Behavior differs by platform:
  //   Android: dialog dismisses itself; apply value only if user tapped OK.
  //   iOS:     spinner stays open inside our Modal; we update on each change.
  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
      if (event.type === 'set' && selectedDate) {
        update({ startDate: selectedDate });
      }
    } else if (selectedDate) {
      update({ startDate: selectedDate });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerWrap}>
        <WizardHeader title="New Circle" step={2} totalSteps={4} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Big amount display */}
        <Reveal index={0}>
          <View style={styles.amountBlock}>
            <Text style={styles.amountLabel}>CONTRIBUTION PER MEMBER</Text>
            <TouchableOpacity
              onPress={() => setEditingAmount(true)}
              activeOpacity={0.8}
              style={styles.amountRow}
            >
              <Text style={styles.amountCurrency}>₦</Text>
              {editingAmount ? (
                <TextInput
                  autoFocus
                  keyboardType="number-pad"
                  value={String(draft.contributionAmount)}
                  onChangeText={(t) =>
                    update({ contributionAmount: Number(t.replace(/[^0-9]/g, '')) || 0 })
                  }
                  onBlur={() => setEditingAmount(false)}
                  style={styles.amountInput}
                />
              ) : (
                <Text style={styles.amountValue}>{amountDisplay}</Text>
              )}
            </TouchableOpacity>

            {/* Quick-pick chips */}
            <View style={styles.chipRow}>
              {QUICK_AMOUNTS.map((amt) => {
                const selected = amt === draft.contributionAmount;
                return (
                  <TouchableOpacity
                    key={amt}
                    onPress={() => update({ contributionAmount: amt })}
                    activeOpacity={0.8}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {formatNaira(amt)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Reveal>

        {/* Cadence segmented control */}
        <Reveal index={1}>
          <View style={styles.cadenceRow}>
            {CADENCES.map((c) => {
              const selected = c.key === draft.cadence;
              return (
                <TouchableOpacity
                  key={c.key}
                  onPress={() => onCadence(c.key)}
                  activeOpacity={0.8}
                  style={[styles.cadenceItem, selected && styles.cadenceItemSelected]}
                >
                  <Text style={[styles.cadenceText, selected && styles.cadenceTextSelected]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Reveal>

        {/* Custom interval — shown only when "Custom" is selected */}
        {isCustom && (
          <Reveal index={2}>
            <View style={styles.intervalCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.membersTitle}>Repeat every (days)</Text>
                <Text style={[styles.membersHelp, !customValid && { color: colors.red }]}>
                  {customValid ? 'Between 1 and 90 days' : 'Enter a whole number from 1 to 90'}
                </Text>
              </View>
              <View style={styles.intervalInputBox}>
                <TextInput
                  style={styles.intervalInput}
                  value={draft.interval_days != null ? String(draft.interval_days) : ''}
                  onChangeText={(t) => {
                    const digits = t.replace(/[^0-9]/g, '');
                    update({ interval_days: digits === '' ? '' : parseInt(digits, 10) });
                  }}
                  keyboardType="number-pad"
                  maxLength={2}
                  placeholder="5"
                  placeholderTextColor={colors.ink3}
                />
              </View>
            </View>
          </Reveal>
        )}

        {/* Disbursement preference */}
        <Reveal index={3}>
          <Text style={styles.disburseLabel}>Disbursement</Text>
          <View style={styles.cadenceRow}>
            {[
              { value: false, label: 'Manual' },
              { value: true, label: 'Automatic' },
            ].map((opt) => {
              const selected = !!draft.auto_disburse === opt.value;
              return (
                <TouchableOpacity
                  key={String(opt.value)}
                  onPress={() => update({ auto_disburse: opt.value })}
                  activeOpacity={0.8}
                  style={[styles.cadenceItem, selected && styles.disburseItemSelected]}
                >
                  <Text style={[styles.cadenceText, selected && styles.disburseTextSelected]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.disburseHelp}>
            {draft.auto_disburse
              ? 'Payouts are sent to the next member automatically on each payout date.'
              : "You'll get a reminder to release each payout yourself."}
          </Text>
        </Reveal>

        {/* Maximum members */}
        <Reveal index={4}>
          <View style={styles.membersCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.membersTitle}>Maximum members</Text>
              <Text style={styles.membersHelp}>You can invite more after creation</Text>
            </View>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => setMembers(-1)}
                activeOpacity={0.7}
                hitSlop={6}
                style={[styles.stepperBtn, { backgroundColor: colors.surface }]}
                accessibilityLabel="Decrease members"
              >
                <Feather name="minus" size={14} color={colors.ink} />
              </TouchableOpacity>
              <Text style={styles.stepperValue}>{draft.maxMembers}</Text>
              <TouchableOpacity
                onPress={() => setMembers(1)}
                activeOpacity={0.7}
                hitSlop={6}
                style={[styles.stepperBtn, { backgroundColor: colors.green }]}
                accessibilityLabel="Increase members"
              >
                <Feather name="plus" size={14} color={colors.onGreen} />
              </TouchableOpacity>
            </View>
          </View>
        </Reveal>

        {/* Live Calculation card */}
        <Reveal index={5}>
          <LiveCalcCard
            colors={colors}
            isDark={isDark}
            contributionAmount={draft.contributionAmount}
            insuranceCut={calc.insuranceCut}
            debitPerMember={calc.debitPerMember}
            poolPerRound={calc.poolPerRound}
            serviceFee={calc.serviceFee}
            netPayout={calc.netPayout}
          />
        </Reveal>

        {/* Start Date — taps open the date picker overlay */}
        <Reveal index={6}>
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Start Date</Text>
            <TouchableOpacity
              onPress={() => setShowDatePicker(true)}
              activeOpacity={0.8}
              style={styles.dateField}
            >
              <Text style={styles.dateText}>{formatStartDate(draft.startDate)}</Text>
              <Feather name="calendar" size={18} color={colors.ink2} />
            </TouchableOpacity>
          </View>
        </Reveal>

        {/* Payout Day */}
        <Reveal index={7}>
          <DayPicker
            label="Payout Day"
            selected={draft.payoutDay}
            onSelect={(d) => update({ payoutDay: d })}
            colors={colors}
            styles={styles}
          />
        </Reveal>

        {/* Reminders */}
        <Reveal index={8}>
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Send Reminders</Text>
            <View style={styles.reminderRow}>
              {REMINDER_OPTIONS.map((r) => {
                const selected = draft.reminderOffset === r.key;
                return (
                  <TouchableOpacity
                    key={r.key}
                    onPress={() => update({ reminderOffset: r.key })}
                    activeOpacity={0.8}
                    style={[
                      styles.reminderChip,
                      selected && styles.reminderChipSelected,
                    ]}
                  >
                    <Text style={[styles.reminderText, selected && styles.reminderTextSelected]}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Reveal>

        {/* Continue */}
        <Reveal index={9}>
          <View style={styles.cta}>
            <PrimaryButton
              label="Continue"
              onPress={() => navigation.navigate('ProtectionPolicy')}
              disabled={draft.contributionAmount <= 0 || !customValid}
            />
          </View>
        </Reveal>
      </ScrollView>

      {/* Date picker overlay — Android shows native dialog; iOS gets our Modal */}
      {showDatePicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={draft.startDate}
          mode="date"
          display="default"
          minimumDate={new Date()}
          onChange={handleDateChange}
        />
      )}

      {Platform.OS === 'ios' && (
        <Modal
          visible={showDatePicker}
          transparent
          animationType="slide"
          onRequestClose={() => setShowDatePicker(false)}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowDatePicker(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                <Text style={styles.modalDoneText}>Done</Text>
              </TouchableOpacity>
            </View>
            <DateTimePicker
              value={draft.startDate}
              mode="date"
              display="spinner"
              minimumDate={new Date()}
              onChange={handleDateChange}
              themeVariant="light"
            />
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

/* --------------------------------------------------------------------- */
/* Subcomponents                                                          */
/* --------------------------------------------------------------------- */

function DayPicker({ label, selected, onSelect, colors, styles }) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.dayRow}>
        {DAY_LABELS.map((day) => {
          const isSelected = day.index === selected;
          return (
            <TouchableOpacity
              key={`${label}-${day.index}`}
              onPress={() => onSelect(day.index)}
              activeOpacity={0.8}
              style={[styles.dayBox, isSelected && styles.dayBoxSelected]}
            >
              <Text style={[styles.dayText, isSelected && styles.dayTextSelected]}>
                {day.short}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function LiveCalcCard({
  colors,
  isDark,
  contributionAmount,
  insuranceCut,
  debitPerMember,
  poolPerRound,
  serviceFee,
  netPayout,
}) {
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <LinearGradient
      colors={isDark ? ['#15231a', colors.surface] : ['rgba(255,255,255,0)', colors.greenSub]}
      locations={[0.066, 0.871]}
      start={{ x: 1, y: 0.2 }}
      end={{ x: 0, y: 1 }}
      style={styles.calcCard}
    >
      <View style={styles.calcHeader}>
        <View style={styles.calcHeaderLeft}>
          <View style={styles.calcIcon}>
            <Feather name="zap" size={16} color={colors.greenD} />
          </View>
          <Text style={styles.calcTitle}>Live Calculation</Text>
        </View>
        <View style={styles.calcBadge}>
          <Text style={styles.calcBadgeText}>UPDATES LIVE</Text>
        </View>
      </View>

      <View style={{ marginTop: 5 }}>
        <CalcRow colors={colors} styles={styles} label="Contribution per member" value={formatNaira(contributionAmount)} />
        <CalcRow
          colors={colors}
          styles={styles}
          label="Insurance pool (10%)"
          value={formatNaira(insuranceCut, { negative: true })}
        />
        <CalcRow colors={colors} styles={styles} label="Actual contribution per member" value={formatNaira(debitPerMember)} />
        <CalcRow colors={colors} styles={styles} label="Total pool per round" value={formatNaira(poolPerRound)} />
        <CalcRow
          colors={colors}
          styles={styles}
          label="Service fee on payout (2%)"
          value={formatNaira(serviceFee, { negative: true })}
          dashed
        />
        <View style={styles.calcTotalRow}>
          <Text style={styles.calcTotalLabel}>Net payout per member</Text>
          <Text style={styles.calcTotalValue}>{formatNaira(netPayout)}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function CalcRow({ label, value, dashed = false, styles }) {
  return (
    <View style={[styles.calcRow, dashed && styles.calcRowDashed]}>
      <Text style={styles.calcRowLabel}>{label}</Text>
      <Text style={styles.calcRowValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  headerWrap: { paddingHorizontal: 20, paddingTop: 8 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 28 },

  /* Amount */
  amountBlock: { alignItems: 'center', width: '100%' },
  amountLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink3,
    letterSpacing: 0.5,
  },
  amountRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  amountCurrency: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink3,
    marginRight: 2,
  },
  amountValue: {
    fontFamily: fonts.heading,
    fontSize: 40,
    color: colors.ink,
  },
  amountInput: {
    fontFamily: fonts.heading,
    fontSize: 40,
    color: colors.ink,
    minWidth: 100,
    padding: 0,
  },

  /* Chips */
  chipRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  chip: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 24,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: colors.greenSub,
    borderColor: colors.green,
  },
  chipText: {
    fontFamily: fonts.monoRegular,
    fontSize: 12,
    color: colors.ink2,
  },
  chipTextSelected: { color: colors.greenD },

  /* Cadence */
  cadenceRow: {
    marginTop: 10,
    height: 57,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cadenceItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cadenceItemSelected: { backgroundColor: colors.green },
  cadenceText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink2,
  },
  cadenceTextSelected: { color: colors.onGreen },

  /* Custom interval */
  intervalCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  intervalInputBox: {
    minWidth: 64,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderS,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  intervalInput: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
    textAlign: 'center',
    minWidth: 40,
    padding: 0,
  },

  /* Disbursement */
  disburseLabel: {
    marginTop: 14,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.ink2,
  },
  // Amber selected pill so the choice is clearly visible (distinct from the green cadence picker).
  disburseItemSelected: { backgroundColor: colors.amber },
  disburseTextSelected: { color: colors.onGreen }, // dark text on bright amber
  disburseHelp: {
    marginTop: 8,
    paddingHorizontal: 2,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.blueD, // info note → blue
    lineHeight: 16,
  },

  /* Members */
  membersCard: {
    marginTop: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  membersTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
  },
  membersHelp: {
    marginTop: 2,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 31,
    backgroundColor: colors.elev,
  },
  stepperBtn: {
    width: 25,
    height: 25,
    borderRadius: 12.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    fontFamily: fonts.bodyMedium,
    fontSize: 20,
    color: colors.ink,
    minWidth: 30,
    textAlign: 'center',
  },

  /* Live calc card */
  calcCard: {
    marginTop: 10,
    padding: 15,
    borderRadius: 30,
    borderWidth: colors.hairline,
    borderColor: colors.greenD,
  },
  calcHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calcHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  calcIcon: {
    width: 35,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
  },
  calcBadge: {
    height: 27,
    paddingHorizontal: 10,
    borderRadius: 37,
    backgroundColor: colors.greenSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcBadgeText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: colors.greenD,
  },
  calcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  calcRowDashed: {
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.ink3,
    borderStyle: 'dashed',
  },
  calcRowLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink2,
  },
  calcRowValue: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.ink,
  },
  calcTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  calcTotalLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: colors.ink,
  },
  calcTotalValue: {
    fontFamily: fonts.monoBold,
    fontSize: 16,
    color: colors.greenD,
  },

  /* Generic field blocks */
  fieldBlock: { marginTop: 10 },
  fieldLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
    marginBottom: 5,
  },

  /* Date — row layout so the calendar icon sits on the right */
  dateField: {
    height: 57,
    paddingHorizontal: 15,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.ink,
  },

  /* Day picker */
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  dayBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBoxSelected: { backgroundColor: colors.green },
  dayText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.ink,
  },
  dayTextSelected: { color: colors.onGreen },

  /* Reminders */
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  reminderChip: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  reminderChipSelected: { backgroundColor: colors.green },
  reminderText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink2,
  },
  reminderTextSelected: { color: colors.onGreen },

  cta: { marginTop: 28 },

  /* Date picker modal (iOS) */
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  modalSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.border,
  },
  modalDoneText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.greenD,
  },
});
