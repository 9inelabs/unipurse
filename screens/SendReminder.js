import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput,
  ActivityIndicator, Alert, Image, Modal, Animated, Easing,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

const MSG_MAX = 160;

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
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
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function dueLabel(dueDate) {
  if (!dueDate) return { text: 'PENDING', tone: 'pending' };
  const due = new Date(dueDate); due.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - due) / 86400000);
  if (diff > 0) return { text: 'LATE', tone: 'late' };
  return { text: 'PENDING', tone: 'pending' };
}

export default function SendReminder({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [circle, setCircle] = useState(null);
  const [unpaid, setUnpaid] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState({ visible: false, count: 0 });

  const load = useCallback(async () => {
    if (!circleId) { setLoading(false); return; }
    try {
      const { data: c } = await supabase
        .from('circles').select('*').eq('id', circleId).single();
      setCircle(c);
      const round = c?.current_round || 1;

      const { data: memberRows } = await supabase
        .from('circle_members')
        .select('id, user_id, status')
        .eq('circle_id', circleId);
      const active = (memberRows || []).filter((m) => m.status !== 'removed');

      const { data: paidRows } = await supabase
        .from('contributions')
        .select('member_id')
        .eq('circle_id', circleId)
        .eq('round_number', round)
        .eq('status', 'paid');
      const paidMemberIds = new Set((paidRows || []).map((r) => r.member_id));

      const unpaidMembers = active.filter((m) => !paidMemberIds.has(m.id));
      const userIds = unpaidMembers.map((m) => m.user_id).filter(Boolean);

      const profById = new Map();
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, profile_photo_url')
          .in('id', userIds);
        (profs || []).forEach((p) => profById.set(p.id, p));
      }

      const list = unpaidMembers.map((m) => {
        const p = profById.get(m.user_id);
        return {
          userId: m.user_id,
          name: `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || 'Member',
          photo: p?.profile_photo_url || null,
          dueDate: c?.next_contribution_date || null,
        };
      });

      setUnpaid(list);
      setSelected(new Set(list.map((x) => x.userId)));

      const amt = Number(c?.contribution_amount || 0).toLocaleString('en-NG');
      setMessage(
        `Hi {name}, your UniPurse contribution of ₦${amt} for ${c?.name || 'the circle'} is due. Please fund your account.`
      );
    } catch (e) {
      console.error('[SendReminder] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useEffect(() => { load(); }, [load]);

  const allSelected = unpaid.length > 0 && selected.size === unpaid.length;

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(unpaid.map((x) => x.userId)));
  };
  const toggleOne = (userId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId); else next.add(userId);
      return next;
    });
  };

  const send = async () => {
    if (selected.size === 0 || sending) return;
    setSending(true);
    try {
      const ids = [...selected];
      const { data, error } = await supabase.rpc('send_circle_reminder', {
        p_circle_id: circleId,
        p_message: message.trim() || null,
        p_user_ids: ids,
      });
      if (error) throw error;
      setSuccess({ visible: true, count: data ?? ids.length });
    } catch (e) {
      Alert.alert('Could not send', e.message || 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header onBack={() => navigation.goBack()} />
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {unpaid.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Feather name="check-circle" size={28} color="#1a7a4f" />
            <Text style={styles.emptyText}>Everyone has paid this round. Nothing to remind.</Text>
          </View>
        ) : (
          <>
            <Text style={styles.sectionLabel}>SEND TO</Text>

            <Pressable
              onPress={toggleAll}
              style={[styles.row, styles.rowAll, allSelected && styles.rowSelected]}
            >
              <Check checked={allSelected} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>All unpaid members</Text>
                <Text style={styles.rowSub}>
                  {unpaid.length} member{unpaid.length === 1 ? '' : 's'} haven't paid Round {circle?.current_round || 1}
                </Text>
              </View>
            </Pressable>

            {unpaid.map((m) => {
              const checked = selected.has(m.userId);
              const due = dueLabel(m.dueDate);
              const palette = colorForUser(m.userId);
              return (
                <Pressable
                  key={m.userId}
                  onPress={() => toggleOne(m.userId)}
                  style={[styles.row, checked && styles.rowSelected]}
                >
                  <Check checked={checked} />
                  {m.photo ? (
                    <Image source={{ uri: m.photo }} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
                      <Text style={[styles.avatarText, { color: palette.text }]}>{getInitials(m.name)}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{m.name}</Text>
                    <Text style={styles.rowSub}>
                      {due.tone === 'late' ? 'Overdue' : 'Due soon'}
                    </Text>
                  </View>
                  <View style={[
                    styles.statusTag,
                    due.tone === 'late' ? styles.statusLate : styles.statusPending,
                  ]}>
                    <Text style={[
                      styles.statusTagText,
                      due.tone === 'late' ? { color: '#dc2626' } : { color: '#b45309' },
                    ]}>{due.text}</Text>
                  </View>
                </Pressable>
              );
            })}

            <View style={styles.msgHeader}>
              <Text style={styles.sectionLabel}>MESSAGE</Text>
              <Text style={styles.counter}>{message.length} / {MSG_MAX}</Text>
            </View>
            <TextInput
              style={styles.msgInput}
              value={message}
              onChangeText={(t) => setMessage(t.slice(0, MSG_MAX))}
              placeholder="Type a reminder message. Use {name} to personalise."
              placeholderTextColor={colors.ink3}
              multiline
              maxLength={MSG_MAX}
            />
            <Text style={styles.hint}>Tip: {'{name}'} is replaced with each member's name.</Text>

            <Text style={[styles.sectionLabel, { marginTop: 18 }]}>DELIVERY CHANNELS</Text>
            <View style={styles.channelRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.channelTitle}>In-app push</Text>
                <Text style={styles.channelSub}>Free · always sent</Text>
              </View>
              <View style={styles.toggleOn}>
                <View style={styles.toggleKnob} />
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {unpaid.length > 0 && (
        <View style={[styles.ctaBar, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <Pressable
            onPress={send}
            disabled={selected.size === 0 || sending}
            style={({ pressed }) => [
              styles.ctaBtn,
              (selected.size === 0 || sending) && { opacity: 0.5 },
              pressed && selected.size > 0 && { opacity: 0.9 },
            ]}
          >
            {sending ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <>
                <Feather name="bell" size={16} color={colors.ink} />
                <Text style={styles.ctaText}>
                  Send reminder to {selected.size} member{selected.size === 1 ? '' : 's'}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      <ReminderSentOverlay
        visible={success.visible}
        count={success.count}
        circleName={circle?.name}
        onDone={() => {
          setSuccess({ visible: false, count: 0 });
          navigation.goBack();
        }}
      />
    </SafeAreaView>
  );
}

/* ───────────── premium success overlay ───────────── */

function ReminderSentOverlay({ visible, count, circleName, onDone }) {
  const backdrop = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.9)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      backdrop.setValue(0);
      cardScale.setValue(0.9);
      cardOpacity.setValue(0);
      checkScale.setValue(0);
      ring1.setValue(0);
      ring2.setValue(0);

      Animated.parallel([
        Animated.timing(backdrop, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(60),
          Animated.parallel([
            Animated.spring(cardScale, { toValue: 1, friction: 7, tension: 70, useNativeDriver: true }),
            Animated.timing(cardOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
          ]),
        ]),
        Animated.sequence([
          Animated.delay(180),
          Animated.spring(checkScale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
        ]),
        // soft expanding rings behind the check
        Animated.sequence([
          Animated.delay(220),
          Animated.loop(
            Animated.stagger(700, [
              Animated.timing(ring1, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true }),
              Animated.timing(ring2, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true }),
            ])
          ),
        ]),
      ]).start();
    }
  }, [visible]);

  const ringStyle = (val) => ({
    opacity: val.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.35, 0] }),
    transform: [{ scale: val.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.4] }) }],
  });

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onDone}>
      <Animated.View style={[styles.overlayBackdrop, { opacity: backdrop }]}>
        <Animated.View
          style={[
            styles.overlayCard,
            { opacity: cardOpacity, transform: [{ scale: cardScale }] },
          ]}
        >
          {/* check with rings */}
          <View style={styles.checkZone}>
            <Animated.View style={[styles.ring, ringStyle(ring1)]} />
            <Animated.View style={[styles.ring, ringStyle(ring2)]} />
            <View style={styles.checkOuter}>
              <Animated.View style={[styles.checkInner, { transform: [{ scale: checkScale }] }]}>
                <Feather name="check" size={34} color="#fff" />
              </Animated.View>
            </View>
          </View>

          <Text style={styles.overlayTitle}>Reminder sent</Text>
          <Text style={styles.overlayBody}>
            We've nudged{' '}
            <Text style={styles.overlayBodyBold}>
              {count} member{count === 1 ? '' : 's'}
            </Text>
            {circleName ? <> in {circleName}</> : null}. They'll see it in their notifications right away.
          </Text>

          <View style={styles.overlayPill}>
            <Feather name="bell" size={12} color="#1a7a4f" />
            <Text style={styles.overlayPillText}>Delivered via in-app push</Text>
          </View>

          <Pressable
            onPress={onDone}
            style={({ pressed }) => [styles.overlayBtn, pressed && { opacity: 0.9 }]}
          >
            <Text style={styles.overlayBtnText}>Done</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function Header({ onBack }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.hBtn}>
        <Feather name="chevron-left" size={18} color={colors.ink} />
      </Pressable>
      <Text style={styles.hTitle}>Send reminder</Text>
      <View style={styles.hBtn} />
    </View>
  );
}

function Check({ checked }) {
  return (
    <View style={[styles.check, checked && styles.checkOn]}>
      {checked && <Feather name="check" size={13} color="#fff" />}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 },
  hBtn: { width: 35, height: 35, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.borderS, alignItems: 'center', justifyContent: 'center' },
  hTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink },

  content: { paddingHorizontal: 20, paddingTop: 4 },

  emptyWrap: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', paddingHorizontal: 30, lineHeight: 19 },

  sectionLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3, letterSpacing: 0.6, marginBottom: 10, marginTop: 4 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 12, borderRadius: 14, marginBottom: 8,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.borderS,
  },
  rowAll: {},
  rowSelected: { backgroundColor: 'rgba(116,255,94,0.08)', borderColor: 'rgba(116,255,94,0.30)' },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  rowSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },

  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  checkOn: { backgroundColor: '#22c55e', borderColor: '#22c55e' },

  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 12 },

  statusTag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  statusPending: { backgroundColor: '#fff3d6' },
  statusLate: { backgroundColor: 'rgba(220,38,38,0.10)' },
  statusTagText: { fontFamily: fonts.bodyBold, fontSize: 9, letterSpacing: 0.5 },

  msgHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  counter: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  msgInput: {
    minHeight: 92, borderRadius: 14, padding: 14, textAlignVertical: 'top',
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.borderS,
    fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, lineHeight: 20,
  },
  hint: { marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },

  channelRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 14,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.borderS,
  },
  channelTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  channelSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },
  toggleOn: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#22c55e', padding: 3, alignItems: 'flex-end', justifyContent: 'center' },
  toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },

  ctaBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.bg, borderTopWidth: 0.5, borderTopColor: colors.borderS },
  ctaBtn: { height: 54, borderRadius: 16, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },

  /* success overlay */
  overlayBackdrop: { flex: 1, backgroundColor: 'rgba(10,12,11,0.55)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  overlayCard: {
    width: '100%', maxWidth: 360, borderRadius: 26, paddingTop: 30, paddingBottom: 20, paddingHorizontal: 24,
    backgroundColor: colors.surface, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 18 }, shadowOpacity: 0.28, shadowRadius: 36, elevation: 16,
  },
  checkZone: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  ring: { position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: '#74ff5e' },
  checkOuter: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(116,255,94,0.18)', alignItems: 'center', justifyContent: 'center' },
  checkInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#1fbf75', alignItems: 'center', justifyContent: 'center', shadowColor: '#1fbf75', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6 },

  overlayTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, marginBottom: 8 },
  overlayBody: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2, textAlign: 'center', lineHeight: 21, marginBottom: 16 },
  overlayBodyBold: { fontFamily: fonts.bodyBold, color: colors.ink },

  overlayPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(116,255,94,0.12)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, marginBottom: 22 },
  overlayPillText: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: '#1a7a4f', letterSpacing: 0.3 },

  overlayBtn: { width: '100%', height: 52, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  overlayBtnText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
});