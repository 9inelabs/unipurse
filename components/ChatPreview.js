import { useCallback, useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

/*
 * Compact "latest message" strip for CircleDetail.
 * Shows the most recent chat message and taps through to ChatDetail.
 * Live-updates via Realtime. Drop in with:
 *   <ChatPreview circleId={circleId} circleName={circle.name} avatarUrl={circle.avatar_url} />
 */

function relTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function ChatPreview({ circleId, circleName, avatarUrl }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const navigation = useNavigation();
  const [msg, setMsg] = useState(null);
  const [senderName, setSenderName] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!circleId) { setLoading(false); return; }
    try {
      const { data: rows } = await supabase
        .from('circle_messages')
        .select('id, user_id, body, kind, created_at')
        .eq('circle_id', circleId)
        .order('created_at', { ascending: false })
        .limit(1);
      const last = rows?.[0] || null;
      setMsg(last);

      if (last?.user_id) {
        const { data: prof } = await supabase
          .from('profiles').select('first_name').eq('id', last.user_id).single();
        setSenderName(prof?.first_name || 'Member');
      } else {
        setSenderName('');
      }
    } catch (e) {
      console.error('[ChatPreview] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useEffect(() => { load(); }, [load]);

  // Live: refresh when a new message lands in this circle.
  useEffect(() => {
    if (!circleId) return;
    const channel = supabase
      .channel(`chat_preview:${circleId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${circleId}` },
        () => { load(); }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [circleId, load]);

  const openChat = () =>
    navigation.navigate('ChatDetail', { circleId, circleName, avatarUrl });

  let preview = 'No messages yet — start the conversation';
  if (msg) {
    if (msg.kind === 'system') preview = msg.body;
    else preview = senderName ? `${senderName}: ${msg.body}` : msg.body;
  }

  return (
    <Pressable
      onPress={openChat}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.iconWrap}>
        <Feather name="message-circle" size={16} color={colors.posText} />
      </View>

      <View style={{ flex: 1 }}>
        <View style={styles.topRow}>
          <Text style={styles.label}>CIRCLE CHAT</Text>
          {msg?.created_at && <Text style={styles.time}>{relTime(msg.created_at)}</Text>}
        </View>
        <Text style={styles.preview} numberOfLines={1}>
          {loading ? 'Loading…' : preview}
        </Text>
      </View>

      <Feather name="chevron-right" size={18} color={colors.ink3} />
    </Pressable>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.borderS,
    paddingHorizontal: 14, paddingVertical: 12,
    marginTop: 12,
  },
  iconWrap: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: 'rgba(116,255,94,0.16)',
    alignItems: 'center', justifyContent: 'center',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  label: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink3, letterSpacing: 0.6 },
  time: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  preview: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
});
