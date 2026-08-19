import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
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
import Reveal from '../components/Reveal';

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

function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return phone;
  const last4 = digits.slice(-4);
  if (digits.startsWith('234') && digits.length >= 11) {
    const middle = digits.slice(3, digits.length - 4);
    return `+234 ${middle.slice(0, 3)} ••• ${last4}`;
  }
  return `+${digits.slice(0, digits.length - 7)} ••• ${last4}`;
}

function formatMonthYear(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function trackRecordLabel(score) {
  if (score == null) return 'New member · no track record yet';
  if (score >= 90) return 'Excellent track record';
  if (score >= 70) return 'Strong track record';
  if (score >= 50) return 'Building track record';
  return 'Needs improvement';
}

function computeTrustScore(contributions) {
  if (!contributions.length) return null;
  const paid = contributions.filter((c) => c.status === 'paid').length;
  return Math.round((paid / contributions.length) * 100);
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function MemberDetail({ navigation, route }) {
  const { userId, memberId, circleId } = route.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [circlesById, setCirclesById] = useState(new Map());
  const [viewerId, setViewerId] = useState(null);
  const [viewerIsLeader, setViewerIsLeader] = useState(false);

  const loadData = useCallback(async () => {
    if (!userId) return;
    try {
      const { data: userData } = await supabase.auth.getUser();
      const vId = userData?.user?.id || null;
      setViewerId(vId);

      // Determine if viewer is leader of source circle
      if (circleId && vId) {
        const { data: viewerMembership } = await supabase
          .from('circle_members')
          .select('role')
          .eq('circle_id', circleId)
          .eq('user_id', vId)
          .maybeSingle();
        setViewerIsLeader(viewerMembership?.role === 'leader');
      }

      // Profile
      const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('id, first_name, middle_name, last_name, profile_photo_url, trust_score, bvn_verified, nin_verified, bank_verified')
        .eq('id', userId).single();
      if (profileErr) throw profileErr;
      setProfile(profileData);

      // Memberships across all circles
      const { data: membershipData, error: membershipErr } = await supabase
        .from('circle_members')
        .select('id, circle_id, role, slot_number')
        .eq('user_id', userId);
      if (membershipErr) throw membershipErr;
      setMemberships(membershipData || []);

      const memberIds = (membershipData || []).map((m) => m.id);
      const circleIds = (membershipData || []).map((m) => m.circle_id);

      // Circle metadata
      let circlesMap = new Map();
      if (circleIds.length > 0) {
        const { data: circlesData, error: circlesErr } = await supabase
          .from('circles')
          .select('id, name, status, current_round, member_limit, interval_days')
          .in('id', circleIds);
        if (circlesErr) throw circlesErr;
        (circlesData || []).forEach((c) => circlesMap.set(c.id, c));
      }
      setCirclesById(circlesMap);

      // Contributions across all memberships
      if (memberIds.length > 0) {
        const { data: contribData, error: contribErr } = await supabase
          .from('contributions')
          .select('id, amount, paid_at, status, round_number, circle_id, member_id')
          .in('member_id', memberIds)
          .order('paid_at', { ascending: false, nullsFirst: false });
        if (contribErr) throw contribErr;
        setContributions(contribData || []);
      } else {
        setContributions([]);
      }
    } catch (e) {
      console.error('[MemberDetail] load failed:', e);
      Alert.alert('Could not load member', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [userId, circleId]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    loadData();
  }, [loadData]));

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} showRemove={false} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onBack={() => navigation.goBack()} showRemove={false} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Member not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const fullName =
    `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Member';
  const firstName = profile.first_name || fullName.split(' ')[0] || 'this member';
  const palette = colorForUser(userId);
  const memberSinceLabel = profile.created_at ? formatMonthYear(profile.created_at) : null;

  // Trust score: prefer schema field, fall back to computed
  const rawScore = profile.trust_score;
  const computedScore = computeTrustScore(contributions);
  const trustScore = (typeof rawScore === 'number') ? rawScore : computedScore;
  const starCount = trustScore != null ? Math.min(5, Math.floor(trustScore / 20)) : 0;

  // Stats
  let cyclesCompleted = 0;
  let missedPayments = 0;
  memberships.forEach((m) => {
    const circle = circlesById.get(m.circle_id);
    if (!circle) return;
    const userContribs = contributions.filter((c) => c.member_id === m.id);

    if (circle.status === 'completed') {
      const totalRounds = circle.member_limit || 0;
      const paidCount = userContribs.filter((c) => c.status === 'paid').length;
      if (paidCount >= totalRounds && totalRounds > 0) cyclesCompleted++;
    }
    const currentRound = circle.current_round || 1;
    userContribs.forEach((c) => {
      if (c.round_number < currentRound && c.status !== 'paid') missedPayments++;
    });
  });

  const recentContribs = contributions
    .filter((c) => c.paid_at)
    .slice(0, 5)
    .map((c) => ({
      ...c,
      circle_name: circlesById.get(c.circle_id)?.name || 'Circle',
    }));

  const canRemove = viewerIsLeader && viewerId !== userId;

  const handleRemove = () => {
    navigation.navigate('RemoveMember', { memberId, userId, circleId });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <Header
          onBack={() => navigation.goBack()}
          showRemove={canRemove}
          onRemove={handleRemove}
          colors={colors}
          styles={styles}
        />
      </Reveal>

      <FlatList
        data={recentContribs}
        keyExtractor={(c, idx) => `${c.member_id}-${c.round_number}-${idx}`}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item, index }) => (
          <View style={[
            styles.contribListItemWrap,
            index === 0 && styles.contribListTop,
            index === recentContribs.length - 1 && styles.contribListBottom,
          ]}>
            <ContributionRow
              contrib={item}
              isLast={index === recentContribs.length - 1}
              colors={colors}
              styles={styles}
            />
          </View>
        )}
        ListHeaderComponent={
          <>
            <Reveal index={1}>
              <View style={styles.profileBlock}>
                <View style={styles.avatarRing}>
                  {profile.profile_photo_url ? (
                    <Image source={{ uri: profile.profile_photo_url }} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
                      <Text style={[styles.avatarText, { color: palette.text }]}>
                        {getInitials(fullName)}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.name}>{fullName}</Text>
                {profile.phone_number ? (
                  <Text style={styles.phone}>{maskPhone(profile.phone_number)}</Text>
                ) : null}
                {memberSinceLabel ? (
                  <Text style={styles.memberSince}>Member since {memberSinceLabel}</Text>
                ) : null}
              </View>
            </Reveal>

            <Reveal index={2}>
              <View style={styles.trustCard}>
                <View style={styles.trustTopRow}>
                  <Text style={styles.trustLabel}>TRUST SCORE</Text>
                  <View style={styles.starsRow}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Feather
                        key={i}
                        name="star"
                        size={14}
                        color={i <= starCount ? colors.amber : colors.border}
                        style={{ marginLeft: 2 }}
                      />
                    ))}
                  </View>
                </View>
                <View style={styles.trustScoreRow}>
                  <Text style={styles.trustScore}>
                    {trustScore != null ? trustScore : '—'}
                  </Text>
                  <Text style={styles.trustScoreMax}>/100</Text>
                </View>
                <Text style={styles.trustNote}>
                  {trackRecordLabel(trustScore)}
                  {memberships.length > 0
                    ? ` · ${cyclesCompleted} ${cyclesCompleted === 1 ? 'cycle' : 'cycles'} completed on time · ${missedPayments} missed payment${missedPayments === 1 ? '' : 's'}`
                    : ''}
                </Text>
              </View>
            </Reveal>

            <Reveal index={3}>
              <Text style={styles.sectionLabel}>RECENT CONTRIBUTIONS</Text>
            </Reveal>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No contributions yet. They'll appear here once {firstName} pays into a circle.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack, showRemove, onRemove, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Member details</Text>
      {showRemove ? (
        <Pressable onPress={onRemove} hitSlop={8} style={styles.trashBtn}>
          <Feather name="trash-2" size={18} color={colors.red} />
        </Pressable>
      ) : (
        <View style={{ width: 36 }} />
      )}
    </View>
  );
}

function ContributionRow({ contrib, isLast, colors, styles }) {
  return (
    <View style={[styles.contribRow, !isLast && styles.contribRowBorder]}>
      <View style={styles.contribIcon}>
        <Feather name="arrow-up-right" size={16} color={colors.posText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.contribTitle}>
          Round {contrib.round_number} · {contrib.circle_name}
        </Text>
        <Text style={styles.contribDate}>paid {formatShortDate(contrib.paid_at)}</Text>
      </View>
      <Text style={styles.contribAmount}>{formatNaira(contrib.amount)}</Text>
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
  trashBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    alignItems: 'center', justifyContent: 'center',
  },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },

  profileBlock: { alignItems: 'center', paddingVertical: 14, marginBottom: 14 },
  avatarRing: {
    width: 110, height: 110, borderRadius: 55,
    borderWidth: 2, borderColor: colors.green, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center',
    padding: 7,
  },
  avatar: {
    width: 92, height: 92, borderRadius: 46,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 92, height: 92, borderRadius: 46 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 30 },
  name: { marginTop: 16, fontFamily: fonts.bodyBold, fontSize: 22, color: colors.ink },
  phone: {
    marginTop: 4, fontFamily: fonts.monoMedium, fontSize: 14, color: colors.ink2,
  },
  memberSince: {
    marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3,
  },

  trustCard: {
    padding: 16, borderRadius: 16,
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
    marginBottom: 22,
  },
  trustTopRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  trustLabel: {
    fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink2, letterSpacing: 0.6,
  },
  starsRow: { flexDirection: 'row', alignItems: 'center' },
  trustScoreRow: {
    flexDirection: 'row', alignItems: 'baseline', marginTop: 8,
  },
  trustScore: {
    fontFamily: fonts.heading, fontSize: 44, color: colors.ink, letterSpacing: -1,
  },
  trustScoreMax: {
    marginLeft: 4, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2,
  },
  trustNote: {
    marginTop: 8, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink2, lineHeight: 16,
  },

  sectionLabel: {
    marginBottom: 10, fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink3, letterSpacing: 0.6,
  },
  contribListItemWrap: {
    backgroundColor: colors.surface,
    borderLeftWidth: colors.hairline, borderRightWidth: colors.hairline,
    borderLeftColor: colors.borderS, borderRightColor: colors.borderS,
  },
  contribListTop: {
    borderTopLeftRadius: 16, borderTopRightRadius: 16,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  contribListBottom: {
    borderBottomLeftRadius: 16, borderBottomRightRadius: 16,
    borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS,
  },
  contribRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 14, paddingHorizontal: 12,
  },
  contribRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  contribIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: colors.greenSub,
    alignItems: 'center', justifyContent: 'center',
  },
  contribTitle: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  contribDate: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink2,
  },
  contribAmount: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink },

  emptyCard: {
    padding: 20, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, borderStyle: 'dashed',
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2,
    textAlign: 'center', lineHeight: 18,
  },
});
