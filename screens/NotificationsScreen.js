import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, SectionList, ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

/* ───────────── per-type icon + tint ─────────────
   The translucent tile backgrounds (rgba) read correctly over both the light
   and dark surface, so they stay as-is. Only the saturated icon foreground is
   brightened on dark for contrast. */
function visualFor(type, colors, isDark) {
  const G = isDark ? colors.posText : '#1a7a4f';   // success green
  const R = isDark ? '#ff6b6b' : '#dc2626';        // danger red
  const A = isDark ? colors.amberD : '#b45309';    // warning amber
  const B = isDark ? colors.blueD : '#1568cc';     // info blue
  switch (type) {
    case 'payout_received':
      return { icon: 'shopping-bag', bg: 'rgba(116,255,94,0.18)', color: G };
    case 'contribution_confirmed':
      return { icon: 'check', bg: 'rgba(116,255,94,0.18)', color: G };
    case 'you_missed':
      return { icon: 'alert-triangle', bg: 'rgba(220,38,38,0.12)', color: R };
    case 'member_missed':
      return { icon: 'alert-triangle', bg: 'rgba(245,158,11,0.15)', color: A };
    case 'insurance_protected':
    case 'insurance_restored':
      return { icon: 'shield', bg: 'rgba(116,255,94,0.18)', color: G };
    case 'member_joined':
    case 'invite':
      return { icon: 'users', bg: 'rgba(51,157,255,0.14)', color: B };
    case 'chat':
      return { icon: 'message-circle', bg: 'rgba(51,157,255,0.14)', color: B };
    case 'mention':
      return { icon: 'at-sign', bg: 'rgba(51,157,255,0.14)', color: B };
    case 'trust_score':
      return { icon: 'star', bg: 'rgba(245,158,11,0.18)', color: A };
    case 'reminder':
      return { icon: 'clock', bg: 'rgba(245,158,11,0.15)', color: A };
    default:
      return { icon: 'bell', bg: isDark ? colors.elev : colors.surface, color: colors.ink2 };
  }
}

/* ───────────── official broadcast / announcement detection ─────────────
   Broadcasts come from the admin dashboard and are NOT tied to a circle.
   We can't read the exact `type` string the dashboard writes from the app
   (it's an admin-side concern + RLS-protected), so we detect robustly:
   explicit broadcast types, OR any unknown type that isn't tied to a circle.
   Every per-circle / per-user type the screen already handles stays untouched. */
const KNOWN_TYPES = new Set([
  'payout_received', 'contribution_confirmed', 'you_missed', 'member_missed',
  'insurance_protected', 'insurance_restored', 'member_joined', 'invite',
  'chat', 'mention', 'trust_score', 'reminder',
]);

function isAnnouncement(n) {
  const t = (n.type || '').toLowerCase();
  if (t === 'broadcast' || t === 'announcement' || t === 'admin') return true;
  // Robust fallback: not a known circle/user type AND not tied to a circle.
  if (!KNOWN_TYPES.has(n.type) && !n.circle_id) return true;
  return false;
}

// Announcements always live under "System", regardless of the stored category.
function categoryOf(n) {
  return isAnnouncement(n) ? 'system' : n.category;
}

/* ───────────── time + date grouping ───────────── */
function relTime(iso) {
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

function groupLabel(iso) {
  const d = new Date(iso); d.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - d) / 86400000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'payments', label: 'Payments' },
  { key: 'circles', label: 'Circles' },
  { key: 'system', label: 'System' },
];

