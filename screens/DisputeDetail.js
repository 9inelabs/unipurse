import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import BackButton from '../components/BackButton';
import { useToast } from '../components/Toast';
import {
  STEP_ORDER, stepState, statusLabel, statusTone, categoryLabel,
} from '../lib/disputes';
import Reveal from '../components/Reveal';

const STEP_META = {
  submitted:    { label: 'Submitted' },
  under_review: { label: 'Under review', desc: 'Our team is investigating your case.' },
  action_taken: { label: 'Action taken', desc: "We've taken action on your case." },
  resolved:     { label: 'Resolved',     desc: 'Your dispute has been resolved.' },
};

function friendlyError(e) {
  const msg = (e?.message || '').toString();
  if (msg.includes('ALREADY_ESCALATED')) return 'This dispute is already escalated.';
  if (msg.includes('ALREADY_RESOLVED')) return 'This dispute is already resolved.';
  if (msg.includes('NOT_AUTHENTICATED')) return 'Your session expired. Please sign in again.';
  if (msg.includes('NOT_FOUND')) return 'We could not find this dispute.';
  return msg || 'Something went wrong. Please try again.';
}

function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
}
function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function DisputeDetail({ navigation, route }) {
  const { disputeId, reference } = route?.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [dispute, setDispute] = useState(null);
  const [circleName, setCircleName] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState('');
  const [sending, setSending] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const idRef = useRef(disputeId || null);

  const load = useCallback(async () => {
    try {
      let q = supabase
        .from('disputes')
        .select('id, reference, category, circle_id, description, status, resolution, escalated, created_at, updated_at')
        .limit(1);
      q = disputeId ? q.eq('id', disputeId) : q.eq('reference', reference);
      const { data, error } = await q.maybeSingle();
      if (error) throw error;
      setDispute(data || null);
      idRef.current = data?.id || null;

      if (data?.circle_id) {
        const { data: c } = await supabase.from('circles').select('name, interval_days').eq('id', data.circle_id).maybeSingle();
        setCircleName(c?.name || null);
      }
      if (data?.id) {
        const { data: msgs } = await supabase
          .from('dispute_messages')
          .select('id, dispute_id, sender_type, sender_id, body, created_at')
          .eq('dispute_id', data.id)
          .order('created_at', { ascending: true });
        setMessages(msgs || []);
      }
    } catch (e) {
      console.error('[DisputeDetail] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [disputeId, reference]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Realtime: new dispute_messages (our own + support responses).
  useEffect(() => {
    const id = idRef.current;
    if (!id) return;
    const channel = supabase
      .channel(`dispute_messages:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dispute_messages', filter: `dispute_id=eq.${id}` },
        ({ new: row }) => setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [dispute?.id]);

  const sendInfo = async () => {
    const text = info.trim();
    if (!text || sending || !dispute?.id) return;
    setSending(true);
    setInfo('');
    try {
      const { data: ures } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('dispute_messages')
        .insert({ dispute_id: dispute.id, sender_type: 'user', sender_id: ures?.user?.id, body: text })
        .select()
        .single();
      if (error) throw error;
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
    } catch (e) {
      setInfo(text);
      Alert.alert('Could not send', friendlyError(e));
    } finally {
      setSending(false);
    }
  };

  const escalate = () => {
    if (!dispute?.id) return;
    Alert.alert(
      'Escalate this dispute?',
      'This flags your case for priority review by a senior agent.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Escalate',
          style: 'destructive',
          onPress: async () => {
            setEscalating(true);
            try {
              const { error } = await supabase.rpc('escalate_dispute', { p_dispute_id: dispute.id });
              if (error) throw error;
              showToast({ title: 'Escalated', body: "We've prioritised your case." });
              await load();
            } catch (e) {
              Alert.alert('Could not escalate', friendlyError(e));
            } finally {
              setEscalating(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}><BackButton /><Text style={styles.headerTitle}>Dispute detail</Text><View style={{ width: 39 }} /></View>
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      </SafeAreaView>
    );
  }
  if (!dispute) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}><BackButton /><Text style={styles.headerTitle}>Dispute detail</Text><View style={{ width: 39 }} /></View>
        <View style={styles.center}><Text style={styles.muted}>Dispute not found.</Text></View>
      </SafeAreaView>
    );
  }

  const tone = statusTone(dispute.status);
  const pill = {
    green: { bg: colors.greenSub, fg: colors.posText },
    amber: { bg: colors.amberSub, fg: colors.amberD },
    blue:  { bg: colors.blueSub,  fg: colors.blueD },
    red:   { bg: colors.redSub,   fg: colors.red },
  }[tone] || { bg: colors.amberSub, fg: colors.amberD };

  const title = categoryLabel(dispute.category);
  const resolved = dispute.status === 'resolved';
  const escalated = !!dispute.escalated;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.headerTitle}>Dispute detail</Text>
          <View style={{ width: 39 }} />
        </View>
      </Reveal>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Summary card */}
        <Reveal index={1}>
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <Text style={styles.refText}>{dispute.reference || '—'}</Text>
              <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                <Text style={[styles.pillText, { color: pill.fg }]}>{statusLabel(dispute.status).toUpperCase()}</Text>
              </View>
            </View>
            <Text style={styles.summaryTitle}>{title}</Text>
            <Text style={styles.summarySub}>
              {circleName ? `${circleName} · ` : ''}submitted {fmtDate(dispute.created_at)}
            </Text>
          </View>
        </Reveal>

        {/* Progress timeline */}
        <Reveal index={2}>
          <Text style={styles.sectionLabel}>PROGRESS</Text>
          <View style={styles.timeline}>
            {STEP_ORDER.map((key, i) => {
              const state = stepState(i, dispute.status);
              const meta = STEP_META[key];
              const isLast = i === STEP_ORDER.length - 1;
              let sub;
              if (key === 'submitted' && state !== 'pending') sub = fmtDateTime(dispute.created_at);
              else if (state === 'pending') sub = 'Pending';
              else if (key === 'resolved' && dispute.resolution) sub = dispute.resolution;
              else sub = meta.desc;
              return (
                <View key={key} style={styles.stepRow}>
                  <View style={styles.stepRail}>
                    <View style={[
                      styles.node,
                      state === 'done' && styles.nodeDone,
                      state === 'current' && styles.nodeCurrent,
                    ]}>
                      {state === 'done' && <Feather name="check" size={12} color={colors.onGreen} />}
                      {state === 'current' && <Feather name="clock" size={12} color="#fff" />}
                    </View>
                    {!isLast && <View style={[styles.connector, state === 'done' && styles.connectorDone]} />}
                  </View>
                  <View style={[styles.stepBody, !isLast && { paddingBottom: 18 }]}>
                    <Text style={[styles.stepTitle, state === 'pending' && styles.stepTitlePending]}>{meta.label}</Text>
                    <Text style={styles.stepSub}>{sub}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Reveal>

        {/* Conversation (added info + support responses) */}
        {messages.length > 0 && (
          <Reveal index={3}>
            <View style={styles.thread}>
              {messages.map((m) => {
                const mine = m.sender_type === 'user';
                return (
                  <View key={m.id} style={[styles.msgRow, mine ? { alignItems: 'flex-end' } : { alignItems: 'flex-start' }]}>
                    <View style={[mine ? styles.msgMine : styles.msgTheir]}>
                      <Text style={mine ? styles.msgMineText : styles.msgTheirText}>{m.body}</Text>
                    </View>
                    <Text style={styles.msgTime}>{mine ? 'You' : 'Support'} · {fmtDateTime(m.created_at)}</Text>
                  </View>
                );
              })}
            </View>
          </Reveal>
        )}

        {/* Add more information */}
        {!resolved && (
          <Reveal index={4}>
            <View style={styles.infoRow}>
              <TextInput
                style={styles.infoInput}
                value={info}
                onChangeText={setInfo}
                placeholder="Add more information..."
                placeholderTextColor={colors.ink3}
                multiline
              />
              <Pressable onPress={sendInfo} disabled={!info.trim() || sending} style={styles.infoSend} hitSlop={6}>
                <Feather name="send" size={18} color={info.trim() ? colors.posText : colors.ink3} />
              </Pressable>
            </View>
          </Reveal>
        )}
      </ScrollView>

      {/* Escalate */}
      {!resolved && (
        <View style={styles.footer}>
          <Pressable
            onPress={escalate}
            disabled={escalating || escalated}
            style={({ pressed }) => [styles.escalateBtn, (escalating || escalated) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
          >
            <Feather name="arrow-up-right" size={17} color={colors.posText} />
            <Text style={styles.escalateText}>{escalated ? 'Escalated' : 'Escalate this dispute'}</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.4 },

  scroll: { paddingHorizontal: 20, paddingBottom: 24 },

  /* Summary card */
  summaryCard: {
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 16, padding: 16, marginBottom: 18,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  refText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink2, letterSpacing: 0.3 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.4 },
  summaryTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.3 },
  summarySub: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink3 },

  /* Timeline */
  sectionLabel: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3, letterSpacing: 0.6, marginBottom: 12 },
  timeline: { marginBottom: 6 },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepRail: { alignItems: 'center', width: 24 },
  node: {
    width: 24, height: 24, borderRadius: 12,
    borderWidth: 2, borderColor: colors.borderS, backgroundColor: colors.bg,
    alignItems: 'center', justifyContent: 'center',
  },
  nodeDone: { backgroundColor: colors.green, borderColor: colors.green },
  nodeCurrent: { backgroundColor: colors.amber, borderColor: colors.amber },
  connector: { flex: 1, width: 2, backgroundColor: colors.borderS, marginVertical: 2, minHeight: 18 },
  connectorDone: { backgroundColor: colors.green },
  stepBody: { flex: 1, marginTop: -2 },
  stepTitle: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink, letterSpacing: -0.2 },
  stepTitlePending: { color: colors.ink3 },
  stepSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink3, lineHeight: 17 },

  /* Thread */
  thread: { marginTop: 8, marginBottom: 4, gap: 4 },
  msgRow: { marginTop: 8 },
  msgMine: { maxWidth: '82%', backgroundColor: colors.green, borderRadius: 14, borderBottomRightRadius: 4, paddingHorizontal: 12, paddingVertical: 9 },
  msgTheir: { maxWidth: '82%', backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS, borderRadius: 14, borderTopLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 9 },
  msgMineText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.onGreen, lineHeight: 18 },
  msgTheirText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink, lineHeight: 18 },
  msgTime: { marginTop: 3, marginHorizontal: 4, fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },

  /* Add info */
  infoRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 18,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8,
  },
  infoInput: { flex: 1, maxHeight: 100, minHeight: 24, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, paddingTop: 4, paddingBottom: 4 },
  infoSend: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },

  /* Escalate */
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  escalateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.greenB,
    borderRadius: 14, paddingVertical: 16,
  },
  escalateText: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.posText, letterSpacing: -0.2 },
});
