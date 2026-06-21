import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Image, ScrollView, FlatList,
  TextInput, Platform, Alert, Keyboard, Modal, ActivityIndicator, Animated,
  Easing, Dimensions, BackHandler,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { BlurView } from 'expo-blur';
import { decode } from 'base64-arraybuffer';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { useToast } from '../components/Toast';
import { colorForUser, getInitials } from '../lib/chatUI';
import {
  getMessagesCache, setMessagesCache, getCachedUserId, setCachedUserId,
} from '../lib/chatCache';

// History is loaded newest-first in keyset pages (created_at < oldest loaded),
// which suits a live, append-heavy chat and matches the (circle_id, created_at desc) index.
const PAGE = 25;
// Composer hard cap (also enforced on the TextInput via maxLength).
const MAX_LEN = 1000;
// Consecutive messages from the same sender within this window are grouped
// (avatar + name shown once for the group).
const GROUP_WINDOW_MS = 5 * 60 * 1000;

/* ───────────────────────────── helpers ───────────────────────────── */

function dayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayLabel(iso) {
  const d = new Date(iso); d.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - d) / 86400000);
  if (diff === 0) return 'TODAY';
  if (diff === 1) return 'YESTERDAY';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }).toUpperCase();
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).toUpperCase();
}

const EMOJIS = [
  '😀','😁','😂','🤣','😊','😍','😘','😎','🤩','🥳',
  '🙂','😉','😇','🤗','🤔','😴','😢','😭','😤','😡',
  '👍','👎','👏','🙌','🙏','💪','🤝','👌','✌️','🤙',
  '❤️','🧡','💛','💚','💙','💜','🔥','✨','🎉','💯',
  '💰','💸','🏦','📈','✅','❌','⏰','📅','📌','💡',
  '🤑','😅','😬','🥹','😋','🤞','👀','🫶','🙇','🎯',
];

/* ───────────────────────────── screen ───────────────────────────── */

