import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Image, ScrollView, TextInput, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { colorForUser, getInitials } from '../lib/chatUI';
import { getInboxCache, setInboxCache } from '../lib/chatCache';

/* ───────────────────────────── helpers ───────────────────────────── */

function relativeTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const msgDay = new Date(d); msgDay.setHours(0, 0, 0, 0);
  const diffDays = Math.round((dayStart - msgDay) / 86400000);
  if (diffDays === 0) {
    return d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  }
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString('en-GB', { weekday: 'short' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleChats({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'

  // Live state for the realtime handler (refs avoid re-subscribing).
  const uidRef = useRef(null);
  const circleIdsRef = useRef(new Set());           // circles we're showing
  const lastReadByCircleRef = useRef(new Map());    // circle_id -> last_read_at
  const nameByIdRef = useRef(new Map());            // user_id -> first_name (cache)

  const loadData = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      uidRef.current = uid || null;
      if (!uid) { setRows([]); setLoading(false); return; }

      const { data: myMemberships } = await supabase
        .from('circle_members')
        .select('circle_id, status')
        .eq('user_id', uid);
      const circleIds = (myMemberships || [])
        .filter(m => m.status !== 'removed')
        .map(m => m.circle_id);
      if (circleIds.length === 0) {
        circleIdsRef.current = new Set();
        setRows([]); setLoading(false); return;
      }

      // Circle metadata, all members (for counts), and read markers — independent.
      const [circleRowsRes, allMembersRes, readRowsRes] = await Promise.all([
        supabase.from('circles').select('id, name, avatar_url, archived_at, interval_days')
          .in('id', circleIds).is('archived_at', null),
        supabase.from('circle_members').select('circle_id, status').in('circle_id', circleIds),
        supabase.from('circle_chat_reads').select('circle_id, last_read_at')
          .eq('user_id', uid).in('circle_id', circleIds),
      ]);

      const circleRows = circleRowsRes?.data || [];
      const circlesById = new Map(circleRows.map(c => [c.id, c]));
      const activeCircleIds = circleRows.map(c => c.id);

      const memberCountByCircle = new Map();
      (allMembersRes?.data || []).forEach((m) => {
        if (m.status === 'removed') return;
        memberCountByCircle.set(m.circle_id, (memberCountByCircle.get(m.circle_id) || 0) + 1);
      });

      const lastReadByCircle = new Map(
        (readRowsRes?.data || []).map(r => [r.circle_id, r.last_read_at])
      );

      // Per-circle latest message + unread count — bounded queries instead of
      // pulling the last 600 rows across ALL circles and de-duping client-side
      // (which could miss a circle's latest message once the cap is hit).
      const perCircle = await Promise.all(activeCircleIds.map(async (cid) => {
        const lastRead = lastReadByCircle.get(cid) || null;
        let countQ = supabase
          .from('circle_messages')
          .select('id', { count: 'exact', head: true })
          .eq('circle_id', cid)
          .neq('user_id', uid);
        if (lastRead) countQ = countQ.gt('created_at', lastRead);
        const [lastRes, countRes] = await Promise.all([
          supabase.from('circle_messages')
            .select('id, circle_id, user_id, body, image_url, kind, created_at')
            .eq('circle_id', cid)
            .order('created_at', { ascending: false })
            .limit(1),
          countQ,
        ]);
        return { cid, last: lastRes?.data?.[0] || null, unread: countRes?.count || 0 };
      }));

      const lastByCircle = new Map();
      const unreadByCircle = new Map();
      perCircle.forEach(({ cid, last, unread }) => {
        if (last) lastByCircle.set(cid, last);
        unreadByCircle.set(cid, unread);
      });

      const senderIds = [...new Set(
        [...lastByCircle.values()].map(m => m.user_id).filter(Boolean)
      )];
      const nameById = new Map();
      if (senderIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, first_name')
          .in('id', senderIds);
        (profileRows || []).forEach(p => nameById.set(p.id, p.first_name || 'Member'));
      }

      // Publish to refs so the realtime handler can update rows live.
      circleIdsRef.current = new Set(activeCircleIds);
      lastReadByCircleRef.current = lastReadByCircle;
      nameByIdRef.current = nameById;

      const built = activeCircleIds.map((cid) => {
        const circle = circlesById.get(cid);
        const last = lastByCircle.get(cid) || null;

        let prefix = '';
        let preview = 'No messages yet';
        let isSystem = false;
        if (last) {
          if (last.kind === 'system') {
            isSystem = true;
            preview = last.body;
          } else {
            const mine = last.user_id === uid;
            prefix = mine ? 'You: ' : `${nameById.get(last.user_id) || 'Member'}: `;
            if (last.image_url && !(last.body && last.body.trim())) preview = '📷 Photo';
            else preview = last.body || '';
          }
        }

        const activeRecent = last
          ? (Date.now() - new Date(last.created_at).getTime()) < 60 * 60 * 1000
          : false;

        return {
          id: cid,
          name: circle?.name || 'Circle',
          avatarUrl: circle?.avatar_url || null,
          memberCount: memberCountByCircle.get(cid) || 0,
          prefix,
          preview,
          previewBody: last?.body || '',
          isSystem,
          activeRecent,
          time: last?.created_at || null,
          unread: unreadByCircle.get(cid) || 0,
        };
      });

      built.sort((a, b) => {
        if (!a.time && !b.time) return a.name.localeCompare(b.name);
        if (!a.time) return 1;
        if (!b.time) return -1;
        return new Date(b.time) - new Date(a.time);
      });

      setRows(built);
    } catch (e) {
      console.error('[CircleChats] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // Cache-first: paint the last-known inbox instantly (no spinner) while the
  // fresh fetch runs in the background. Only true first-run shows the loading state.
  useEffect(() => {
    let alive = true;
    getInboxCache().then((cached) => {
      if (alive && cached && cached.length) {
        setRows(cached);
        setLoading(false);
      }
    });
    return () => { alive = false; };
  }, []);

  // Write-through: persist whenever rows change (fresh fetch or realtime update).
  useEffect(() => {
    if (rows.length) setInboxCache(rows);
  }, [rows]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  // Apply a single incoming message to the inbox rows live (preview + unread +
  // ordering) without a full reload.
  const applyIncoming = useCallback(async (m) => {
    if (!m || !circleIdsRef.current.has(m.circle_id)) return;
    const uid = uidRef.current;

    let prefix = '';
    let preview = '';
    let isSystem = false;
    if (m.kind === 'system') {
      isSystem = true;
      preview = m.body;
    } else if (m.user_id === uid) {
      prefix = 'You: ';
      preview = (m.image_url && !(m.body && m.body.trim())) ? '📷 Photo' : (m.body || '');
    } else {
      let nm = nameByIdRef.current.get(m.user_id);
      if (!nm) {
        const { data: prof } = await supabase
          .from('profiles').select('first_name').eq('id', m.user_id).single();
        nm = prof?.first_name || 'Member';
        nameByIdRef.current.set(m.user_id, nm);
      }
      prefix = `${nm}: `;
      preview = (m.image_url && !(m.body && m.body.trim())) ? '📷 Photo' : (m.body || '');
    }

    setRows((prev) => {
      const next = prev.map((r) => {
        if (r.id !== m.circle_id) return r;
        const lastRead = lastReadByCircleRef.current.get(m.circle_id);
        const isUnread = m.user_id !== uid && (!lastRead || new Date(m.created_at) > new Date(lastRead));
        return {
          ...r,
          prefix, preview, previewBody: m.body || '', isSystem,
          time: m.created_at, activeRecent: true,
          unread: isUnread ? (r.unread || 0) + 1 : r.unread,
        };
      });
      next.sort((a, b) => {
        if (!a.time && !b.time) return a.name.localeCompare(b.name);
        if (!a.time) return 1;
        if (!b.time) return -1;
        return new Date(b.time) - new Date(a.time);
      });
      return next;
    });
  }, []);

  // Live inbox: subscribe to all circle_messages inserts (RLS scopes them to our
  // circles); applyIncoming ignores any circle we're not currently showing.
  useEffect(() => {
    const channel = supabase
      .channel('inbox_messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'circle_messages' },
        ({ new: row }) => { applyIncoming(row); }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [applyIncoming]);

  const markAllAsRead = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) return;

      // Build one upsert payload covering every circle that currently has unread messages.
      // Single round-trip — much faster than per-circle writes.
      const nowIso = new Date().toISOString();
      const payload = rows
        .filter(r => r.unread > 0)
        .map(r => ({ user_id: uid, circle_id: r.id, last_read_at: nowIso }));

      if (payload.length === 0) return;

      const { error } = await supabase
        .from('circle_chat_reads')
        .upsert(payload, { onConflict: 'user_id,circle_id' });
      if (error) throw error;

      // Optimistic local update so the badges disappear immediately.
      setRows(prev => prev.map(r => ({ ...r, unread: 0 })));
    } catch (e) {
      console.error('[CircleChats] markAllAsRead failed:', e);
    }
  }, [rows]);

  const totalUnread = useMemo(
    () => rows.reduce((s, r) => s + (r.unread > 0 ? 1 : 0), 0),
    [rows]
  );

  const filtered = useMemo(() => {
    let list = rows;
    if (filter === 'unread') list = list.filter(r => r.unread > 0);
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(r =>
        r.name.toLowerCase().includes(q) || r.previewBody.toLowerCase().includes(q)
      );
    }
    return list;
  }, [rows, query, filter]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Messages</Text>
          <Text style={styles.headerSub}>
            {rows.length} circle{rows.length === 1 ? '' : 's'}
            {totalUnread > 0 ? ` · ${totalUnread} unread` : ''}
          </Text>
        </View>
        {totalUnread > 0 && (
          <Pressable
            onPress={markAllAsRead}
            hitSlop={8}
            style={({ pressed }) => [styles.markReadBtn, pressed && { opacity: 0.7 }]}
          >
            <Feather name="check-circle" size={13} color={colors.posText} />
            <Text style={styles.markReadText}>Mark all read</Text>
          </Pressable>
        )}
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Feather name="search" size={16} color={colors.ink3} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search messages"
          placeholderTextColor={colors.ink3}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Feather name="x" size={15} color={colors.ink3} />
          </Pressable>
        )}
      </View>

      {/* Filter pills */}
      <View style={styles.filterRow}>
        <FilterPill label="All" count={rows.length} active={filter === 'all'} onPress={() => setFilter('all')} colors={colors} styles={styles} />
        <FilterPill label="Unread" count={totalUnread} active={filter === 'unread'} onPress={() => setFilter('unread')} colors={colors} styles={styles} />
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />
        }
      >
        {!loading && filtered.length === 0 && (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <Feather name="message-circle" size={24} color={colors.ink3} />
            </View>
            <Text style={styles.emptyTitle}>
              {query ? 'No matches' : filter === 'unread' ? 'All caught up' : 'No conversations yet'}
            </Text>
            <Text style={styles.emptyBody}>
              {query
                ? 'Try a different search term.'
                : filter === 'unread'
                ? "You've read everything. Nice."
                : 'Your circle chats will appear here.'}
            </Text>
          </View>
        )}

        {filtered.map((row) => (
          <ChatRow
            key={row.id}
            row={row}
            colors={colors}
            styles={styles}
            onPress={() =>
              navigation.navigate('ChatDetail', {
                circleId: row.id,
                circleName: row.name,
                avatarUrl: row.avatarUrl,
              })
            }
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function FilterPill({ label, count, active, onPress, colors, styles }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.pill, active && styles.pillActive, pressed && { opacity: 0.85 }]}
    >
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
      {count > 0 && (
        <View style={[styles.pillCount, active && styles.pillCountActive]}>
          <Text style={[styles.pillCountText, active && styles.pillCountTextActive]}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

function ChatRow({ row, onPress, colors, styles }) {
  const hasUnread = row.unread > 0;
  const tint = colorForUser(row.id);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: 'rgba(0,0,0,0.025)' }]}
    >
      {/* Avatar */}
      <View>
        {row.avatarUrl ? (
          <Image source={{ uri: row.avatarUrl }} style={styles.avatarImg} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: tint.bg }]}>
            <Text style={[styles.avatarInitials, { color: tint.text }]}>{getInitials(row.name)}</Text>
          </View>
        )}
        {row.activeRecent && <View style={styles.activeDot} />}
      </View>

      {/* Body */}
      <View style={styles.body}>
        <View style={styles.line1}>
          <Text style={styles.name} numberOfLines={1}>{row.name}</Text>
          <Text style={[styles.time, hasUnread && styles.timeUnread]}>{relativeTime(row.time)}</Text>
        </View>

        <View style={styles.line2}>
          <Text
            style={[styles.preview, hasUnread && styles.previewUnread, row.isSystem && styles.previewSystem]}
            numberOfLines={1}
          >
            {row.prefix}{row.preview}
          </Text>
          {hasUnread ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>{row.unread > 99 ? '99+' : row.unread}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.line3}>
          <Feather name="users" size={11} color={colors.ink3} />
          <Text style={styles.meta}>{row.memberCount} member{row.memberCount === 1 ? '' : 's'}</Text>
          {row.activeRecent && (
            <>
              <View style={styles.metaDivider} />
              <Text style={[styles.meta, styles.metaActive]}>Active</Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const AV = 46; // avatar size

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.5 },
  headerSub: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },

  // Mark-all-read button — appears only when there are unread chats
  markReadBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9,
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
  },
  markReadText: {
    fontFamily: fonts.bodyBold, fontSize: 11.5, color: colors.posText, letterSpacing: -0.1,
  },

  searchWrap: {
    marginHorizontal: 20, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, height: 46, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  searchInput: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, paddingVertical: 0 },

  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginBottom: 4 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, height: 34, borderRadius: 17,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  pillActive: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink2 },
  pillTextActive: { color: colors.onGreen },
  pillCount: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: colors.elev, alignItems: 'center', justifyContent: 'center' },
  pillCountActive: { backgroundColor: 'rgba(0,0,0,0.18)' },
  pillCountText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink2 },
  pillCountTextActive: { color: colors.onGreen },

  // single surface card holding all rows = cleaner, more "list" than floating cards
  listContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, flexGrow: 1 },

  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 90, gap: 8 },
  emptyIcon: {
    width: 60, height: 60, borderRadius: 20, marginBottom: 6,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  emptyBody: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },

  /* row */
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 13,
    paddingVertical: 13,
  },
  avatar: { width: AV, height: AV, borderRadius: AV / 2, alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: AV, height: AV, borderRadius: AV / 2 },
  avatarInitials: { fontFamily: fonts.bodyBold, fontSize: 15 },
  activeDot: {
    position: 'absolute', right: -1, bottom: -1,
    width: 13, height: 13, borderRadius: 7,
    backgroundColor: colors.posText, borderWidth: 2.5, borderColor: colors.bg,
  },

  body: { flex: 1, gap: 3 },
  line1: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  // Circle name — Space Grotesk Bold, solid black.
  name: { flex: 1, fontFamily: fonts.heading, fontSize: 15, color: '#000000' },
  time: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  timeUnread: { fontFamily: fonts.bodyBold, color: colors.posText },

  line2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  // Preview — Inter Medium, grey #444444, never italic (incl. system previews).
  preview: { flex: 1, fontFamily: fonts.bodyRegular, fontSize: 13, color: '#444444' },
  previewUnread: { fontFamily: fonts.bodySemiBold, color: '#000000' },
  previewSystem: {},

  unreadBadge: {
    minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6,
    backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center',
  },
  // Text on green badge — must use onGreen
  unreadText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.onGreen },

  line3: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  metaDivider: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.ink3, marginHorizontal: 3 },
  metaActive: { color: colors.posText, fontFamily: fonts.bodySemiBold },
});
