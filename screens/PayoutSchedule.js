import { useCallback, useMemo, useState } from 'react';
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
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';

const SERVICE_FEE_RATE = 0.02;

/* ───────────────────────────── helpers ───────────────────────────── */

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

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}

function formatNaira(amount) {
  const n = Math.round(amount || 0);
  return `₦${n.toLocaleString('en-NG')}`;
}

function formatShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

const FREQUENCY_MS = {
  daily: 24 * 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  biweekly: 14 * 24 * 60 * 60 * 1000,
  fortnightly: 14 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
};

/* ───────────────────────────── screen ───────────────────────────── */

export default function PayoutSchedule({ navigation, route }) {
  const { circleId } = route.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [members, setMembers] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [viewerId, setViewerId] = useState(null);

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data: userData } = await supabase.auth.getUser();
      setViewerId(userData?.user?.id || null);

      const { data: circleRow, error: circleErr } = await supabase
        .from('circles').select('*').eq('id', circleId).single();
      if (circleErr) throw circleErr;

      const { data: memberRows, error: memberErr } = await supabase
        .from('circle_members')
        .select('id, user_id, role, slot_number, joined_at, status')
        .eq('circle_id', circleId)
        .order('slot_number', { ascending: true });
      if (memberErr) throw memberErr;

      // Filter out soft-removed members
      const activeMembers = (memberRows || []).filter((m) => m.status !== 'removed');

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
      const merged = activeMembers.map((m) => ({
        ...m, profile: profilesById.get(m.user_id) || null,
      }));

      const { data: contribRows, error: contribErr } = await supabase
        .from('contributions')
        .select('member_id, status, paid_at, round_number')
        .eq('circle_id', circleId);
      if (contribErr) throw contribErr;

      setCircle(circleRow);
      setMembers(merged);
      setContributions(contribRows || []);
    } catch (e) {
      console.error('[PayoutSchedule] load failed:', e);
      Alert.alert('Could not load schedule', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    loadData();
  }, [loadData]));

  const handleEditOrder = () => {
    navigation.navigate('AssignPayoutOrder', { circleId });
  };

  // Determine if viewer is leader (after data loads)
  const viewerMember = members.find((m) => m.user_id === viewerId);
  const isLeader = viewerMember?.role === 'leader';

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} onEditOrder={null} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading schedule…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} onEditOrder={null} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Circle not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  /* compute schedule */
  const memberLimit = circle.member_limit || 0;
  const currentRound = circle.current_round || 1;
  const pricePerMember = Number(circle.contribution_amount) || 0;
  const totalPool = pricePerMember * memberLimit;
  const netPayoutPerRound = totalPool * (1 - SERVICE_FEE_RATE);

  const contribsByRound = new Map();
  contributions.forEach((c) => {
    if (!contribsByRound.has(c.round_number)) contribsByRound.set(c.round_number, []);
    contribsByRound.get(c.round_number).push(c);
  });

  const freqKey = String(circle.contribution_frequency || circle.frequency || 'weekly').toLowerCase();
  const freqMs = FREQUENCY_MS[freqKey] || FREQUENCY_MS.weekly;
  const nextDate = circle.next_contribution_date ? new Date(circle.next_contribution_date) : null;

  const rounds = [];
  for (let r = 1; r <= memberLimit; r++) {
    const recipient = members.find((m) => m.slot_number === r) || null;
    let status, dateLabel, dateIso;

    if (r < currentRound) {
      status = 'paid';
      dateLabel = 'paid';
      const roundContribs = contribsByRound.get(r) || [];
      const paidTimes = roundContribs
        .filter((c) => c.status === 'paid' && c.paid_at)
        .map((c) => new Date(c.paid_at).getTime());
      dateIso = paidTimes.length ? new Date(Math.max(...paidTimes)).toISOString() : null;
    } else if (r === currentRound) {
      status = 'current';
      dateLabel = 'due';
      dateIso = nextDate ? nextDate.toISOString() : null;
    } else {
      status = 'upcoming';
      dateLabel = 'scheduled';
      if (nextDate) {
        const offset = r - currentRound;
        dateIso = new Date(nextDate.getTime() + offset * freqMs).toISOString();
      } else {
        dateIso = null;
      }
    }

    rounds.push({ round: r, recipient, status, dateLabel, dateIso });
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Header
        onBack={() => navigation.goBack()}
        onEditOrder={isLeader ? handleEditOrder : null}
        colors={colors}
        styles={styles}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {rounds.map((r) => (
          <ScheduleRow
            key={r.round}
            round={r.round}
            recipient={r.recipient}
            status={r.status}
            dateLabel={r.dateLabel}
            dateIso={r.dateIso}
            amount={netPayoutPerRound}
            isViewer={r.recipient?.user_id === viewerId}
            colors={colors}
            styles={styles}
          />
        ))}

        <View style={styles.bonusCard}>
          <View style={styles.bonusIcon}>
            <Feather name="shield" size={14} color={colors.blue} />
          </View>
          <Text style={styles.bonusText}>
            <Text style={styles.bonusBold}>Clean cycle bonus:</Text>{' '}
            If all {memberLimit} rounds complete without defaults, each member receives the insurance refund
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack, onEditOrder, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Payout schedule</Text>
      {onEditOrder ? (
        <Pressable onPress={onEditOrder} hitSlop={8}>
          <Text style={styles.editOrderLink}>Edit order</Text>
        </Pressable>
      ) : (
        <View style={{ width: 36 }} />
      )}
    </View>
  );
}

