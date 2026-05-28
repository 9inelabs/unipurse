import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Image, ScrollView, TextInput, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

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

// Soft, faded tints — no gradients. Initials sit in a deeper shade of the hue.
const TINTS = [
  { bg: '#e8f1ff', fg: '#2563eb' },
  { bg: '#e7f8ee', fg: '#1a7a4f' },
  { bg: '#fef1e3', fg: '#b45309' },
  { bg: '#fdebf0', fg: '#be185d' },
  { bg: '#f1ecfe', fg: '#7c3aed' },
  { bg: '#e6f7f5', fg: '#0d9488' },
];
function tintForId(id) {
  if (!id) return TINTS[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join('');
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleChats({ navigation }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'

  const loadData = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) { setRows([]); setLoading(false); return; }

      const { data: myMemberships } = await supabase
        .from('circle_members')
        .select('circle_id, status')
        .eq('user_id', uid);
      const circleIds = (myMemberships || [])
        .filter(m => m.status !== 'removed')
        .map(m => m.circle_id);
      if (circleIds.length === 0) { setRows([]); setLoading(false); return; }

      const { data: circleRows } = await supabase
        .from('circles')
        .select('id, name, avatar_url, archived_at')
        .in('id', circleIds)
        .is('archived_at', null);
      const circlesById = new Map((circleRows || []).map(c => [c.id, c]));
      // only non-archived circles from here on
      const activeCircleIds = (circleRows || []).map(c => c.id);

      // member counts per circle (a detail line)
      const { data: allMembers } = await supabase
        .from('circle_members')
        .select('circle_id, status')
        .in('circle_id', circleIds);
      const memberCountByCircle = new Map();
      (allMembers || []).forEach((m) => {
        if (m.status === 'removed') return;
        memberCountByCircle.set(m.circle_id, (memberCountByCircle.get(m.circle_id) || 0) + 1);
      });

      const { data: msgRows } = await supabase
        .from('circle_messages')
        .select('id, circle_id, user_id, body, image_url, kind, created_at')
        .in('circle_id', circleIds)
        .order('created_at', { ascending: false })
        .limit(600);

      const lastByCircle = new Map();
      (msgRows || []).forEach((m) => {
        if (!lastByCircle.has(m.circle_id)) lastByCircle.set(m.circle_id, m);
      });

      const { data: readRows } = await supabase
        .from('circle_chat_reads')
        .select('circle_id, last_read_at')
        .eq('user_id', uid)
        .in('circle_id', circleIds);
      const lastReadByCircle = new Map(
        (readRows || []).map(r => [r.circle_id, r.last_read_at])
      );

      const unreadByCircle = new Map();
      (msgRows || []).forEach((m) => {
        if (m.user_id === uid) return;
        const lastRead = lastReadByCircle.get(m.circle_id);
        if (!lastRead || new Date(m.created_at) > new Date(lastRead)) {
          unreadByCircle.set(m.circle_id, (unreadByCircle.get(m.circle_id) || 0) + 1);
        }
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

  useFocusEffect(useCallback(() => { setLoading(true); loadData(); }, [loadData]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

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
        <FilterPill label="All" count={rows.length} active={filter === 'all'} onPress={() => setFilter('all')} />
        <FilterPill label="Unread" count={totalUnread} active={filter === 'unread'} onPress={() => setFilter('unread')} />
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

        {filtered.map((row, idx) => (
          <ChatRow
            key={row.id}
            row={row}
            isLast={idx === filtered.length - 1}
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

function FilterPill({ label, count, active, onPress }) {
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

function ChatRow({ row, isLast, onPress }) {
  const hasUnread = row.unread > 0;
  const tint = tintForId(row.id);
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
            <Text style={[styles.avatarInitials, { color: tint.fg }]}>{getInitials(row.name)}</Text>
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

      {/* Hairline divider, inset to align under the text */}
      {!isLast && <View style={styles.divider} />}
    </Pressable>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const AV = 46; // avatar size

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.5 },
  headerSub: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },

  searchWrap: {
    marginHorizontal: 20, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, height: 46, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
  },
  searchInput: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, paddingVertical: 0 },

  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginBottom: 4 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, height: 34, borderRadius: 17,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.borderS,
  },
  pillActive: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink2 },
  pillTextActive: { color: colors.ink },
  pillCount: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: '#e3e3e3', alignItems: 'center', justifyContent: 'center' },
  pillCountActive: { backgroundColor: 'rgba(0,0,0,0.18)' },
  pillCountText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink2 },
  pillCountTextActive: { color: colors.ink },

  // single surface card holding all rows = cleaner, more "list" than floating cards
  listContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, flexGrow: 1 },

  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 90, gap: 8 },
  emptyIcon: {
    width: 60, height: 60, borderRadius: 20, marginBottom: 6,
    backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.borderS,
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
    backgroundColor: '#22c55e', borderWidth: 2.5, borderColor: colors.bg,
  },

  body: { flex: 1, gap: 3 },
  line1: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  time: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  timeUnread: { fontFamily: fonts.bodyBold, color: '#1a7a4f' },

  line2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  preview: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },
  previewUnread: { fontFamily: fonts.bodySemiBold, color: colors.ink2 },
  previewSystem: { fontStyle: 'italic' },

  unreadBadge: {
    minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6,
    backgroundColor: '#74ff5e', alignItems: 'center', justifyContent: 'center',
  },
  unreadText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink },

  line3: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  metaDivider: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.ink3, marginHorizontal: 3 },
  metaActive: { color: '#1a7a4f', fontFamily: fonts.bodySemiBold },

  divider: {
    position: 'absolute', left: AV + 13, right: 0, bottom: 0, height: 0.5,
    backgroundColor: colors.borderS,
  },
});