export default function NotificationsScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) { setRows([]); setLoading(false); return; }
      const { data } = await supabase
        .from('notifications')
        .select('id, user_id, created_at, read_at, title, body, type, category, circle_id, target_screen, target_params')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(200);
      const list = data || [];

      // Opening the screen clears the unread count: mark every unread item read
      // in ONE update — only when there's at least one unread (no needless write).
      const hasUnread = list.some((r) => !r.read_at);
      if (hasUnread) {
        const now = new Date().toISOString();
        setRows(list.map((r) => (r.read_at ? r : { ...r, read_at: now })));
        try { await supabase.rpc('mark_all_notifications_read'); }
        catch (e) { console.error('[Notifications] mark all read on open failed:', e); }
      } else {
        setRows(list);
      }
    } catch (e) {
      console.error('[Notifications] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const counts = useMemo(() => {
    const c = { all: 0, payments: 0, circles: 0, system: 0 };
    rows.forEach(r => {
      if (!r.read_at) {
        c.all += 1;
        const cat = categoryOf(r);
        if (c[cat] !== undefined) c[cat] += 1;
      }
    });
    return c;
  }, [rows]);

  const filtered = useMemo(
    () => (filter === 'all' ? rows : rows.filter(r => categoryOf(r) === filter)),
    [rows, filter]
  );

  // group into ordered sections
  const sections = useMemo(() => {
    const map = new Map();
    filtered.forEach(r => {
      const label = groupLabel(r.created_at);
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(r);
    });
    return [...map.entries()].map(([label, items]) => ({ label, items, data: items }));
  }, [filtered]);

  const markAllRead = async () => {
    setRows(prev => prev.map(r => (r.read_at ? r : { ...r, read_at: new Date().toISOString() })));
    try { await supabase.rpc('mark_all_notifications_read'); }
    catch (e) { console.error('[Notifications] mark all failed:', e); }
  };

  const open = async (n) => {
    // Mark read in the DB first so the count + dot are correct when we return.
    const now = new Date().toISOString();
    if (!n.read_at) {
      setRows(prev => prev.map(r => (r.id === n.id ? { ...r, read_at: now } : r)));
      try {
        await supabase.from('notifications').update({ read_at: now }).eq('id', n.id);
      } catch (e) {
        console.error('[Notifications] mark read failed:', e);
      }
    }
    // Official UniPurse announcements aren't tied to a circle — open the detail screen.
    if (isAnnouncement(n)) {
      navigation.navigate('NotificationDetail', { notification: { ...n, read_at: n.read_at || now } });
      return;
    }
    if (n.target_screen) {
      navigation.navigate(n.target_screen, n.target_params || {});
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.iconBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifications</Text>
        <Pressable onPress={markAllRead} hitSlop={8}>
          <Text style={styles.markRead}>Mark all read</Text>
        </Pressable>
      </View>

      {/* Filter pills */}
      <Reveal index={0}>
        <View style={styles.filterBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {FILTERS.map(f => {
              const active = filter === f.key;
              const count = counts[f.key] || 0;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => setFilter(f.key)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{f.label}</Text>
                  {count > 0 && (
                    <View style={[styles.pillCount, active && styles.pillCountActive]}>
                      <Text style={[styles.pillCountText, active && styles.pillCountTextActive]}>{count}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Reveal>

      <SectionList
        sections={sections}
        keyExtractor={n => n.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />
        }
        ListHeaderComponent={
          loading && rows.length === 0 ? (
            <View style={styles.centerPad}><ActivityIndicator color={colors.green} /></View>
          ) : null
        }
        ListEmptyComponent={
          !(loading && rows.length === 0) ? (
            <View style={styles.emptyWrap}>
              <Feather name="bell" size={28} color={colors.ink3} />
              <Text style={styles.emptyText}>You're all caught up.</Text>
            </View>
          ) : null
        }
        renderSectionHeader={({ section }) => (
          <Text style={styles.groupLabel}>{section.label}</Text>
        )}
        renderItem={({ item: n }) => (
          <NotificationRow n={n} onPress={() => open(n)} />
        )}
      />
    </SafeAreaView>
  );
}

function NotificationRow({ n, onPress }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const announcement = isAnnouncement(n);
  const v = visualFor(n.type, colors, isDark);
  const unread = !n.read_at;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        unread && styles.rowUnread,
        pressed && { opacity: 0.85 },
      ]}
    >
      {announcement ? (
        <View style={[styles.iconTile, styles.logoTile]}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logoMark}
            resizeMode="contain"
          />
        </View>
      ) : (
        <View style={[styles.iconTile, { backgroundColor: v.bg }]}>
          <Feather name={v.icon} size={18} color={v.color} />
        </View>
      )}

      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={2}>{n.title}</Text>
        {!!n.body && <Text style={styles.body} numberOfLines={3}>{n.body}</Text>}
      </View>

      <View style={styles.rightCol}>
        <Text style={styles.time}>{relTime(n.created_at)}</Text>
        {unread && <View style={styles.unreadDot} />}
      </View>
    </Pressable>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: 12,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },
  markRead: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.posText },

  filterBar: { maxHeight: 52 },
  filterRow: { paddingHorizontal: 20, paddingVertical: 8, gap: 8, alignItems: 'center' },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center',
    paddingHorizontal: 14, height: 36, borderRadius: 18,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  pillActive: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink2 },
  pillTextActive: { color: colors.onGreen },
  pillCount: {
    minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9,
    backgroundColor: colors.elev, alignItems: 'center', justifyContent: 'center',
  },
  pillCountActive: { backgroundColor: 'rgba(0,0,0,0.18)' },
  pillCountText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink2 },
  pillCountTextActive: { color: colors.onGreen },

  listContent: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 30 },
  centerPad: { paddingTop: 50, alignItems: 'center' },
  emptyWrap: { paddingTop: 80, alignItems: 'center', gap: 12 },
  emptyText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },

  groupLabel: {
    fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.ink3,
    marginTop: 14, marginBottom: 8,
  },

  row: {
    flexDirection: 'row', gap: 12, padding: 14, marginBottom: 8,
    borderRadius: 16, backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  rowUnread: { backgroundColor: 'rgba(116,255,94,0.08)', borderColor: 'rgba(116,255,94,0.25)' },

  iconTile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  logoTile: { backgroundColor: colors.greenSub, borderWidth: colors.hairline, borderColor: colors.greenB },
  logoMark: { width: 24, height: 24 },

  title: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  body: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 17 },

  rightCol: { alignItems: 'flex-end', justifyContent: 'space-between', minHeight: 38 },
  time: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
});