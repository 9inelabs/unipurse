import { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

/* ───────────────────────────── helpers ───────────────────────────── */

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');
}

// Mask phone like "+234 ••• 4821"
function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return phone;
  const last4 = digits.slice(-4);
  // Try common country code lengths (1–4 digits)
  if (digits.startsWith('234') && digits.length >= 11) return `+234 ••• ${last4}`;
  if (digits.startsWith('1') && digits.length === 11) return `+1 ••• ${last4}`;
  // Generic fallback: take first 1–3 digits as country code
  const cc = digits.length > 10 ? digits.slice(0, digits.length - 10) : digits.slice(0, 1);
  return `+${cc} ••• ${last4}`;
}

// Stable color picker by user_id hash
const AVATAR_PALETTE = [
  { bg: '#74ff5e', text: '#1a7a4f' }, // green
  { bg: '#bfe0ff', text: '#1568cc' }, // blue
  { bg: '#fbcfe8', text: '#be185d' }, // pink
  { bg: '#ddd6fe', text: '#5b21b6' }, // purple
  { bg: '#fed7aa', text: '#b45309' }, // orange
  { bg: '#a7f3d0', text: '#047857' }, // teal
];
function colorForUser(userId) {
  if (!userId) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function formatShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleMembersList({ navigation, route }) {
  const { circleId } = route.params || {};

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [members, setMembers] = useState([]);
  const [viewerId, setViewerId] = useState(null);

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data: userData } = await supabase.auth.getUser();
      setViewerId(userData?.user?.id || null);

      const { data: circleRow, error: circleErr } = await supabase
        .from('circles')
        .select('*')
        .eq('id', circleId)
        .single();
      if (circleErr) throw circleErr;

      const { data: memberRows, error: memberErr } = await supabase
        .from('circle_members')
        .select('id, user_id, role, slot_number, joined_at')
        .eq('circle_id', circleId)
        .order('slot_number', { ascending: true, nullsFirst: false })
        .order('joined_at', { ascending: true });
      if (memberErr) throw memberErr;

      const userIds = (memberRows || []).map((m) => m.user_id);
      let profilesById = new Map();
      if (userIds.length > 0) {
        const { data: profileRows, error: profileErr } = await supabase
          .from('profiles')
          .select('*')
          .in('id', userIds);
        if (profileErr) throw profileErr;
        (profileRows || []).forEach((p) => profilesById.set(p.id, p));
      }

      const currentRound = circleRow.current_round || 1;
      const { data: contribRows, error: contribErr } = await supabase
        .from('contributions')
        .select('member_id, status, paid_at')
        .eq('circle_id', circleId)
        .eq('round_number', currentRound);
      if (contribErr) throw contribErr;

      const contribByMemberId = new Map();
      (contribRows || []).forEach((c) => contribByMemberId.set(c.member_id, c));

      const today = new Date();
      const dueDate = circleRow.next_contribution_date
        ? new Date(circleRow.next_contribution_date)
        : null;
      const isPastDue = dueDate && today > dueDate;

      const merged = (memberRows || []).map((m) => {
        const profile = profilesById.get(m.user_id) || null;
        const contrib = contribByMemberId.get(m.id);
        let paymentStatus = 'due';
        if (contrib?.status === 'paid') paymentStatus = 'paid';
        else if (isPastDue) paymentStatus = 'late';
        return { ...m, profile, paymentStatus };
      });

      setCircle(circleRow);
      setMembers(merged);
    } catch (e) {
      console.error('[CircleMembersList] load failed:', e);
      Alert.alert('Could not load members', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData])
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header
          title="Members"
          subtitle=""
          onBack={() => navigation.goBack()}
          onSearch={() => {}}
        />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading members…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header
          title="Members"
          subtitle=""
          onBack={() => navigation.goBack()}
          onSearch={() => {}}
        />
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Circle not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const cycleInProgress =
    (circle.current_round || 0) >= 1 &&
    circle.status !== 'forming' &&
    circle.status !== 'completed';
  const canManage = !cycleInProgress;

  const handleSearch = () =>
    Alert.alert('Search', 'Member search coming soon.');
  const handleAdd = () => {
    if (!canManage) return;
    Alert.alert('Add member', 'Inviting new members coming soon.');
  };
  const handleManage = () => {
    if (!canManage) return;
    Alert.alert('Manage members', 'Removing or reordering members coming soon.');
  };
  const handleMemberPress = (member) => {
    // Future: navigate to a member profile screen
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Header
        title="Members"
        subtitle={`${circle.name} · ${members.length} member${members.length === 1 ? '' : 's'}`}
        onBack={() => navigation.goBack()}
        onSearch={handleSearch}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {cycleInProgress && (
          <View style={styles.banner}>
            <View style={styles.bannerIcon}>
              <Feather name="lock" size={16} color="#b45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>
                Cycle in progress · Round {circle.current_round} of {circle.member_limit}
              </Text>
              <Text style={styles.bannerSubtitle}>
                Members can't be added or removed mid-cycle.{'\n'}
                Pending changes will apply when the cycle ends
                {circle.next_contribution_date
                  ? ` on ${formatShortDate(circle.next_contribution_date)}`
                  : ''}
                .
              </Text>
            </View>
          </View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionLabel}>
            {members.length} ACTIVE
          </Text>
          <View style={styles.actionGroup}>
            <Pressable
              onPress={handleAdd}
              disabled={!canManage}
              style={({ pressed }) => [
                styles.actionBtn,
                !canManage && styles.actionBtnDisabled,
                pressed && canManage && { opacity: 0.7 },
              ]}
            >
              <Feather
                name="plus"
                size={13}
                color={canManage ? colors.ink : colors.ink3}
              />
              <Text
                style={[
                  styles.actionBtnText,
                  !canManage && styles.actionBtnTextDisabled,
                ]}
              >
                Add
              </Text>
            </Pressable>
            <Pressable
              onPress={handleManage}
              disabled={!canManage}
              style={({ pressed }) => [
                styles.actionBtn,
                !canManage && styles.actionBtnDisabled,
                pressed && canManage && { opacity: 0.7 },
              ]}
            >
              <Feather
                name="trash-2"
                size={12}
                color={canManage ? colors.ink : colors.ink3}
              />
              <Text
                style={[
                  styles.actionBtnText,
                  !canManage && styles.actionBtnTextDisabled,
                ]}
              >
                Manage
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.list}>
          {members.map((m, idx) => (
            <MemberRow
              key={m.id}
              member={m}
              isViewer={m.user_id === viewerId}
              isLast={idx === members.length - 1}
              cycleInProgress={cycleInProgress}
              onPress={() => handleMemberPress(m)}
            />
          ))}
        </View>

        <Text style={[styles.sectionLabel, { marginTop: 24 }]}>PENDING CHANGES</Text>
        <View style={styles.pendingCard}>
          <View style={styles.pendingIcon}>
            <Feather name="info" size={14} color={colors.ink2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pendingTitle}>No pending changes</Text>
            <Text style={styles.pendingSubtitle}>
              Any additions or removals will appear here
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ title, subtitle, onBack, onSearch }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <View style={styles.headerTitleWrap}>
        <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle} numberOfLines={1}>{subtitle}</Text>
        ) : null}
      </View>
      <Pressable onPress={onSearch} hitSlop={8} style={styles.headerIconBtn}>
        <Feather name="search" size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}