export default function ChatDetail({ navigation, route }) {
  const { circleId, circleName, avatarUrl } = route.params || {};
  const insets = useSafeAreaInsets();
  const listRef = useRef(null);
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [viewerId, setViewerId] = useState(null);
  const viewerIdRef = useRef(null);   // live id for realtime callbacks (no re-subscribe)
  const focusedRef = useRef(false);   // is this chat currently focused? (for live read)
  const [seedMsgs, setSeedMsgs] = useState(null); // cached messages for instant first paint
  const [circle, setCircle] = useState(null);
  const [memberCount, setMemberCount] = useState(0);
  const [leaderUserId, setLeaderUserId] = useState(null);
  const [profileByUser, setProfileByUser] = useState({});
  const [priorReadAt, setPriorReadAt] = useState(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [kbHeight, setKbHeight] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachSheet, setAttachSheet] = useState(false);
  const [actionMsg, setActionMsg] = useState(null); // message the long-press menu targets
  const [actionRect, setActionRect] = useState(null); // measured {x,y,width,height} of pressed bubble
  const menuOpacity = useRef(new Animated.Value(0)).current;
  const menuScale = useRef(new Animated.Value(0.96)).current;
  const [typingUsers, setTypingUsers] = useState({}); // userId -> name
  const [viewerImage, setViewerImage] = useState(null); // full-screen image url

  // @mention state
  const [mentionQuery, setMentionQuery] = useState(null); // null = picker closed; '' or text = open
  // committed mentions: full name -> userId (resolved as the user picks)
  const [pendingMentions, setPendingMentions] = useState({}); // name -> userId ('*' for everyone)

  // typing infrastructure
  const typingChannelRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const stopTypingTimerRef = useRef(null);
  const typingClearTimers = useRef({});

  // ── Paged chat history (keyset, newest-first) via react-query ──
  const queryClient = useQueryClient();
  const MSG_KEY = useMemo(() => ['circle_messages', circleId], [circleId]);

  const {
    data: pages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: msgsLoading,
  } = useInfiniteQuery({
    queryKey: MSG_KEY,
    enabled: !!circleId,
    initialPageParam: null, // cursor = created_at of the oldest row loaded so far
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('circle_messages')
        .select('id, circle_id, user_id, body, image_url, mentions, kind, system_event, deleted_at, deleted_by, created_at')
        .eq('circle_id', circleId)
        .order('created_at', { ascending: false })
        .limit(PAGE);
      if (pageParam) q = q.lt('created_at', pageParam); // older than the cursor
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
    // Next (older) cursor = created_at of the OLDEST row in the page we just got.
    getNextPageParam: (last) =>
      last.length === PAGE ? last[last.length - 1].created_at : undefined,
    staleTime: 30_000,
  });

  // Flatten pages → de-dupe by id → sort ASCENDING so the existing render logic
  // (day dividers, NEW divider, bubbles) is untouched.
  const messages = useMemo(() => {
    const map = new Map();
    // Cached messages seed the first paint; live react-query rows (including
    // optimistic pending/failed) are applied after so they override by id.
    for (const m of (seedMsgs || [])) map.set(m.id, m);
    for (const m of (pages?.pages || []).flat()) map.set(m.id, m);
    return [...map.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }, [pages, seedMsgs]);

  // Write-through: persist the newest real messages (optimistic rows excluded)
  // so the next open paints instantly. setMessagesCache trims to the last ~50.
  useEffect(() => {
    if (!circleId) return;
    const real = messages.filter((m) => !m._tempId);
    if (real.length) setMessagesCache(circleId, real);
  }, [messages, circleId]);

  // Insert a new (realtime / own) message into the newest page; de-duped.
  const addMessage = useCallback((row) => {
    queryClient.setQueryData(MSG_KEY, (old) => {
      if (!old) return { pages: [[row]], pageParams: [null] };
      if (old.pages.some((p) => p.some((m) => m.id === row.id))) return old;
      const next = old.pages.slice();
      next[0] = [row, ...next[0]]; // page 0 is newest-first
      return { ...old, pages: next };
    });
  }, [MSG_KEY, queryClient]);

  // Optimistic send: flip a temp message's status ('sending' | 'failed').
  const setMessageStatus = useCallback((tempId, status) => {
    queryClient.setQueryData(MSG_KEY, (old) => {
      if (!old) return old;
      const pages = old.pages.map((p) =>
        p.map((m) => (m._tempId === tempId ? { ...m, _status: status } : m))
      );
      return { ...old, pages };
    });
  }, [MSG_KEY, queryClient]);

  // Optimistic send: replace the temp row with the inserted server row.
  // Drops the temp entry, then upserts the real row (de-duped by id) so a
  // realtime echo can't double it.
  const reconcileMessage = useCallback((tempId, serverRow) => {
    queryClient.setQueryData(MSG_KEY, (old) => {
      if (!old) return { pages: [[serverRow]], pageParams: [null] };
      let pages = old.pages.map((p) => p.filter((m) => m._tempId !== tempId));
      const exists = pages.some((p) => p.some((m) => m.id === serverRow.id));
      if (!exists) pages = [[serverRow, ...(pages[0] || [])], ...pages.slice(1)];
      return { ...old, pages };
    });
  }, [MSG_KEY, queryClient]);

  // Merge a patch (or a full realtime row) into an existing message by id —
  // used for deletes (and later edits/reactions). Updates both the live pages
  // and the cached seed so the change survives and persists to chatCache.
  const applyMessageUpdate = useCallback((id, patch) => {
    queryClient.setQueryData(MSG_KEY, (old) => {
      if (!old) return old;
      const pages = old.pages.map((p) => p.map((m) => (m.id === id ? { ...m, ...patch } : m)));
      return { ...old, pages };
    });
    setSeedMsgs((prev) => (prev ? prev.map((m) => (m.id === id ? { ...m, ...patch } : m)) : prev));
  }, [MSG_KEY, queryClient]);

  // ── keyboard height tracking (Android edge-to-edge safe) ──
  useEffect(() => {
    // Inverted list → "bottom" (newest) is offset 0.
    const scrollSoon = () =>
      requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));

    const applyHeight = (e, doScroll) => {
      const h = e?.endCoordinates?.height || 0;
      if (h > 0) {
        setKbHeight(h);
        if (doScroll) scrollSoon();
      }
    };

    const showEvt   = Platform.OS === 'ios' ? 'keyboardWillShow'        : 'keyboardDidShow';
    const hideEvt   = Platform.OS === 'ios' ? 'keyboardWillHide'        : 'keyboardDidHide';
    const changeEvt = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidChangeFrame';

    const subs = [
      Keyboard.addListener(showEvt,   (e) => applyHeight(e, true)),
      Keyboard.addListener(changeEvt, (e) => applyHeight(e, false)),
      Keyboard.addListener(hideEvt,   () => setKbHeight(0)),
    ];
    return () => subs.forEach(s => s.remove());
  }, []);

  // Cache-first seed: render last-known messages instantly and pass the
  // "don't render bubbles until viewerId" gate without waiting on the network.
  // Falls back to the async resolve in loadData if nothing is cached.
  useEffect(() => {
    let alive = true;
    getCachedUserId().then((id) => {
      if (!alive || !id) return;
      viewerIdRef.current = viewerIdRef.current || id;
      setViewerId((cur) => cur || id);
    });
    getMessagesCache(circleId).then((cached) => {
      if (alive && cached && cached.length) setSeedMsgs(cached);
    });
    return () => { alive = false; };
  }, [circleId]);

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id || null;
      setViewerId(uid);
      viewerIdRef.current = uid;
      if (uid) setCachedUserId(uid);

      const { data: circleRow } = await supabase
        .from('circles').select('*').eq('id', circleId).single();
      setCircle(circleRow);
      setLeaderUserId(circleRow?.created_by || null);

      const { data: memberRows } = await supabase
        .from('circle_members')
        .select('user_id, role, status')
        .eq('circle_id', circleId);
      const active = (memberRows || []).filter(m => m.status !== 'removed');
      setMemberCount(active.length);

      const userIds = active.map(m => m.user_id).filter(Boolean);
      const map = {};
      if (userIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, profile_photo_url')
          .in('id', userIds);
        (profileRows || []).forEach(p => { map[p.id] = p; });
      }
      setProfileByUser(map);

      if (uid) {
        const { data: readRows } = await supabase
          .from('circle_chat_reads')
          .select('last_read_at')
          .eq('circle_id', circleId)
          .eq('user_id', uid)
          .limit(1);
        setPriorReadAt(readRows?.[0]?.last_read_at || null);
        await supabase.from('circle_chat_reads').upsert({
          user_id: uid, circle_id: circleId, last_read_at: new Date().toISOString(),
        });
      }
      // Message history is loaded separately via useInfiniteQuery (keyset paged).
    } catch (e) {
      console.error('[ChatDetail] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    loadData();
    return () => { focusedRef.current = false; };
  }, [loadData]));

  // ── Realtime: new messages ──
  useEffect(() => {
    if (!circleId) return;

    // While the chat is open, mark it read as messages land so the inbox unread
    // badge doesn't inflate. Debounced to coalesce bursts.
    let readTimer = null;
    const scheduleMarkRead = () => {
      clearTimeout(readTimer);
      readTimer = setTimeout(async () => {
        const uid = viewerIdRef.current;
        if (!uid) return;
        try {
          await supabase.from('circle_chat_reads').upsert(
            { user_id: uid, circle_id: circleId, last_read_at: new Date().toISOString() },
            { onConflict: 'user_id,circle_id' }
          );
        } catch {}
      }, 800);
    };

    const channel = supabase
      .channel(`circle_messages:${circleId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${circleId}` },
        ({ new: row }) => {
          // Our own messages are added optimistically + reconciled — ignore the
          // self-echo so it can't duplicate the bubble.
          if (row.user_id === viewerIdRef.current) return;
          addMessage(row);
          if (focusedRef.current) scheduleMarkRead();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${circleId}` },
        ({ new: row }) => {
          // Merge edits/deletes/reactions onto the local row (idempotent for our
          // own optimistic deletes). No-op if we don't have the message.
          applyMessageUpdate(row.id, row);
        }
      )
      .subscribe();
    return () => { clearTimeout(readTimer); supabase.removeChannel(channel); };
  }, [circleId, addMessage, applyMessageUpdate]);

  // ── Realtime: typing presence (broadcast) ──
  useEffect(() => {
    if (!circleId) return;
    const ch = supabase.channel(`chat_typing:${circleId}`, {
      config: { broadcast: { self: false } },
    });
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (!payload || payload.userId === viewerId) return;
      setTypingUsers(prev => {
        const next = { ...prev };
        if (payload.typing) next[payload.userId] = payload.name || 'Someone';
        else delete next[payload.userId];
        return next;
      });
      if (payload.typing) {
        clearTimeout(typingClearTimers.current[payload.userId]);
        typingClearTimers.current[payload.userId] = setTimeout(() => {
          setTypingUsers(prev => {
            const n = { ...prev }; delete n[payload.userId]; return n;
          });
        }, 5000);
      }
    });
    ch.subscribe();
    typingChannelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      typingChannelRef.current = null;
      Object.values(typingClearTimers.current).forEach(clearTimeout);
    };
  }, [circleId, viewerId]);

  const nameFor = (userId) => {
    const p = profileByUser[userId];
    return `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || 'Member';
  };

  // ── @mention infrastructure ──
  // All members (excluding me) as { userId, name } for the picker.
  const mentionableMembers = Object.entries(profileByUser)
    .filter(([id]) => id !== viewerId)
    .map(([id, p]) => ({
      userId: id,
      name: `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || 'Member',
    }));

  // All member names (including me) — used to highlight @tokens in any bubble.
  const allMemberNames = Object.values(profileByUser)
    .map(p => `${p?.first_name || ''} ${p?.last_name || ''}`.trim())
    .filter(Boolean);

  // Filtered list shown in the picker based on what's typed after '@'.
  const mentionMatches = (() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    const people = mentionableMembers.filter(m => m.name.toLowerCase().includes(q));
    // surface @everyone option when relevant
    const everyone = ('everyone'.includes(q) || 'all'.includes(q) || q === '')
      ? [{ userId: '*', name: 'everyone' }]
      : [];
    return [...everyone, ...people];
  })();

  // Detect an in-progress "@token" right before the cursor (we treat end of
  // string as the cursor since RN multiline cursor tracking is finicky).
  const detectMention = (text) => {
    const m = text.match(/(?:^|\s)@([^\s@]*)$/);
    if (m) setMentionQuery(m[1]);
    else setMentionQuery(null);
  };

  // Replace the trailing "@token" with the chosen "@Full Name " and remember it.
  const chooseMention = (person) => {
    setDraft(prev => {
      const replaced = prev.replace(/(^|\s)@([^\s@]*)$/, (full, lead) => `${lead}@${person.name} `);
      return replaced;
    });
    setPendingMentions(prev => ({ ...prev, [person.name]: person.userId }));
    setMentionQuery(null);
  };

  // From a final message body, resolve which user-ids are mentioned.
  const resolveMentions = (text) => {
    const ids = new Set();
    let everyone = false;
    Object.entries(pendingMentions).forEach(([name, id]) => {
      // only count it if the token still survives in the text
      if (text.includes(`@${name}`)) {
        if (id === '*') everyone = true;
        else ids.add(id);
      }
    });
    if (everyone) {
      mentionableMembers.forEach(m => ids.add(m.userId));
    }
    return [...ids];
  };

  // Scroll to newest. With an inverted FlatList the newest row sits at offset 0,
  // and the list keeps that position automatically when rows are prepended while
  // you're already at the bottom — so we only nudge it on our own sends/keyboard.
  const scrollToBottom = (animated = true) =>
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated }));

  const sendTyping = (typing) => {
    const ch = typingChannelRef.current;
    if (!ch || !viewerId) return;
    ch.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: viewerId, name: nameFor(viewerId), typing },
    });
  };

  const onChangeDraft = (t) => {
    setDraft(t);
    detectMention(t);
    const now = Date.now();
    if (now - lastTypingSentRef.current > 1500) {
      lastTypingSentRef.current = now;
      sendTyping(true);
    }
    clearTimeout(stopTypingTimerRef.current);
    stopTypingTimerRef.current = setTimeout(() => sendTyping(false), 2500);
  };

  const stopTyping = () => {
    clearTimeout(stopTypingTimerRef.current);
    sendTyping(false);
  };

  // Optimistic send. New messages appear instantly in a 'sending' state; on
  // success the temp row is reconciled with the inserted row; on failure it's
  // marked 'failed' with tap-to-retry. `retryMsg` re-sends a failed temp row.
  const send = async (retryMsg = null) => {
    let text, mentions, tempId;

    if (retryMsg) {
      text = retryMsg.body;
      mentions = Array.isArray(retryMsg.mentions) ? retryMsg.mentions : [];
      tempId = retryMsg._tempId;
      if (!text || !viewerId) return;
      setMessageStatus(tempId, 'sending');
    } else {
      text = draft.trim();
      if (!text || !viewerId || text.length > MAX_LEN) return;
      mentions = resolveMentions(text);
      tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimistic = {
        id: tempId, _tempId: tempId, _status: 'sending',
        circle_id: circleId, user_id: viewerId, body: text, image_url: null,
        mentions: mentions.length ? mentions : null,
        kind: 'user', created_at: new Date().toISOString(),
      };
      setDraft('');
      setMentionQuery(null);
      setPendingMentions({});
      stopTyping();
      addMessage(optimistic);
      scrollToBottom(true);
    }

    try {
      const { data, error } = await supabase
        .from('circle_messages')
        .insert({
          circle_id: circleId, user_id: viewerId, body: text, kind: 'user',
          mentions: mentions.length ? mentions : null,
        })
        .select()
        .single();
      if (error) throw error;
      reconcileMessage(tempId, data);
    } catch (e) {
      setMessageStatus(tempId, 'failed');
    }
  };

  // ── Image attachments ──
  const onAttach = () => {
    Keyboard.dismiss();
    setEmojiOpen(false);
    setAttachSheet(true);
  };

  const takePhoto = async () => {
    setAttachSheet(false);
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera access needed', 'Enable camera access to take a photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        base64: true,
      });
      const asset = res.assets?.[0];
      if (!res.canceled && asset) uploadAndSend(asset);
    } catch (e) {
      Alert.alert('Camera error', e.message || 'Could not open camera.');
    }
  };

  const pickFromLibrary = async () => {
    setAttachSheet(false);
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Photo access needed', 'Enable photo library access to attach an image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        base64: true,
      });
      const asset = res.assets?.[0];
      if (!res.canceled && asset) uploadAndSend(asset);
    } catch (e) {
      Alert.alert('Picker error', e.message || 'Could not open library.');
    }
  };

  // Optimistic image send. The picked image shows instantly (local uri) in a
  // 'sending' state; on success the temp row is reconciled with the inserted
  // row; on failure it's marked 'failed' with tap-to-retry. The asset is stashed
  // on the temp row (_asset) so a retry can re-upload it. `retryMsg` re-sends a
  // previously failed image.
  const uploadAndSend = async (asset, retryMsg = null) => {
    if (!viewerId || !asset) return;
    let tempId, caption;

    if (retryMsg) {
      tempId = retryMsg._tempId;
      caption = retryMsg.body || '';
      setMessageStatus(tempId, 'sending');
    } else {
      tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      caption = draft.trim();
      const optimistic = {
        id: tempId, _tempId: tempId, _status: 'sending',
        circle_id: circleId, user_id: viewerId, body: caption,
        image_url: asset.uri || null,  // local preview until the upload returns
        _asset: asset,                 // kept so a failed send can be retried
        mentions: null, kind: 'user', created_at: new Date().toISOString(),
      };
      setDraft('');
      addMessage(optimistic);
      scrollToBottom(true);
    }

    try {
      // Prefer the base64 the picker already gave us (avoids FileSystem entirely).
      const base64 = asset.base64;
      if (!base64) throw new Error('Could not read the selected image.');

      const arrayBuffer = decode(base64);
      const uri = asset.uri || '';
      const ext = (uri.split('.').pop() || 'jpg').split('?')[0].toLowerCase();
      const isPng = ext === 'png';
      const contentType = isPng ? 'image/png' : 'image/jpeg';
      const safeExt = isPng ? 'png' : 'jpg';
      const fileName = `${circleId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

      const { error: upErr } = await supabase.storage
        .from('chat-attachments')
        .upload(fileName, arrayBuffer, { contentType, upsert: false });
      if (upErr) throw upErr;

      const { data: { publicUrl } } = supabase.storage
        .from('chat-attachments')
        .getPublicUrl(fileName);

      const { data, error } = await supabase
        .from('circle_messages')
        .insert({
          circle_id: circleId,
          user_id: viewerId,
          body: caption,
          image_url: publicUrl,
          kind: 'user',
        })
        .select()
        .single();
      if (error) throw error;
      reconcileMessage(tempId, data);
      scrollToBottom(true);
    } catch (e) {
      setMessageStatus(tempId, 'failed');
    }
  };

  const insertEmoji = (emoji) => {
    setDraft(prev => prev + emoji);
  };

  const toggleEmoji = () => {
    if (!emojiOpen) Keyboard.dismiss();
    setEmojiOpen(o => !o);
  };

  // ── Long-press floating action menu (Copy + Delete; Reply / React next) ──
  // Quick fade-out, then tear down the overlay.
  const dismissActions = () => {
    Animated.parallel([
      Animated.timing(menuOpacity, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(menuScale, { toValue: 0.96, duration: 120, useNativeDriver: true }),
    ]).start(() => { setActionMsg(null); setActionRect(null); });
  };

  const handleCopy = async (msg) => {
    dismissActions();
    try {
      await Clipboard.setStringAsync(msg?.body || '');
      showToast({ title: 'Copied', body: 'Message copied to clipboard.' });
    } catch {}
  };

  const handleDelete = (msg) => {
    dismissActions();
    Alert.alert('Delete this message?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          // Optimistic tombstone, then call the RPC; revert on failure.
          const at = new Date().toISOString();
          applyMessageUpdate(msg.id, { deleted_at: at, deleted_by: viewerId });
          try {
            const { error } = await supabase.rpc('delete_circle_message', { p_message_id: msg.id });
            if (error) throw error;
          } catch (e) {
            applyMessageUpdate(msg.id, { deleted_at: null, deleted_by: null });
            showToast({ title: 'Could not delete', body: e.message || 'Please try again.' });
          }
        },
      },
    ]);
  };

  // Build the actions for a message. A deleted message has no actions (no menu).
  // Add Reply / React here — the pill renders whatever this returns (icon per
  // descriptor), so new actions are one line each.
  const getActions = (msg) => {
    if (!msg || msg.deleted_at) return [];
    const actions = [];
    const hasText = !!(msg.body && msg.body.trim());
    if (hasText) {
      actions.push({ key: 'copy', label: 'Copy', icon: 'copy', onPress: () => handleCopy(msg) });
    }
    if (msg.user_id === viewerId && msg.kind !== 'system') {
      actions.push({ key: 'delete', label: 'Delete', icon: 'trash-2', destructive: true, onPress: () => handleDelete(msg) });
    }
    // (Reply slots in here later as one more descriptor.)
    return actions;
  };

  const openActions = (msg, rect) => {
    // Don't open an empty menu (e.g. a deleted message, or an image-only message
    // from someone else with no applicable actions yet).
    if (getActions(msg).length === 0) return;
    setActionRect(rect || null);
    setActionMsg(msg);
  };

  // Entrance "pop": start hidden, then fade + scale 0.96 → 1 (~150ms). Resetting
  // the values at the start of the effect is what makes it actually play on open.
  useEffect(() => {
    if (!actionMsg) return;
    menuOpacity.setValue(0);
    menuScale.setValue(0.96);
    Animated.parallel([
      Animated.timing(menuOpacity, { toValue: 1, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(menuScale, { toValue: 1, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [actionMsg, menuOpacity, menuScale]);

  // The menu is an inline overlay (not a Modal), so handle Android back manually.
  useEffect(() => {
    if (!actionMsg) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { dismissActions(); return true; });
    return () => sub.remove();
  }, [actionMsg]);

  // ── Build render list ──
  const items = [];
  let lastDay = null;
  let newInserted = false;
  // Anchor for grouping consecutive same-sender messages. Any divider resets it.
  let groupAnchor = null;
  messages.forEach((m) => {
    const dk = dayKey(m.created_at);
    if (dk !== lastDay) {
      items.push({ type: 'date', id: `date-${dk}`, label: formatDayLabel(m.created_at) });
      lastDay = dk;
      groupAnchor = null;
    }
    if (
      !newInserted && priorReadAt && m.kind === 'user' &&
      m.user_id !== viewerId && new Date(m.created_at) > new Date(priorReadAt)
    ) {
      items.push({ type: 'new', id: 'new-divider' });
      newInserted = true;
      groupAnchor = null;
    }
    // First message of a group → show avatar + name. Group breaks on a different
    // sender, a system message, or a gap longer than GROUP_WINDOW_MS.
    const groupStart =
      !groupAnchor ||
      groupAnchor.user_id !== m.user_id ||
      groupAnchor.kind !== m.kind ||
      m.kind === 'system' ||
      (new Date(m.created_at) - new Date(groupAnchor.created_at)) > GROUP_WINDOW_MS;
    items.push({ type: 'message', id: m.id, msg: m, groupStart });
    groupAnchor = m;
  });

  // Inverted FlatList renders index 0 at the bottom, so feed it newest-first.
  // Reversing the ascending `items` keeps each day label above its messages.
  const renderData = [...items].reverse();

  const onEndReached = () => {
    // In an inverted list, reaching the "end" = scrolling UP → load older.
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  };

  const renderItem = ({ item: it }) => {
    if (it.type === 'date') {
      return (
        <View style={styles.dateRow}>
          <Text style={styles.dateText}>{it.label}</Text>
        </View>
      );
    }
    if (it.type === 'new') {
      return (
        <View style={styles.newRow}>
          <Text style={styles.newText}>NEW MESSAGES</Text>
        </View>
      );
    }
    const m = it.msg;
    if (m.kind === 'system') {
      return <SystemPill body={m.body} event={m.system_event} colors={colors} styles={styles} />;
    }
    const mine = m.user_id === viewerId;
    const grouped = !it.groupStart; // continuation of the same sender's group
    return mine ? (
      <MineBubble
        body={m.body}
        imageUrl={m.image_url}
        time={formatTime(m.created_at)}
        onPressImage={setViewerImage}
        mentionNames={allMemberNames}
        status={m._status}
        onRetry={() => (m.image_url && m._asset ? uploadAndSend(m._asset, m) : send(m))}
        onLongPress={(rect) => openActions(m, rect)}
        grouped={grouped}
        deleted={!!m.deleted_at}
        colors={colors}
        styles={styles}
      />
    ) : (
      <TheirBubble
        body={m.body}
        imageUrl={m.image_url}
        time={formatTime(m.created_at)}
        name={nameFor(m.user_id)}
        userId={m.user_id}
        photo={profileByUser[m.user_id]?.profile_photo_url}
        isLeader={m.user_id === leaderUserId}
        onPressImage={setViewerImage}
        mentionNames={allMemberNames}
        showHeader={it.groupStart}
        grouped={grouped}
        onLongPress={(rect) => openActions(m, rect)}
        deleted={!!m.deleted_at}
        colors={colors}
        styles={styles}
      />
    );
  };

  // typing display
  const typingNames = Object.values(typingUsers);
  let typingText = '';
  if (typingNames.length === 1) typingText = `${typingNames[0].split(' ')[0]} is typing…`;
  else if (typingNames.length === 2) typingText = `${typingNames[0].split(' ')[0]} and ${typingNames[1].split(' ')[0]} are typing…`;
  else if (typingNames.length > 2) typingText = 'Several people are typing…';

  const lift = kbHeight > 0 ? kbHeight + insets.bottom : 0;
  const composerPadBottom = (emojiOpen || kbHeight > 0) ? 8 : Math.max(insets.bottom, 10);

  // Action-menu geometry: a labeled card placed just BELOW the lifted bubble by
  // default (leaving room above for a future reaction strip); flips ABOVE only
  // when there isn't room below. Aligned to the message's side, clamped on-screen.
  const menuActions = actionMsg ? getActions(actionMsg) : [];
  const MENU_CARD_W = 204, MENU_ROW_H = 48, MENU_GAP = 8, MENU_SIDE = 12;
  const win = Dimensions.get('window');
  const menuCardH = menuActions.length * MENU_ROW_H;
  const actionMine = actionMsg ? actionMsg.user_id === viewerId : false;
  let menuLeft = 0, menuTop = 0;
  if (actionRect) {
    // Horizontal: align the card to the bubble's side (right for own, left for others).
    const rawLeft = actionMine ? (actionRect.x + actionRect.width - MENU_CARD_W) : actionRect.x;
    menuLeft = Math.max(MENU_SIDE, Math.min(rawLeft, win.width - MENU_CARD_W - MENU_SIDE));
    // Vertical: below by default; above if it wouldn't fit below.
    const below = actionRect.y + actionRect.height + MENU_GAP;
    const bottomLimit = win.height - insets.bottom - MENU_GAP;
    menuTop = (below + menuCardH <= bottomLimit) ? below : (actionRect.y - menuCardH - MENU_GAP);
    menuTop = Math.max(insets.top + MENU_GAP, Math.min(menuTop, bottomLimit - menuCardH));
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={[styles.content, { marginBottom: lift }]}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.iconBtn}>
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Avatar uri={avatarUrl} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={styles.headerName} numberOfLines={1}>{circleName || circle?.name || 'Circle'}</Text>
            <Text style={styles.headerSub}>
              {typingText ? typingText : `${memberCount} member${memberCount === 1 ? '' : 's'}`}
            </Text>
          </View>
        </View>

        {!viewerId ? (
          // Gate the rows until we know who "me" is. currentUserId resolves
          // async (no synchronous auth source in the app), so painting bubbles
          // before it loads would render the user's OWN messages as TheirBubble
          // (left, "Member") for a frame before snapping right. Show the loading
          // fill until viewerId is set so the first bubble paints on the correct side.
          <View style={styles.emptyFill} />
        ) : items.length === 0 ? (
          // Empty state rendered outside the list (inverted ListEmptyComponent
          // would render upside-down). Only show once history has loaded.
          <View style={styles.emptyFill}>
            {!loading && !msgsLoading && (
              <View style={styles.emptyWrap}>
                <Feather name="message-circle" size={28} color={colors.ink3} />
                <Text style={styles.emptyText}>No messages yet. Say hello 👋</Text>
              </View>
            )}
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={{ flex: 1 }}
            data={renderData}
            inverted
            keyExtractor={(it) => it.id}
            renderItem={renderItem}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onEndReached={onEndReached}
            onEndReachedThreshold={0.4}
            initialNumToRender={20}
            maxToRenderPerBatch={12}
            windowSize={11}
            // Inverted: header sits at the visual BOTTOM (newest end) → typing row.
            ListHeaderComponent={typingText ? (
              <View style={styles.typingRow}>
                <View style={styles.typingBubble}>
                  <Text style={styles.typingText}>{typingText}</Text>
                </View>
              </View>
            ) : null}
            // Inverted: footer sits at the visual TOP → "loading older" spinner.
            ListFooterComponent={isFetchingNextPage ? (
              <View style={{ paddingVertical: 12 }}>
                <ActivityIndicator size="small" color={colors.green} />
              </View>
            ) : null}
          />
        )}

        {/* @mention picker */}
        {mentionQuery !== null && mentionMatches.length > 0 && (
          <View style={styles.mentionPanel}>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 220 }}>
              {mentionMatches.map((person) => {
                const isEveryone = person.userId === '*';
                const photo = !isEveryone ? profileByUser[person.userId]?.profile_photo_url : null;
                const palette = colorForUser(person.userId);
                return (
                  <Pressable
                    key={person.userId}
                    onPress={() => chooseMention(person)}
                    style={({ pressed }) => [styles.mentionRow, pressed && { backgroundColor: 'rgba(0,0,0,0.03)' }]}
                  >
                    {isEveryone ? (
                      <View style={[styles.mentionAvatar, { backgroundColor: colors.greenSub }]}>
                        <Feather name="users" size={16} color={colors.posText} />
                      </View>
                    ) : photo ? (
                      <Image source={{ uri: photo }} style={styles.mentionAvatarImg} />
                    ) : (
                      <View style={[styles.mentionAvatar, { backgroundColor: palette.bg }]}>
                        <Text style={[styles.mentionInitials, { color: palette.text }]}>
                          {getInitials(person.name)}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.mentionName}>
                        {isEveryone ? 'Everyone' : person.name}
                      </Text>
                      {isEveryone && <Text style={styles.mentionSub}>Notify all members</Text>}
                    </View>
                    <Text style={styles.mentionAt}>@</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Character counter — only surfaces as you approach the limit */}
        {draft.length > MAX_LEN - 100 && (
          <View style={styles.counterWrap}>
            <Text style={[styles.counterText, draft.length >= MAX_LEN && styles.counterTextMax]}>
              {draft.length}/{MAX_LEN}
            </Text>
          </View>
        )}

        {/* Composer */}
        <View style={[styles.composer, { paddingBottom: composerPadBottom }]}>
          <Pressable onPress={onAttach} style={styles.composerCircleBtn} hitSlop={6}>
            <Feather name="plus" size={18} color={colors.ink2} />
          </Pressable>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={onChangeDraft}
            onFocus={() => setEmojiOpen(false)}
            placeholder="Type a message"
            placeholderTextColor={colors.ink3}
            maxLength={MAX_LEN}
            multiline
          />
          <Pressable
            onPress={toggleEmoji}
            style={styles.composerCircleBtn}
            hitSlop={6}
          >
            <Feather name={emojiOpen ? 'x' : 'smile'} size={18} color={emojiOpen ? colors.ink : colors.ink2} />
          </Pressable>
          <Pressable
            onPress={() => send()}
            disabled={!draft.trim()}
            style={({ pressed }) => [
              styles.sendBtn,
              !draft.trim() && styles.sendBtnDisabled,
              pressed && draft.trim() && { opacity: 0.85 },
            ]}
          >
            <Feather name="send" size={16} color={colors.onGreen} />
          </Pressable>
        </View>

        {/* Emoji panel */}
        {emojiOpen && (
          <View style={[styles.emojiPanel, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <ScrollView contentContainerStyle={styles.emojiGrid} keyboardShouldPersistTaps="handled">
              {EMOJIS.map((e, i) => (
                <Pressable key={i} onPress={() => insertEmoji(e)} style={styles.emojiCell}>
                  <Text style={styles.emojiText}>{e}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
      </View>

      {/* Long-press menu overlay — rendered INLINE in the same window as the
          measured bubbles (NOT a Modal), so the lifted copy lines up exactly with
          the original. A separate RN Modal lives in its own window and shifts the
          anchor by the status-bar/safe-area inset. measureInWindow gives window
          coordinates, so we subtract this SafeAreaView's top inset to convert them
          into the overlay's local space. */}
      {actionMsg && (
        <View style={StyleSheet.absoluteFill}>
        {/* Blurred, tap-anywhere-to-dismiss scrim (covers full screen incl. insets)
            so the chat behind the held message is obscured, not just dimmed. */}
        <Animated.View style={[styles.menuScrim, { top: -insets.top, bottom: -insets.bottom, opacity: menuOpacity }]}>
          <BlurView
            intensity={90}
            tint={isDark ? 'dark' : 'light'}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
          <Pressable style={[StyleSheet.absoluteFill, styles.menuScrimTint]} onPress={dismissActions} />
        </Animated.View>

        {/* Lifted copy of the held message at full opacity, at its measured spot */}
        {actionMsg && actionRect && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: actionRect.x,
              top: actionRect.y - insets.top,
              width: actionRect.width,
              opacity: menuOpacity,
              transform: [{ scale: menuScale }],
            }}
          >
            {actionMsg.user_id === viewerId ? (
              <MineBubble
                body={actionMsg.body}
                imageUrl={actionMsg.image_url}
                time={formatTime(actionMsg.created_at)}
                onPressImage={() => {}}
                mentionNames={allMemberNames}
                status={actionMsg._status}
                onRetry={() => {}}
                onLongPress={() => {}}
                grouped={false}
                deleted={!!actionMsg.deleted_at}
                lifted
                colors={colors}
                styles={styles}
              />
            ) : (
              <TheirBubble
                body={actionMsg.body}
                imageUrl={actionMsg.image_url}
                time={formatTime(actionMsg.created_at)}
                name={nameFor(actionMsg.user_id)}
                userId={actionMsg.user_id}
                photo={profileByUser[actionMsg.user_id]?.profile_photo_url}
                isLeader={actionMsg.user_id === leaderUserId}
                onPressImage={() => {}}
                mentionNames={allMemberNames}
                showHeader
                grouped={false}
                onLongPress={() => {}}
                deleted={!!actionMsg.deleted_at}
                lifted
                colors={colors}
                styles={styles}
              />
            )}
          </Animated.View>
        )}

        {/* iOS-style labeled action card, anchored to the bubble's side */}
        {actionMsg && (
          <Animated.View
            style={[
              styles.menuCard,
              {
                top: menuTop - insets.top,
                left: menuLeft,
                width: MENU_CARD_W,
                opacity: menuOpacity,
                transform: [{ scale: menuScale }],
              },
            ]}
          >
            <View style={styles.menuCardClip}>
              {menuActions.map((a, i) => (
                <Pressable
                  key={a.key}
                  onPress={a.onPress}
                  accessibilityLabel={a.label}
                  style={({ pressed }) => [
                    styles.menuRow,
                    i < menuActions.length - 1 && styles.menuRowDivider,
                    pressed && styles.menuRowPressed,
                  ]}
                >
                  <Text style={[styles.menuRowLabel, a.destructive && styles.menuRowLabelDanger]}>{a.label}</Text>
                  <Feather name={a.icon} size={20} color={a.destructive ? colors.red : colors.ink} />
                </Pressable>
              ))}
            </View>
          </Animated.View>
        )}
        </View>
      )}

      {/* Attach photo bottom sheet */}
      <Modal
        visible={attachSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setAttachSheet(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setAttachSheet(false)}>
          <Pressable style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
            <View style={styles.sheetGrabber} />
            <Text style={styles.sheetTitle}>Add a photo</Text>

            <Pressable
              onPress={takePhoto}
              style={({ pressed }) => [styles.sheetRow, pressed && styles.sheetRowPressed]}
            >
              <View style={styles.sheetIcon}>
                <Feather name="camera" size={18} color={colors.posText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetRowTitle}>Take photo</Text>
                <Text style={styles.sheetRowSub}>Use your camera</Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>

            <Pressable
              onPress={pickFromLibrary}
              style={({ pressed }) => [styles.sheetRow, pressed && styles.sheetRowPressed]}
            >
              <View style={styles.sheetIcon}>
                <Feather name="image" size={18} color={colors.posText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetRowTitle}>Choose from library</Text>
                <Text style={styles.sheetRowSub}>Pick an existing photo</Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>

            <Pressable onPress={() => setAttachSheet(false)} style={styles.sheetCancel}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Full-screen image viewer */}
      <Modal visible={!!viewerImage} transparent animationType="fade" onRequestClose={() => setViewerImage(null)}>
        <Pressable style={styles.viewerBackdrop} onPress={() => setViewerImage(null)}>
          <Pressable style={styles.viewerClose} onPress={() => setViewerImage(null)} hitSlop={10}>
            <Feather name="x" size={22} color="#fff" />
          </Pressable>
          {viewerImage && (
            <Image source={{ uri: viewerImage }} style={styles.viewerImage} resizeMode="contain" />
          )}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Avatar({ uri, size }) {
  if (uri) {
    return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 12 }} />;
  }
  return (
    <LinearGradient
      colors={['#34d3c0', '#3b82c4']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
    >
      <Feather name="users" size={size * 0.5} color="#fff" />
    </LinearGradient>
  );
}

// Maps circle_messages.system_event -> which pill/text style variant to use.
// Any event not listed here (incl. null / unknown / older messages) falls back
// to the neutral default. Add new event types here as they're introduced.
const SYSTEM_EVENT_STYLES = {
  payout: { pill: 'systemPillPayout', text: 'systemTextPayout' },
  // round_open | reminder | contribution | member_joined → neutral default
};

function SystemPill({ body, event, colors, styles }) {
  const variant = SYSTEM_EVENT_STYLES[event] || null;
  return (
    <View style={styles.systemRow}>
      <View style={[styles.systemPill, variant && styles[variant.pill]]}>
        <Text style={[styles.systemText, variant && styles[variant.text]]}>{body}</Text>
      </View>
    </View>
  );
}

// Renders message body, highlighting any "@Full Name" (or "@everyone") that
// matches a known member name. Longest names first to avoid partial matches.
function MessageText({ body, mentionNames, baseStyle, mineStyle, styles }) {
  if (!body) return null;
  const names = [...(mentionNames || []), 'everyone'].sort((a, b) => b.length - a.length);
  if (names.length === 0) return <Text style={baseStyle}>{body}</Text>;

  const escaped = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`@(${escaped.join('|')})`, 'g');

  const parts = [];
  let last = 0;
  let match;
  while ((match = re.exec(body)) !== null) {
    if (match.index > last) parts.push({ t: body.slice(last, match.index), m: false });
    parts.push({ t: match[0], m: true });
    last = match.index + match[0].length;
  }
  if (last < body.length) parts.push({ t: body.slice(last), m: false });

  return (
    <Text style={baseStyle}>
      {parts.map((p, i) =>
        p.m ? (
          <Text key={i} style={[styles.mentionToken, mineStyle && styles.mentionTokenMine]}>{p.t}</Text>
        ) : (
          <Text key={i}>{p.t}</Text>
        )
      )}
    </Text>
  );
}

function MineBubble({ body, imageUrl, time, onPressImage, mentionNames, status, onRetry, onLongPress, grouped, deleted, lifted, colors, styles }) {
  const hasText = !!(body && body.trim());
  const failed = status === 'failed';
  const sending = status === 'sending';
  const wrapRef = useRef(null);
  // Measure the bubble's on-screen rect so the floating menu can anchor to it.
  const handleLong = () => {
    const node = wrapRef.current;
    if (node && node.measureInWindow) {
      node.measureInWindow((x, y, width, height) => onLongPress && onLongPress({ x, y, width, height }));
    } else {
      onLongPress && onLongPress(null);
    }
  };
  if (deleted) {
    return (
      <View style={[styles.mineWrap, grouped && styles.groupedTight, lifted && styles.liftedReset]}>
        <View style={[styles.tombstoneBubble, lifted && styles.bubbleLift]}>
          <Text style={styles.tombstoneText}>This message was deleted</Text>
        </View>
        <Text style={styles.timeRight}>{time}</Text>
      </View>
    );
  }
  const bubble = (
    <View style={[styles.mineBubble, imageUrl && { marginTop: 4 }, sending && { opacity: 0.7 }, lifted && styles.bubbleLift]}>
      <MessageText body={body} mentionNames={mentionNames} baseStyle={styles.mineText} mineStyle styles={styles} />
    </View>
  );
  return (
    <View ref={wrapRef} collapsable={false} style={[styles.mineWrap, grouped && styles.groupedTight, lifted && styles.liftedReset]}>
      {imageUrl ? (
        <Pressable
          onPress={() => (failed ? onRetry() : onPressImage(imageUrl))}
          onLongPress={handleLong}
          delayLongPress={300}
          style={[styles.imageWrapMine, sending && { opacity: 0.7 }, lifted && styles.bubbleLift]}
        >
          <Image source={{ uri: imageUrl }} style={styles.msgImage} />
          {sending ? (
            <View style={styles.imageSendingOverlay}>
              <ActivityIndicator size="small" color="#fff" />
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {hasText ? (
        <Pressable onPress={failed ? onRetry : undefined} onLongPress={handleLong} delayLongPress={300}>
          {bubble}
        </Pressable>
      ) : null}
      {failed ? (
        <Pressable onPress={onRetry} hitSlop={6}>
          <Text style={styles.failedText}>Failed — tap to retry</Text>
        </Pressable>
      ) : (
        <Text style={styles.timeRight}>{sending ? 'Sending…' : time}</Text>
      )}
    </View>
  );
}

function TheirBubble({ body, imageUrl, time, name, userId, photo, isLeader, onPressImage, mentionNames, showHeader, grouped, onLongPress, deleted, lifted, colors, styles }) {
  const palette = colorForUser(userId);
  const hasText = !!(body && body.trim());
  const wrapRef = useRef(null);
  const handleLong = () => {
    const node = wrapRef.current;
    if (node && node.measureInWindow) {
      node.measureInWindow((x, y, width, height) => onLongPress && onLongPress({ x, y, width, height }));
    } else {
      onLongPress && onLongPress(null);
    }
  };
  const Header = () => (
    showHeader ? (
      photo ? (
        <Image source={{ uri: photo }} style={styles.msgAvatarImg} />
      ) : (
        <View style={[styles.msgAvatar, { backgroundColor: palette.bg }]}>
          <Text style={[styles.msgAvatarText, { color: palette.text }]}>{getInitials(name)}</Text>
        </View>
      )
    ) : (
      <View style={styles.avatarSpacer} />
    )
  );
  if (deleted) {
    return (
      <View style={[styles.theirRow, grouped && styles.groupedTight, lifted && styles.liftedReset]}>
        <Header />
        <View style={styles.theirCol}>
          {showHeader && (
            <View style={styles.nameRow}>
              <Text style={[styles.senderName, isLeader && { color: colors.amberD }]}>{name}</Text>
              {isLeader && (
                <View style={styles.leaderBadge}>
                  <Text style={styles.leaderBadgeText}>LEADER</Text>
                </View>
              )}
            </View>
          )}
          <View style={[styles.tombstoneBubble, lifted && styles.bubbleLift]}>
            <Text style={styles.tombstoneText}>This message was deleted</Text>
          </View>
          <Text style={styles.timeLeft}>{time}</Text>
        </View>
      </View>
    );
  }
  return (
    <View ref={wrapRef} collapsable={false} style={[styles.theirRow, grouped && styles.groupedTight, lifted && styles.liftedReset]}>
      {showHeader ? (
        photo ? (
          <Image source={{ uri: photo }} style={styles.msgAvatarImg} />
        ) : (
          <View style={[styles.msgAvatar, { backgroundColor: palette.bg }]}>
            <Text style={[styles.msgAvatarText, { color: palette.text }]}>{getInitials(name)}</Text>
          </View>
        )
      ) : (
        <View style={styles.avatarSpacer} />
      )}
      <View style={styles.theirCol}>
        {showHeader && (
          <View style={styles.nameRow}>
            <Text style={[styles.senderName, isLeader && { color: colors.amberD }]}>{name}</Text>
            {isLeader && (
              <View style={styles.leaderBadge}>
                <Text style={styles.leaderBadgeText}>LEADER</Text>
              </View>
            )}
          </View>
        )}
        {imageUrl ? (
          <Pressable
            onPress={() => onPressImage(imageUrl)}
            onLongPress={handleLong}
            delayLongPress={300}
            style={[styles.imageWrapTheir, lifted && styles.bubbleLift]}
          >
            <Image source={{ uri: imageUrl }} style={styles.msgImage} />
          </Pressable>
        ) : null}
        {hasText ? (
          <Pressable onLongPress={handleLong} delayLongPress={300}>
            <View style={[styles.theirBubble, imageUrl && { marginTop: 4 }, lifted && styles.bubbleLift]}>
              <MessageText body={body} mentionNames={mentionNames} baseStyle={styles.theirText} styles={styles} />
            </View>
          </Pressable>
        ) : null}
        <Text style={styles.timeLeft}>{time}</Text>
      </View>
    </View>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
    borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerName: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  headerSub: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },

  scrollContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 4 },

  emptyFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 10 },
  emptyText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },

  dateRow: { alignItems: 'center', marginVertical: 10 },
  dateText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3, letterSpacing: 0.5 },

  newRow: { alignItems: 'center', marginVertical: 8 },
  newText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.posText, letterSpacing: 0.5 },

  systemRow: { alignItems: 'center', marginVertical: 6 },
  systemPill: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    maxWidth: '85%',
  },
  // System/info pill text: fixed dark grey so it's clearly readable (not near-white).
  systemText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: '#444444', textAlign: 'center' },
  // 'payout' → subtle positive accent (light green tint + success-green text).
  systemPillPayout: { backgroundColor: colors.greenSub, borderColor: colors.greenB },
  systemTextPayout: { color: colors.posText },

  /* mine (right) */
  mineWrap: { alignItems: 'flex-end', marginTop: 8, marginBottom: 2 },
  // Grouped continuation (same sender, within the window) tucks closer.
  groupedTight: { marginTop: 2 },
  // Keeps a grouped "their" bubble aligned under the group's avatar.
  avatarSpacer: { width: 30 },
  failedText: { marginTop: 3, marginRight: 4, fontFamily: fonts.bodySemiBold, fontSize: 10.5, color: colors.redD },
  mineBubble: {
    maxWidth: '78%',
    backgroundColor: colors.green,
    borderRadius: 16, borderBottomRightRadius: 4,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  // Text inside green (mine) bubble — must use onGreen so it's always readable
  mineText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.onGreen, lineHeight: 19 },
  timeRight: { marginTop: 3, marginRight: 4, fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },

  /* theirs (left) */
  theirRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8, marginBottom: 2 },
  msgAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  msgAvatarImg: { width: 30, height: 30, borderRadius: 15, marginTop: 18 },
  msgAvatarText: { fontFamily: fonts.bodyBold, fontSize: 10 },
  theirCol: { flex: 1, alignItems: 'flex-start' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  senderName: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink },
  leaderBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, backgroundColor: colors.amberSub },
  leaderBadgeText: { fontFamily: fonts.bodyBold, fontSize: 8, color: colors.amberD, letterSpacing: 0.5 },
  theirBubble: {
    maxWidth: '90%',
    backgroundColor: colors.surface,
    borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  // Text inside incoming bubble on surface — uses ink (readable on surface in both themes)
  theirText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, lineHeight: 19 },
  timeLeft: { marginTop: 3, marginLeft: 4, fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },

  /* image messages */
  imageWrapMine: { borderRadius: 16, borderBottomRightRadius: 4, overflow: 'hidden' },
  imageWrapTheir: { borderRadius: 16, borderTopLeftRadius: 4, overflow: 'hidden' },
  msgImage: { width: 210, height: 210, backgroundColor: colors.surface },

  /* image "sending" overlay (optimistic upload in progress) */
  imageSendingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
  },

  /* composer */
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    paddingHorizontal: 14, paddingTop: 10,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
    backgroundColor: colors.bg,
  },
  composerCircleBtn: {
    width: 38, height: 38, borderRadius: 19,
    borderWidth: 1, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 2,
  },
  input: {
    flex: 1, maxHeight: 110, minHeight: 38,
    borderRadius: 19, paddingHorizontal: 16, paddingTop: 9, paddingBottom: 9,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink,
  },
  sendBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center', marginBottom: 2,
  },
  sendBtnDisabled: { backgroundColor: colors.greenB },

  /* character counter */
  counterWrap: { alignItems: 'flex-end', paddingHorizontal: 16, paddingBottom: 2 },
  counterText: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  counterTextMax: { color: colors.redD },

  /* @mention picker */
  mentionPanel: {
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  mentionRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS,
  },
  mentionAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  mentionAvatarImg: { width: 36, height: 36, borderRadius: 18 },
  mentionInitials: { fontFamily: fonts.bodyBold, fontSize: 13 },
  mentionName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  mentionSub: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  mentionAt: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink3 },

  /* @mention token inside a bubble */
  mentionToken: { fontFamily: fonts.bodyBold, color: colors.blueD },
  // In mine (green) bubble the mention token must be dark enough to read on green
  mentionTokenMine: { color: colors.onGreen },

  /* emoji panel */
  emojiPanel: {
    height: 250,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  emojiGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: 12, paddingTop: 12,
  },
  emojiCell: { width: '12.5%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 26 },

  /* inline typing indicator */
  typingRow: { alignItems: 'flex-start', marginTop: 6, marginBottom: 2 },
  typingBubble: {
    backgroundColor: colors.surface,
    borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  typingText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, fontStyle: 'italic' },

  /* attach bottom sheet */
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(10,12,11,0.5)', justifyContent: 'flex-end' },
  sheetCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: 10, paddingHorizontal: 16,
  },
  sheetGrabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 14 },
  sheetTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 12, marginLeft: 4 },
  sheetRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 8, borderRadius: 14,
  },
  sheetRowPressed: { backgroundColor: 'rgba(0,0,0,0.04)' },
  sheetIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.greenSub,
    alignItems: 'center', justifyContent: 'center',
  },
  /* long-press context menu (iOS-style labeled action card) */
  // Container holds the BlurView; the blur itself obscures the background.
  menuScrim: {
    ...StyleSheet.absoluteFillObject,
  },
  // Faint tint over the blur so the white card pops and details read even less.
  menuScrimTint: { backgroundColor: 'rgba(0,0,0,0.15)' },
  // Subtle lift for the held bubble copy floating above the scrim.
  bubbleLift: {
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  // The lifted copy is absolutely positioned at the bubble's measured rect, which
  // already excludes margin — so drop the wrapper's own margins to land exactly
  // on top of the original (no doubled/offset bubble behind the scrim).
  liftedReset: { marginTop: 0, marginBottom: 0 },
  // Outer: white surface + soft shadow (no overflow, so the shadow isn't clipped).
  menuCard: {
    position: 'absolute',
    borderRadius: 16,
    backgroundColor: colors.surface,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  // Inner: rounds + clips the rows (pressed tint, dividers) to the card corners.
  menuCardClip: { borderRadius: 16, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, paddingHorizontal: 16, minHeight: 48,
  },
  menuRowDivider: { borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.06)' },
  menuRowPressed: { backgroundColor: 'rgba(0,0,0,0.04)' },
  menuRowLabel: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  menuRowLabelDanger: { color: colors.red },

  /* deleted-message tombstone */
  tombstoneBubble: {
    maxWidth: '85%',
    backgroundColor: colors.elev,
    borderRadius: 16,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  tombstoneText: { fontFamily: fonts.bodyMedium, fontStyle: 'italic', fontSize: 13, color: colors.ink3 },
  sheetRowTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  sheetRowSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },
  sheetCancel: { marginTop: 6, height: 50, borderRadius: 14, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', borderWidth: colors.hairline, borderColor: colors.borderS },
  sheetCancelText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink2 },

  /* full-screen image viewer */
  viewerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  viewerImage: { width: '92%', height: '80%' },
  viewerClose: { position: 'absolute', top: 50, right: 24, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
});
