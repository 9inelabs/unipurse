import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Image, FlatList,
  TextInput, Platform, Alert, Keyboard, ActivityIndicator, KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';

import { supabase } from '../lib/supabase';
import { useProfile } from '../lib/useProfile';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

const PAGE = 25;
const QUICK_CHIPS = ['Payment issue', 'Circle problem', 'Account help', 'Something else'];
const BUCKET = 'support-attachments';

function friendlyError(e) {
  const msg = (e?.message || '').toString();
  if (msg.includes('NOT_AUTHENTICATED')) return 'Your session expired. Please sign in again.';
  if (msg.includes('CONVERSATION')) return 'Could not start the chat. Please try again.';
  return msg || 'Something went wrong. Please try again.';
}

function formatTime(iso) {
  if (!iso) return 'just now';
  return new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
}

export default function SupportChat({ navigation, route }) {
  const topicParam = route?.params?.topic || null;
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { profile } = useProfile();
  const listRef = useRef(null);

  const [conversationId, setConversationId] = useState(null);
  const [convError, setConvError] = useState(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [kbVisible, setKbVisible] = useState(false);
  const [staffTyping, setStaffTyping] = useState(false); // driven by realtime broadcast only
  const typingTimerRef = useRef(null);

  const queryClient = useQueryClient();
  const firstName = profile?.first_name || 'there';

  // ── Get-or-create the support conversation on open ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.rpc('get_or_create_support_conversation', { p_topic: topicParam });
        if (error) throw error;
        // RPC may return a uuid, a row, or an array of one row.
        const id = typeof data === 'string'
          ? data
          : Array.isArray(data) ? data[0]?.id : data?.id;
        if (!cancelled) {
          if (!id) throw new Error('CONVERSATION');
          setConversationId(id);
        }
      } catch (e) {
        if (!cancelled) setConvError(friendlyError(e));
      }
    })();
    return () => { cancelled = true; };
  }, [topicParam]);

  // ── Keyboard visibility (KeyboardAvoidingView does the lifting). On open we
  //    also snap the inverted list to the newest message so it stays in view. ──
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subs = [
      Keyboard.addListener(showEvt, () => {
        setKbVisible(true);
        requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }));
      }),
      Keyboard.addListener(hideEvt, () => setKbVisible(false)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  // ── Paged history (keyset, newest-first) ──
  const MSG_KEY = useMemo(() => ['support_messages', conversationId], [conversationId]);
  const {
    data: pages, fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: MSG_KEY,
    enabled: !!conversationId,
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('support_messages')
        .select('id, conversation_id, sender_type, sender_id, body, attachment_url, created_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(PAGE);
      if (pageParam) q = q.lt('created_at', pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1].created_at : undefined),
    staleTime: 30_000,
  });

  const messages = useMemo(() => {
    const map = new Map();
    for (const m of (pages?.pages || []).flat()) map.set(m.id, m);
    return [...map.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }, [pages]);

  const addMessage = useCallback((row) => {
    queryClient.setQueryData(MSG_KEY, (old) => {
      if (!old) return { pages: [[row]], pageParams: [null] };
      if (old.pages.some((p) => p.some((m) => m.id === row.id))) return old;
      const next = old.pages.slice();
      next[0] = [row, ...next[0]];
      return { ...old, pages: next };
    });
  }, [MSG_KEY, queryClient]);

  // ── Realtime: staff replies (postgres INSERT) + staff "typing" (broadcast) ──
  //    SHARED CONTRACT with the dashboard (must match EXACTLY):
  //      channel: "support-conv-<conversationId>"  (default/public channel)
  //      event:   "staff_typing"
  //      payload: { sender: 'staff' }
  //    The "…" bubble shows ONLY on a staff_typing event and auto-hides after 3s.
  useEffect(() => {
    if (!conversationId) return; // resolve the id before creating the channel
    const channel = supabase
      .channel(`support-conv-${conversationId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `conversation_id=eq.${conversationId}` },
        ({ new: row }) => addMessage(row)
      )
      .on('broadcast', { event: 'staff_typing' }, ({ payload }) => {
        console.log('[SupportChat] staff_typing broadcast received:', payload); // TEMP — remove later
        // Only staff. The user's own input never emits this event, so this can
        // never fire for the user; and it only renders when an event arrives.
        if (payload?.sender && payload.sender !== 'staff') return;
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        setStaffTyping(true);
        typingTimerRef.current = setTimeout(() => setStaffTyping(false), 3000);
      })
      .subscribe((status) => {
        console.log(`[SupportChat] channel support-conv-${conversationId} status:`, status); // TEMP — remove later
      });
    return () => {
      supabase.removeChannel(channel);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [conversationId, addMessage]);

  const scrollToBottom = (animated = true) =>
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated }));

  // ── Send text ──
  const send = async (textArg) => {
    const text = (textArg ?? draft).trim();
    if (!text || sending) return;
    if (!conversationId) { Alert.alert('One sec', 'Still connecting to support — try again in a moment.'); return; }
    setSending(true);
    if (textArg == null) setDraft('');
    try {
      const { data: ures } = await supabase.auth.getUser();
      const uid = ures?.user?.id;
      const { data, error } = await supabase
        .from('support_messages')
        .insert({ conversation_id: conversationId, sender_type: 'user', sender_id: uid, body: text })
        .select()
        .single();
      if (error) throw error;
      addMessage(data);
      scrollToBottom();
    } catch (e) {
      if (textArg == null) setDraft(text);
      Alert.alert('Could not send', friendlyError(e));
    } finally {
      setSending(false);
    }
  };

  // ── Attach image ──
  const onAttach = async () => {
    if (!conversationId) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Photo access needed', 'Enable photo library access to attach an image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, base64: true,
      });
      const asset = res.assets?.[0];
      if (res.canceled || !asset?.base64) return;

      setUploading(true);
      const { data: ures } = await supabase.auth.getUser();
      const uid = ures?.user?.id;
      const bytes = decode(asset.base64);
      // Path MUST start with the user's id (bucket policy). Private bucket → store path.
      const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
      if (upErr) throw upErr;

      const { data, error } = await supabase
        .from('support_messages')
        .insert({ conversation_id: conversationId, sender_type: 'user', sender_id: uid, body: '', attachment_url: path })
        .select()
        .single();
      if (error) throw error;
      addMessage(data);
      scrollToBottom();
    } catch (e) {
      Alert.alert('Could not send image', friendlyError(e));
    } finally {
      setUploading(false);
    }
  };

  // ── Render list (inverted) ──
  const hasUserMessage = messages.some((m) => m.sender_type === 'user');
  const renderData = useMemo(() => [...messages].reverse(), [messages]);

  const renderItem = ({ item: m }) => {
    const mine = m.sender_type === 'user';
    return <Bubble msg={m} mine={mine} colors={colors} styles={styles} />;
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={insets.top}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.iconBtn}>
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Image source={require('../assets/logo.png')} style={styles.avatar} resizeMode="contain" />
          <View style={{ flex: 1 }}>
            <Text style={styles.headerName} numberOfLines={1}>UniPurse Support</Text>
            <View style={styles.statusRow}>
              <View style={styles.onlineDot} />
              <Text style={styles.headerSub}>Online · usually replies in &lt; 5 min</Text>
            </View>
          </View>
        </View>

        {convError ? (
          <View style={styles.center}><Text style={styles.errText}>{convError}</Text></View>
        ) : (
          <FlatList
            ref={listRef}
            style={{ flex: 1 }}
            data={renderData}
            inverted
            keyExtractor={(m) => m.id}
            renderItem={renderItem}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onEndReached={() => { if (hasNextPage && !isFetchingNextPage) fetchNextPage(); }}
            onEndReachedThreshold={0.4}
            // Inverted: header sits at the visual BOTTOM → staff "typing" dots.
            ListHeaderComponent={staffTyping ? <TypingDots styles={styles} /> : null}
            // Inverted: footer sits at the visual TOP → static welcome + chips + older spinner.
            ListFooterComponent={
              <View>
                {isFetchingNextPage ? (
                  <ActivityIndicator size="small" color={colors.green} style={{ marginVertical: 10 }} />
                ) : null}
                <View style={styles.theirRow}>
                  <View style={styles.theirBubble}>
                    <Text style={styles.theirText}>Hi {firstName}! 👋 What can I help you with today?</Text>
                  </View>
                  <Text style={styles.timeLeft}>Support · just now</Text>
                </View>
                {!hasUserMessage ? (
                  <View style={styles.chipsWrap}>
                    {QUICK_CHIPS.map((c) => (
                      <Pressable key={c} style={styles.chip} onPress={() => send(c)} disabled={!conversationId || sending}>
                        <Text style={styles.chipText}>{c}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            }
          />
        )}

        {uploading && (
          <View style={styles.uploadBanner}>
            <ActivityIndicator size="small" color={colors.posText} />
            <Text style={styles.uploadText}>Sending photo…</Text>
          </View>
        )}

        {/* Composer */}
        <View style={[styles.composer, { paddingBottom: (kbVisible ? 8 : Math.max(insets.bottom, 10)) }]}>
          <Pressable onPress={onAttach} style={styles.circleBtn} hitSlop={6} disabled={!conversationId}>
            <Feather name="plus" size={18} color={colors.ink2} />
          </Pressable>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="Type a message..."
            placeholderTextColor={colors.ink3}
            multiline
          />
          <Pressable
            onPress={() => send()}
            disabled={!draft.trim() || sending || !conversationId}
            style={({ pressed }) => [
              styles.sendBtn,
              (!draft.trim() || sending || !conversationId) && styles.sendBtnDisabled,
              pressed && draft.trim() && { opacity: 0.85 },
            ]}
          >
            <Feather name="send" size={16} color={colors.onGreen} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ── sub-components ── */
function Bubble({ msg, mine, colors, styles }) {
  const hasText = !!(msg.body && msg.body.trim());
  return (
    <View style={mine ? styles.mineRow : styles.theirRow}>
      {msg.attachment_url ? <SupportImage path={msg.attachment_url} mine={mine} colors={colors} styles={styles} /> : null}
      {hasText ? (
        <View style={[mine ? styles.mineBubble : styles.theirBubble, msg.attachment_url && { marginTop: 4 }]}>
          <Text style={mine ? styles.mineText : styles.theirText}>{msg.body}</Text>
        </View>
      ) : null}
      <Text style={mine ? styles.timeRight : styles.timeLeft}>
        {mine ? formatTime(msg.created_at) : `Support · ${formatTime(msg.created_at)}`}
      </Text>
    </View>
  );
}

// Private bucket → resolve a signed URL to render the attachment.
function SupportImage({ path, mine, colors, styles }) {
  const [uri, setUri] = useState(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
        if (!cancelled) setUri(data?.signedUrl || null);
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [path]);
  return (
    <View style={[styles.imageWrap, mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}>
      {uri ? <Image source={{ uri }} style={styles.msgImage} /> : <ActivityIndicator color={colors.green} style={styles.msgImage} />}
    </View>
  );
}

function TypingDots({ styles }) {
  return (
    <View style={styles.theirRow}>
      <View style={styles.typingBubble}>
        <Text style={styles.typingText}>•••</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  errText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, textAlign: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12,
    borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  headerName: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  onlineDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.green },
  headerSub: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },

  scrollContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 4 },

  /* their (left) */
  theirRow: { alignItems: 'flex-start', marginTop: 8, marginBottom: 2 },
  theirBubble: {
    maxWidth: '82%', backgroundColor: colors.surface,
    borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  theirText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, lineHeight: 19 },
  timeLeft: { marginTop: 3, marginLeft: 4, fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },

  /* mine (right) */
  mineRow: { alignItems: 'flex-end', marginTop: 8, marginBottom: 2 },
  mineBubble: {
    maxWidth: '82%', backgroundColor: colors.green,
    borderRadius: 16, borderBottomRightRadius: 4,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  mineText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.onGreen, lineHeight: 19 },
  timeRight: { marginTop: 3, marginRight: 4, fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },

  /* quick-reply chips */
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18,
    borderWidth: 1, borderColor: colors.green, backgroundColor: colors.surface,
  },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.posText },

  /* typing */
  typingBubble: {
    backgroundColor: colors.surface, borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  typingText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink3, letterSpacing: 1 },

  /* image */
  imageWrap: { borderRadius: 16, overflow: 'hidden' },
  msgImage: { width: 210, height: 210, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },

  /* upload banner */
  uploadBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: 'rgba(116,255,94,0.10)',
    borderTopWidth: colors.hairline, borderTopColor: 'rgba(116,255,94,0.25)',
  },
  uploadText: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.posText },

  /* composer */
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    paddingHorizontal: 14, paddingTop: 10,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS, backgroundColor: colors.bg,
  },
  circleBtn: {
    width: 38, height: 38, borderRadius: 19,
    borderWidth: 1, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center', marginBottom: 2,
  },
  input: {
    flex: 1, maxHeight: 110, minHeight: 38,
    borderRadius: 19, paddingHorizontal: 16, paddingTop: 9, paddingBottom: 9,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink,
  },
  sendBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  sendBtnDisabled: { backgroundColor: 'rgba(116,255,94,0.4)' },
});
