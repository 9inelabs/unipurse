import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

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

function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return phone;
  const last4 = digits.slice(-4);
  if (digits.startsWith('234') && digits.length >= 11) return `+234 ••• ${last4}`;
  if (digits.startsWith('1') && digits.length === 11) return `+1 ••• ${last4}`;
  const cc = digits.length > 10 ? digits.slice(0, digits.length - 10) : digits.slice(0, 1);
  return `+${cc} ••• ${last4}`;
}

const AVATAR_PALETTE = [
  { bg: '#74ff5e', text: '#1a7a4f' },
  { bg: '#bfe0ff', text: '#1568cc' },
  { bg: '#fbcfe8', text: '#be185d' },
  { bg: '#ddd6fe', text: '#5b21b6' },
  { bg: '#fed7aa', text: '#b45309' },
  { bg: '#a7f3d0', text: '#047857' },
];
function colorForUser(userId) {
  if (!userId) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleMembersList({ navigation, route }) {
  const { circleId } = route.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [members, setMembers] = useState([]);
  const [viewerId, setViewerId] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Must be declared before the early returns below (loading/!circle) — hooks
  // can never run conditionally, or React throws "Rendered more hooks than
  // during the previous render" once the component renders past them.
  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const fullName =
        `${m.profile?.first_name || ''} ${m.profile?.last_name || ''}`.trim() || 'Member';
      return fullName.toLowerCase().includes(q);
    });
  }, [members, searchQuery]);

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
        .select('id, user_id, role, slot_number, joined_at, status')
        .eq('circle_id', circleId)
        .order('slot_number', { ascending: true, nullsFirst: false })
        .order('joined_at', { ascending: true });
      if (memberErr) throw memberErr;

      // Filter out soft-removed members
      const activeMembers = (memberRows || []).filter(
        (m) => m.status !== 'removed'
      );

      const userIds = activeMembers.map((m) => m.user_id);
      let profilesById = new Map();
      if (userIds.length > 0) {
        const { data: profileRows, error: profileErr } = await supabase
          .from('profiles')
          .select('id, first_name, middle_name, last_name, profile_photo_url, trust_score, bvn_verified, nin_verified, bank_verified')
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

      const merged = activeMembers.map((m) => {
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

  useFocusEffect(useCallback(() => {
    setLoading(true);
    loadData();
  }, [loadData]));

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header title="Members" subtitle="" onBack={() => navigation.goBack()} onSearch={() => {}} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading members…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header title="Members" subtitle="" onBack={() => navigation.goBack()} onSearch={() => {}} colors={colors} styles={styles} />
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
  const canRemoveMembers = circle.status === 'forming' || circle.status === 'completed';

  // Check if viewer is leader
  const viewerMember = members.find((m) => m.user_id === viewerId);
  const isLeader = viewerMember?.role === 'leader';

  const openSlots = (circle.member_limit || 0) - members.length;

  const handleSearch = () => {
    setSearchOpen((v) => !v);
    setSearchQuery('');
  };
  const handleAdd = () => {
    if (!canManage) return;
    navigation.navigate('AddMember', { circleId });
  };
  const handleManage = () => {
    if (!canManage) return;
    Alert.alert('Manage members', 'Removing or reordering members coming soon.');
  };
  const handleMemberPress = (member) => {
    navigation.navigate('MemberDetail', {
      userId: member.user_id,
      memberId: member.id,
      circleId,
    });
  };
  const handleDeleteMember = (member) => {
    navigation.navigate('RemoveMember', {
      memberId: member.id,
      userId: member.user_id,
      circleId,
    });
  };

  const visibleMembers = searchOpen ? filteredMembers : members;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <Header
          title="Members"
          subtitle={`${circle.name} · ${members.length} member${members.length === 1 ? '' : 's'}`}
          onBack={() => navigation.goBack()}
          onSearch={handleSearch}
          searchOpen={searchOpen}
          colors={colors}
          styles={styles}
        />
      </Reveal>

      {searchOpen && (
        <View style={styles.searchInputWrap}>
          <Feather name="search" size={16} color={colors.ink3} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search members by name"
            placeholderTextColor={colors.ink3}
            autoCorrect={false}
            autoFocus
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Feather name="x-circle" size={16} color={colors.ink3} />
            </Pressable>
          )}
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {cycleInProgress && (
          <Reveal index={1}>
            <View style={styles.banner}>
              <View style={styles.bannerIcon}>
                <Feather name="lock" size={16} color="#b45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>
                  Cycle in progress · Round {circle.current_round} of {circle.member_limit}
                </Text>
                <Text style={styles.bannerSubtitle}>
                  Members can't be added or removed mid-cycle.
                </Text>
              </View>
            </View>
          </Reveal>
        )}

        <Reveal index={2}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionLabel}>{members.length} ACTIVE</Text>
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
                <Feather name="plus" size={13} color={canManage ? colors.ink : colors.ink3} />
                <Text style={[styles.actionBtnText, !canManage && styles.actionBtnTextDisabled]}>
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
                <Feather name="trash-2" size={12} color={canManage ? colors.ink : colors.ink3} />
                <Text style={[styles.actionBtnText, !canManage && styles.actionBtnTextDisabled]}>
                  Manage
                </Text>
              </Pressable>
            </View>
          </View>
        </Reveal>

        <Reveal index={3}>
          {searchOpen && searchQuery.length > 0 && filteredMembers.length === 0 ? (
            <View style={styles.searchEmptyWrap}>
              <Text style={styles.searchEmptyText}>
                No members match "{searchQuery}"
              </Text>
            </View>
          ) : (
            <View style={styles.cardList}>
              {visibleMembers.map((m) => {
                const isSelf = m.user_id === viewerId;
                const showDelete = isLeader && canRemoveMembers && !isSelf;
                return (
                  <MemberCard
                    key={m.id}
                    member={m}
                    isViewer={isSelf}
                    cycleInProgress={cycleInProgress}
                    showDelete={showDelete}
                    onPress={() => handleMemberPress(m)}
                    onDelete={() => handleDeleteMember(m)}
                    colors={colors}
                    styles={styles}
                  />
                );
              })}
            </View>
          )}
        </Reveal>

        {openSlots > 0 && (
          <Reveal index={4}>
            <View style={styles.emptySlots}>
              <Feather name="user-plus" size={16} color={colors.ink2} />
              <Text style={styles.emptySlotsText}>
                {openSlots} slot{openSlots === 1 ? '' : 's'} open · Waiting for members to join
              </Text>
            </View>
          </Reveal>
        )}

        {cycleInProgress && (
          <Reveal index={5}>
            <View style={styles.legend}>
              <Text style={styles.legendTitle}>STATUS LEGEND</Text>
              <View style={styles.legendRow}>
                <PaymentPill status="paid" />
                <Text style={styles.legendText}>Contribution received</Text>
              </View>
              <View style={styles.legendRow}>
                <PaymentPill status="due" />
                <Text style={styles.legendText}>Awaiting contribution</Text>
              </View>
              <View style={styles.legendRow}>
                <PaymentPill status="late" />
                <Text style={styles.legendText}>Past the due date</Text>
              </View>
            </View>
          </Reveal>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ title, subtitle, onBack, onSearch, searchOpen, colors, styles }) {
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
        <Feather name={searchOpen ? 'x' : 'search'} size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}

function MemberCard({ member, isViewer, cycleInProgress, showDelete, onPress, onDelete, colors, styles }) {
  const fullName =
    `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() ||
    'Member';
  const photoUrl = member.profile?.profile_photo_url;
  const phone = member.profile?.phone_number;
  const trust = member.profile?.trust_score;
  const isLeader = member.role === 'leader';

  const palette = colorForUser(member.user_id);

  const metaParts = [];
  if (phone) metaParts.push(maskPhone(phone));
  if (typeof trust === 'number') metaParts.push(`Trust ${trust}`);
  const metaLine = metaParts.length
    ? metaParts.join(' · ')
    : `Slot #${member.slot_number || '—'}`;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.memberCard,
        pressed && { opacity: 0.92, transform: [{ scale: 0.998 }] },
      ]}
    >
      <View style={styles.slotBadge}>
        <Text style={styles.slotBadgeText}>
          {member.slot_number != null
            ? String(member.slot_number).padStart(2, '0')
            : '—'}
        </Text>
      </View>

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
              <Feather name="star" size={9} color={colors.amberD} />
              <Text style={styles.leaderBadgeText}>Leader</Text>
            </View>
          )}
        </View>
        <Text style={styles.metaText} numberOfLines={1}>{metaLine}</Text>
      </View>

      {cycleInProgress && <PaymentPill status={member.paymentStatus} />}

      {showDelete && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation && e.stopPropagation();
            onDelete();
          }}
          hitSlop={6}
          style={({ pressed }) => [
            styles.deleteBtn,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Feather name="trash-2" size={14} color={colors.red} />
        </Pressable>
      )}

      <Feather
        name="chevron-right"
        size={16}
        color={colors.ink3}
        style={{ marginLeft: 2 }}
      />
    </Pressable>
  );
}