function MemberRow({ member, isViewer, isLast, cycleInProgress, onPress }) {
  const fullName =
    `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() ||
    'Member';
  const photoUrl = member.profile?.profile_photo_url;
  const phone = member.profile?.phone_number;
  const trustScore = member.profile?.trust_score;
  const isLeader = member.role === 'leader';

  const palette = colorForUser(member.user_id);

  const metaParts = [];
  if (phone) metaParts.push(maskPhone(phone));
  if (typeof trustScore === 'number') metaParts.push(`Trust ${trustScore}`);
  const metaLine = metaParts.length ? metaParts.join(' · ') : `Slot #${member.slot_number || '—'}`;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.memberRow,
        !isLast && styles.memberRowBorder,
        pressed && { backgroundColor: 'rgba(0,0,0,0.02)' },
      ]}
    >
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
          <Text style={[styles.avatarText, { color: palette.text }]}>
            {getInitials(fullName)}
          </Text>
        </View>
      )}

      <View style={{ flex: 1 }}>
        <View style={styles.nameRow}>
          {isViewer && <Text style={styles.youLabel}>YOU </Text>}
          <Text style={styles.memberName} numberOfLines={1}>{fullName}</Text>
          {isLeader && (
            <View style={styles.leaderBadge}>
              <Feather name="star" size={9} color="#b45309" />
              <Text style={styles.leaderBadgeText}>Leader</Text>
            </View>
          )}
        </View>
        <Text style={styles.metaText} numberOfLines={1}>{metaLine}</Text>
      </View>

      {cycleInProgress && <PaymentPill status={member.paymentStatus} />}
      <Feather
        name="chevron-right"
        size={18}
        color={colors.ink3}
        style={{ marginLeft: 4 }}
      />
    </Pressable>
  );
}

