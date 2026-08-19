import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Image, ScrollView, Alert,
} from 'react-native';
import {
  SafeAreaView, useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

/* ───────────────────────────── helpers ───────────────────────────── */

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join('');
}

const AVATAR_PALETTE = [
  { bg: '#fcd34d', text: '#854d0e' },
  { bg: '#0d9488', text: '#fff' },
  { bg: '#22c55e', text: '#fff' },
  { bg: '#bfe0ff', text: '#1568cc' },
  { bg: '#fbcfe8', text: '#be185d' },
  { bg: '#fb7185', text: '#fff' },
];
function colorForUser(userId) {
  if (!userId) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function formatPayoutDate(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function AssignPayoutOrder({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [circle, setCircle] = useState(null);
  const [lockedSlots, setLockedSlots] = useState([]);
  const [draggableSlots, setDraggableSlots] = useState([]);
  const [unassignedMembers, setUnassignedMembers] = useState([]);
  const [originalSlotMap, setOriginalSlotMap] = useState(new Map());

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      const [circleRes, membersRes] = await Promise.all([
        supabase.from('circles').select('*').eq('id', circleId).single(),
        supabase.from('circle_members')
          .select('id, user_id, role, slot_number, joined_at, status')
          .eq('circle_id', circleId),
      ]);
      if (circleRes.error) throw circleRes.error;
      if (membersRes.error) throw membersRes.error;

      const circleRow = circleRes.data;
      const activeMembers = (membersRes.data || []).filter(m => m.status !== 'removed');

      const userIds = activeMembers.map(m => m.user_id).filter(Boolean);
      let profilesById = new Map();
      if (userIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, profile_photo_url')
          .in('id', userIds);
        (profileRows || []).forEach(p => profilesById.set(p.id, p));
      }

      const { data: payoutRows } = await supabase
        .from('payouts').select('*').eq('circle_id', circleId);
      const payoutsByMember = new Map();
      (payoutRows || []).forEach(p => {
        const date = p.paid_at || p.created_at || p.disbursed_at;
        payoutsByMember.set(p.recipient_member_id, { ...p, date });
      });

      const memberLimit = circleRow.member_limit || 0;

      const slotMap = new Map();
      const unassigned = [];
      activeMembers.forEach(m => {
        const withProfile = { ...m, profile: profilesById.get(m.user_id) || null };
        if (m.slot_number != null && m.slot_number >= 1 && m.slot_number <= memberLimit) {
          slotMap.set(m.slot_number, withProfile);
        } else {
          unassigned.push(withProfile);
        }
      });

      const isCompleted = circleRow.status === 'completed';
      const isForming = circleRow.status === 'forming';
      const currentRound = circleRow.current_round || 1;

      const allSlots = [];
      for (let i = 1; i <= memberLimit; i++) {
        const member = slotMap.get(i) || null;
        let status;
        if (isCompleted) {
          status = member ? 'done' : 'empty';
        } else if (isForming) {
          status = member ? 'future' : 'empty';
        } else {
          if (i < currentRound) status = 'done';
          else if (i === currentRound) status = 'current';
          else status = member ? 'future' : 'empty';
        }
        allSlots.push({
          id: member ? `m-${member.id}` : `e-${i}`,
          slot_number: i,
          member,
          status,
          payout: member ? payoutsByMember.get(member.id) : null,
        });
      }

      const locked = allSlots.filter(s => s.status === 'done' || s.status === 'current');
      const draggable = allSlots.filter(s => s.status === 'future' || s.status === 'empty');

      const origMap = new Map();
      activeMembers.forEach(m => {
        if (m.slot_number != null) origMap.set(m.id, m.slot_number);
      });

      setCircle(circleRow);
      setLockedSlots(locked);
      setDraggableSlots(draggable);
      setUnassignedMembers(unassigned);
      setOriginalSlotMap(origMap);
    } catch (e) {
      console.error('[AssignPayoutOrder] load failed:', e);
      Alert.alert('Could not load', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    loadData();
  }, [loadData]));

  const staticSize = lockedSlots.length;

  const hasChanges = useMemo(() => {
    for (let i = 0; i < draggableSlots.length; i++) {
      const slot = draggableSlots[i];
      if (slot.member) {
        const newSlotNumber = staticSize + 1 + i;
        const oldSlotNumber = originalSlotMap.get(slot.member.id);
        if (newSlotNumber !== oldSlotNumber) return true;
      }
    }
    return false;
  }, [draggableSlots, originalSlotMap, staticSize]);

  const isCompleted = circle?.status === 'completed';
  const showRandomise = !isCompleted && draggableSlots.length > 1;
  const showSave = !isCompleted && draggableSlots.length > 0;
  const canAutoAssign =
    !isCompleted &&
    unassignedMembers.length > 0 &&
    draggableSlots.some(s => s.status === 'empty');

  /* handlers */
  const moveSlot = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draggableSlots.length) return;
    setDraggableSlots(prev => {
      const arr = [...prev];
      [arr[index], arr[targetIndex]] = [arr[targetIndex], arr[index]];
      return arr;
    });
  };

  const handleRandomise = () => {
    if (!showRandomise) return;
    setDraggableSlots(prev => shuffleArray(prev));
  };

  const handleAutoAssign = () => {
    if (!canAutoAssign) {
      Alert.alert(
        'Nothing to auto-assign',
        unassignedMembers.length === 0
          ? 'All active members already have a slot assigned.'
          : 'There are no empty slots available.'
      );
      return;
    }
    const queue = [...unassignedMembers];
    const newSlots = draggableSlots.map(slot => {
      if (slot.status === 'empty' && queue.length > 0) {
        const m = queue.shift();
        return { ...slot, id: `m-${m.id}`, member: m, status: 'future' };
      }
      return slot;
    });
    setDraggableSlots(newSlots);
    setUnassignedMembers(queue);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const updates = [];
      draggableSlots.forEach((slot, idx) => {
        if (slot.member) {
          const newSlot = staticSize + 1 + idx;
          const oldSlot = originalSlotMap.get(slot.member.id);
          if (newSlot !== oldSlot) {
            updates.push({ id: slot.member.id, slot: newSlot });
          }
        }
      });

      if (updates.length === 0) {
        setSaving(false);
        Alert.alert('No changes', 'Payout order hasn\'t changed.');
        return;
      }

      const ids = updates.map(u => u.id);
      const { error: clearErr } = await supabase
        .from('circle_members')
        .update({ slot_number: null })
        .in('id', ids);
      if (clearErr) throw clearErr;

      const results = await Promise.all(updates.map(u =>
        supabase.from('circle_members').update({ slot_number: u.slot }).eq('id', u.id)
      ));
      const firstErr = results.find(r => r.error);
      if (firstErr) throw firstErr.error;

      navigation.goBack();
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not save', e.message || 'Please try again.');
    }
  };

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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <Reveal index={0}>
        <Header
          onBack={() => navigation.goBack()}
          onRandomise={showRandomise ? handleRandomise : null}
          colors={colors}
          styles={styles}
        />
      </Reveal>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <Reveal index={1}>
          <InfoBanner status={circle.status} colors={colors} styles={styles} />
        </Reveal>

        {lockedSlots.length > 0 && (
          <Reveal index={2}>
            <View style={styles.lockedSection}>
              {lockedSlots.map(slot => (
                <LockedRow key={slot.id} slot={slot} colors={colors} styles={styles} />
              ))}
            </View>
          </Reveal>
        )}

        <Reveal index={3}>
          <View style={{ gap: 8 }}>
            {draggableSlots.map((item, idx) => (
              <ReorderRow
                key={item.id}
                item={item}
                slotNumber={staticSize + 1 + idx}
                isFirst={idx === 0}
                isLast={idx === draggableSlots.length - 1}
                onMoveUp={() => moveSlot(idx, -1)}
                onMoveDown={() => moveSlot(idx, 1)}
                colors={colors}
                styles={styles}
              />
            ))}
          </View>
        </Reveal>

        {canAutoAssign && (
          <Reveal index={4}>
            <Pressable
              onPress={handleAutoAssign}
              style={({ pressed }) => [styles.autoAssignBtn, pressed && { opacity: 0.85 }]}
            >
              <Feather name="shuffle" size={16} color={colors.ink} />
              <Text style={styles.autoAssignBtnText}>Auto-assign remaining slots</Text>
            </Pressable>
          </Reveal>
        )}

        {unassignedMembers.length > 0 && !canAutoAssign && (
          <Reveal index={4}>
            <Text style={styles.unassignedNote}>
              {unassignedMembers.length} unassigned member{unassignedMembers.length === 1 ? '' : 's'} waiting for an open slot
            </Text>
          </Reveal>
        )}
      </ScrollView>

      {showSave && (
        <View style={[styles.ctaBar, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <Pressable
            onPress={handleSave}
            disabled={!hasChanges || saving}
            style={({ pressed }) => [
              styles.saveBtn,
              (!hasChanges || saving) && styles.saveBtnDisabled,
              pressed && hasChanges && !saving && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving…' : hasChanges ? 'Save order' : 'No changes to save'}
            </Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack, onRandomise, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Payout order</Text>
      {onRandomise ? (
        <Pressable onPress={onRandomise} hitSlop={8}>
          <Text style={styles.randomiseLink}>Randomise all</Text>
        </Pressable>
      ) : (
        <View style={{ width: 36 }} />
      )}
    </View>
  );
}

function InfoBanner({ status, colors, styles }) {
  let content;
  if (status === 'completed') {
    content = 'This cycle is complete. The payout order is locked.';
  } else if (status === 'forming') {
    content = (
      <>
        Use the <Text style={styles.infoBannerBold}>arrows</Text> to reorder, or auto-assign and randomise to set the payout order.
      </>
    );
  } else {
    content = (
      <>
        Use the arrows to reorder. Changes apply{' '}
        <Text style={styles.infoBannerBold}>from the next unstarted round.</Text>
      </>
    );
  }
  return (
    <View style={styles.infoBanner}>
      <Feather name="info" size={14} color={colors.blue} />
      <Text style={styles.infoBannerText}>{content}</Text>
    </View>
  );
}

function LockedRow({ slot, colors, styles }) {
  const { member, status, slot_number, payout } = slot;
  const fullName = member
    ? `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() || 'Member'
    : 'Unassigned slot';
  const palette = member ? colorForUser(member.user_id) : null;

  let subtitle = '';
  if (status === 'done' && payout?.date) subtitle = `Paid out · ${formatPayoutDate(payout.date)}`;
  else if (status === 'done') subtitle = 'Paid out';
  else if (status === 'current') subtitle = 'Current round';

  return (
    <View style={[
      styles.row,
      status === 'done' && styles.rowDone,
      status === 'current' && styles.rowCurrent,
    ]}>
      <View style={styles.arrowStubGroup}>
        <Feather name="lock" size={13} color={colors.ink3} />
      </View>
      <SlotBadge number={slot_number} status={status} colors={colors} styles={styles} />
      {member ? (
        member.profile?.profile_photo_url ? (
          <Image source={{ uri: member.profile.profile_photo_url }} style={styles.avatarImg} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
            <Text style={[styles.avatarText, { color: palette.text }]}>{getInitials(fullName)}</Text>
          </View>
        )
      ) : (
        <View style={[styles.avatar, { backgroundColor: colors.elev }]}>
          <Text style={[styles.avatarText, { color: colors.ink3 }]}>?</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName} numberOfLines={1}>{fullName}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <StatusPill status={status} colors={colors} styles={styles} />
    </View>
  );
}

function ReorderRow({ item, slotNumber, isFirst, isLast, onMoveUp, onMoveDown, colors, styles }) {
  const { member, status } = item;
  const fullName = member
    ? `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() || 'Member'
    : 'Unassigned slot';
  const palette = member ? colorForUser(member.user_id) : null;
  const subtitle = status === 'empty' ? null : 'Use arrows to reorder';

  return (
    <View style={[styles.row, status === 'empty' && styles.rowEmpty]}>
      <View style={styles.arrowGroup}>
        <Pressable
          onPress={onMoveUp}
          disabled={isFirst}
          hitSlop={4}
          style={({ pressed }) => [
            styles.arrowBtn,
            isFirst && styles.arrowBtnDisabled,
            pressed && !isFirst && { opacity: 0.6 },
          ]}
        >
          <Feather name="chevron-up" size={16} color={isFirst ? colors.ink3 : colors.ink} />
        </Pressable>
        <Pressable
          onPress={onMoveDown}
          disabled={isLast}
          hitSlop={4}
          style={({ pressed }) => [
            styles.arrowBtn,
            isLast && styles.arrowBtnDisabled,
            pressed && !isLast && { opacity: 0.6 },
          ]}
        >
          <Feather name="chevron-down" size={16} color={isLast ? colors.ink3 : colors.ink} />
        </Pressable>
      </View>
      <SlotBadge number={slotNumber} status={status} colors={colors} styles={styles} />
      {member ? (
        member.profile?.profile_photo_url ? (
          <Image source={{ uri: member.profile.profile_photo_url }} style={styles.avatarImg} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
            <Text style={[styles.avatarText, { color: palette.text }]}>{getInitials(fullName)}</Text>
          </View>
        )
      ) : (
        <View style={[styles.avatar, { backgroundColor: colors.elev }]}>
          <Text style={[styles.avatarText, { color: colors.ink3 }]}>?</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName} numberOfLines={1}>{fullName}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {status === 'empty' && <StatusPill status="empty" colors={colors} styles={styles} />}
    </View>
  );
}

function SlotBadge({ number, status, colors, styles }) {
  const config = {
    done: { bg: colors.ink, text: colors.bg },
    current: { bg: colors.green, text: colors.onGreen },
    future: { bg: colors.ink, text: colors.bg },
    empty: { bg: colors.elev, text: colors.ink3 },
  }[status] || { bg: colors.ink, text: colors.bg };
  return (
    <View style={[styles.slotBadge, { backgroundColor: config.bg }]}>
      <Text style={[styles.slotBadgeText, { color: config.text }]}>
        {String(number).padStart(2, '0')}
      </Text>
    </View>
  );
}

function StatusPill({ status, colors, styles }) {
  const config = {
    done: { bg: colors.greenSub, text: colors.posText, label: 'DONE' },
    current: { bg: colors.green, text: colors.onGreen, label: 'CURRENT' },
    empty: { bg: colors.elev, text: colors.ink3, label: 'EMPTY' },
  }[status];
  if (!config) return null;
  return (
    <View style={[styles.statusPill, { backgroundColor: config.bg }]}>
      <Text style={[styles.statusPillText, { color: config.text }]}>{config.label}</Text>
    </View>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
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
  randomiseLink: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.posText },

  infoBanner: {
    padding: 12, borderRadius: 12, marginBottom: 14,
    backgroundColor: 'rgba(51, 157, 255, 0.08)',
    borderWidth: colors.hairline, borderColor: 'rgba(51, 157, 255, 0.25)',
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
  },
  infoBannerText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink, lineHeight: 16,
  },
  infoBannerBold: { fontFamily: fonts.bodyBold },

  lockedSection: { gap: 8, marginBottom: 8 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 10, paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  rowDone: { backgroundColor: colors.elev },
  rowCurrent: {
    backgroundColor: colors.greenSub,
    borderColor: colors.posText, borderWidth: 1,
  },
  rowEmpty: { borderStyle: 'dashed' },

  arrowGroup: {
    width: 28, alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  arrowBtn: {
    width: 28, height: 22, borderRadius: 6,
    backgroundColor: colors.elev,
    alignItems: 'center', justifyContent: 'center',
  },
  arrowBtnDisabled: { opacity: 0.4, backgroundColor: 'transparent' },
  arrowStubGroup: {
    width: 28, alignItems: 'center', justifyContent: 'center',
    opacity: 0.5,
  },

  slotBadge: {
    paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 8, minWidth: 30, alignItems: 'center',
  },
  slotBadgeText: { fontFamily: fonts.monoBold, fontSize: 11 },

  avatar: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 32, height: 32, borderRadius: 16 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 11 },

  rowName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  rowSubtitle: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink2,
  },

  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusPillText: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.5 },

  autoAssignBtn: {
    marginTop: 14, paddingVertical: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  autoAssignBtnText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },

  unassignedNote: {
    marginTop: 14, paddingHorizontal: 4,
    fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink2, textAlign: 'center',
  },

  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  saveBtn: {
    height: 54, borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  saveBtnDisabled: { backgroundColor: colors.greenSub },
  saveBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
});