function ScheduleRow({ round, recipient, status, dateLabel, dateIso, amount, isViewer, colors, styles }) {
  const fullName = recipient
    ? `${recipient.profile?.first_name || ''} ${recipient.profile?.last_name || ''}`.trim() || 'Member'
    : 'Unassigned slot';
  const photoUrl = recipient?.profile?.profile_photo_url;
  const palette = recipient
    ? colorForUser(recipient.user_id)
    : { bg: colors.border, text: colors.ink3 };

  const config = {
    paid: {
      slotBg: 'rgba(116, 255, 94, 0.22)',
      slotText: '#1a7a4f',
      pillText: '#1a7a4f',
      pillLabel: 'PAID',
      ringColor: null,
    },
    current: {
      slotBg: 'rgba(252, 211, 77, 0.35)',
      slotText: '#b45309',
      pillText: '#b45309',
      pillLabel: 'CURRENT',
      ringColor: 'rgba(252, 211, 77, 0.70)',
    },
    upcoming: {
      slotBg: colors.elev,
      slotText: colors.ink2,
      pillText: colors.ink2,
      pillLabel: 'UPCOMING',
      ringColor: null,
    },
  }[status];

  const dateStr = dateIso ? formatShortDate(dateIso) : 'TBD';
  const displayName = isViewer ? `You · ${fullName}` : fullName;

  return (
    <View
      style={[
        styles.row,
        config.ringColor
          ? { borderColor: config.ringColor, borderWidth: 1 }
          : { borderColor: colors.borderS, borderWidth: colors.hairline },
      ]}
    >
      <View style={[styles.slotBadge, { backgroundColor: config.slotBg }]}>
        <Text style={[styles.slotBadgeText, { color: config.slotText }]}>
          {String(round).padStart(2, '0')}
        </Text>
      </View>
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
          {recipient && (
            <Text style={[styles.avatarText, { color: palette.text }]}>
              {getInitials(fullName)}
            </Text>
          )}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.recipientName} numberOfLines={1}>{displayName}</Text>
        <Text style={styles.recipientMeta}>
          Pay period {round} · {dateLabel} {dateStr}
        </Text>
      </View>
      <View style={styles.rightCol}>
        <Text style={styles.amount}>{formatNaira(amount)}</Text>
        <Text style={[styles.pillText, { color: config.pillText }]}>
          {config.pillLabel}
        </Text>
      </View>
    </View>
  );
}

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
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },
  editOrderLink: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.posText },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },

  row: {
    flexDirection: 'row', alignItems: 'center',
    padding: 12, gap: 10,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  slotBadge: {
    width: 32, height: 30, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  slotBadgeText: {
    fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.5,
  },
  avatar: {
    width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 28, height: 28, borderRadius: 14 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 10 },
  recipientName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  recipientMeta: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink2,
  },
  rightCol: { alignItems: 'flex-end' },
  amount: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink },
  pillText: {
    marginTop: 4, fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.5,
  },

  bonusCard: {
    marginTop: 6, padding: 14, borderRadius: 14,
    backgroundColor: 'rgba(51, 157, 255, 0.08)',
    borderWidth: colors.hairline, borderColor: 'rgba(51, 157, 255, 0.25)',
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  bonusIcon: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: 'rgba(51, 157, 255, 0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  bonusText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink, lineHeight: 16,
  },
  bonusBold: { fontFamily: fonts.bodyBold },
});