function PaymentPill({ status }) {
  const config =
    {
      paid: {
        bg: 'rgba(116,255,94,0.22)',
        text: '#1a7a4f',
        label: 'Paid',
      },
      late: {
        bg: 'rgba(252,165,165,0.40)',
        text: '#dc2626',
        label: 'Late',
      },
      due: {
        bg: 'rgba(253,224,71,0.40)',
        text: '#a16207',
        label: 'Due',
      },
    }[status] || {
      bg: '#f0f0f0',
      text: '#666',
      label: 'Due',
    };

  return (
    <View style={[styles.pill, { backgroundColor: config.bg }]}>
      <Text style={[styles.pillText, { color: config.text }]}>
        {config.label}
      </Text>
    </View>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink2,
  },
  errorText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink2,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 12,
  },
  headerBackBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1 },
  headerTitle: {
    fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink,
  },
  headerSubtitle: {
    marginTop: 1,
    fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },
  headerIconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },

  banner: {
    padding: 14, borderRadius: 14,
    backgroundColor: 'rgba(252, 211, 77, 0.18)',
    borderWidth: 0.5, borderColor: 'rgba(180, 83, 9, 0.25)',
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
  },
  bannerIcon: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: 'rgba(252, 211, 77, 0.55)',
    alignItems: 'center', justifyContent: 'center',
  },
  bannerTitle: {
    fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink,
  },
  bannerSubtitle: {
    marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink2, lineHeight: 16,
  },

  sectionRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink3, letterSpacing: 0.6,
  },
  actionGroup: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
  },
  actionBtnDisabled: { opacity: 0.5 },
  actionBtnText: {
    fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink,
  },
  actionBtnTextDisabled: { color: colors.ink3 },

  list: {
    marginTop: 10, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS, overflow: 'hidden',
  },
  memberRow: {
    paddingHorizontal: 12, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  memberRowBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.borderS },

  avatar: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 40, height: 40, borderRadius: 20 },
  avatarText: {
    fontFamily: fonts.bodyBold, fontSize: 13,
  },

  nameRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap',
  },
  youLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10,
    color: colors.ink3, letterSpacing: 0.5,
  },
  memberName: {
    flexShrink: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink,
  },
  leaderBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 6, backgroundColor: '#fef3c7',
  },
  leaderBadgeText: {
    fontFamily: fonts.bodyBold, fontSize: 10,
    color: '#b45309',
  },
  metaText: {
    marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink2,
  },

  pill: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 12,
  },
  pillText: {
    fontFamily: fonts.bodyBold, fontSize: 11,
  },

  pendingCard: {
    marginTop: 10, padding: 14, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  pendingIcon: {
    width: 30, height: 30, borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center', justifyContent: 'center',
  },
  pendingTitle: {
    fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink,
  },
  pendingSubtitle: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11.5,
    color: colors.ink2,
  },
});