function PaymentPill({ status }) {
  const config =
    {
      paid: { bg: 'rgba(116,255,94,0.22)', text: '#1a7a4f', label: 'Paid' },
      late: { bg: 'rgba(252,165,165,0.40)', text: '#dc2626', label: 'Late' },
      due: { bg: 'rgba(253,224,71,0.40)', text: '#a16207', label: 'Due' },
    }[status] || { bg: 'rgba(0,0,0,0.06)', text: '#6c6c6c', label: 'Due' };

  return (
    <View style={[pillStyle.pill, { backgroundColor: config.bg }]}>
      <Text style={[pillStyle.pillText, { color: config.text }]}>{config.label}</Text>
    </View>
  );
}

const pillStyle = StyleSheet.create({
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 11 },
});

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
  headerTitleWrap: { flex: 1 },
  headerTitle: { fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },
  headerSubtitle: {
    marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },
  headerIconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },

  searchInputWrap: {
    marginHorizontal: 20, marginBottom: 12,
    height: 50, paddingHorizontal: 14, gap: 10,
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.borderS,
  },
  searchInput: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink,
    paddingVertical: 0,
  },
  searchEmptyWrap: {
    marginTop: 24, paddingVertical: 24, alignItems: 'center', justifyContent: 'center',
  },
  searchEmptyText: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center',
  },

  banner: {
    padding: 14, borderRadius: 14,
    backgroundColor: 'rgba(252, 211, 77, 0.18)',
    borderWidth: colors.hairline, borderColor: 'rgba(180, 83, 9, 0.25)',
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
  },
  bannerIcon: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: 'rgba(252, 211, 77, 0.55)',
    alignItems: 'center', justifyContent: 'center',
  },
  bannerTitle: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  bannerSubtitle: {
    marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink2, lineHeight: 16,
  },

  sectionRow: {
    marginTop: 18, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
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
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  actionBtnDisabled: { opacity: 0.5 },
  actionBtnText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink },
  actionBtnTextDisabled: { color: colors.ink3 },

  cardList: { marginTop: 10, gap: 10 },

  memberCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  slotBadge: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: colors.elev,
    alignItems: 'center', justifyContent: 'center',
  },
  slotBadgeText: {
    fontFamily: fonts.monoBold, fontSize: 11, color: colors.ink2,
  },

  avatar: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 40, height: 40, borderRadius: 20 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 13 },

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
    borderRadius: 6, backgroundColor: colors.amberSub,
  },
  leaderBadgeText: {
    fontFamily: fonts.bodyBold, fontSize: 10, color: colors.amberD,
  },
  metaText: {
    marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink2,
  },

  deleteBtn: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    alignItems: 'center', justifyContent: 'center',
  },

  emptySlots: {
    marginTop: 10, padding: 14, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, borderStyle: 'dashed',
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  emptySlotsText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },

  legend: {
    marginTop: 22, padding: 14, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    gap: 10,
  },
  legendTitle: {
    fontFamily: fonts.bodyBold, fontSize: 10,
    color: colors.ink3, letterSpacing: 0.5,
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },
});
