import { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

const INSURANCE_RATE = 0.10;
const SERVICE_FEE_RATE = 0.02;

/* ───────────────────────────── helpers ───────────────────────────── */

function formatNaira(amount) {
  const n = Math.round(amount || 0);
  return `\u20A6${n.toLocaleString('en-NG')}`;
}

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');
}

function roundLabel(circle) {
  const r = circle?.current_round || 1;
  return `ROUND ${r} POOL`;
}

function deriveStatus(circle, totalMembers, paidCount) {
  if (!circle) return 'FORMING';
  if (circle.status === 'completed') return 'COMPLETED';
  if (circle.status === 'paused') return 'PAUSED';
  const limit = circle.member_limit || 0;
  if (totalMembers < limit) return 'FORMING';
  if (paidCount >= limit) return 'READY';
  return 'COLLECTING';
}

function heroColors(status) {
  switch (status) {
    case 'COLLECTING':
      return ['#74ff5e', '#1fbf75', '#1a7a4f'];
    case 'READY':
      return ['#fde047', '#fbbf24', '#ea580c'];
    case 'FORMING':
      return ['#60a5fa', '#3b82f6', '#1e40af'];
    case 'COMPLETED':
    case 'PAUSED':
      return ['#9ca3af', '#6b7280', '#4b5563'];
    default:
      return ['#74ff5e', '#1fbf75', '#1a7a4f'];
  }
}

function isDarkHero(status) {
  return status === 'FORMING' || status === 'COMPLETED' || status === 'PAUSED';
}

function heroSubtext(status, joinedCount, paidCount, memberLimit) {
  switch (status) {
    case 'FORMING':
      return `${joinedCount} of ${memberLimit} members joined \u00B7 Waiting to start`;
    case 'COLLECTING':
      return `${paidCount} of ${memberLimit} members paid`;
    case 'READY':
      return `${paidCount} of ${memberLimit} members paid \u00B7 Ready to disburse`;
    case 'COMPLETED':
      return 'Cycle complete';
    case 'PAUSED':
      return 'Cycle paused';
    default:
      return '';
  }
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleDetail({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [members, setMembers] = useState([]);
  const [viewerId, setViewerId] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        if (!circleId) {
          setLoading(false);
          return;
        }
        setLoading(true);
        try {
          const { data: userData } = await supabase.auth.getUser();
          if (cancelled) return;
          setViewerId(userData?.user?.id || null);

          const { data: circleRow, error: circleErr } = await supabase
            .from('circles')
            .select('*')
            .eq('id', circleId)
            .single();
          if (circleErr) throw circleErr;

          const { data: memberRows, error: memberErr } = await supabase
            .from('circle_members')
            .select('user_id, role, slot_number, joined_at')
            .eq('circle_id', circleId)
            .order('slot_number', { ascending: true, nullsFirst: false })
            .order('joined_at', { ascending: true });
          if (memberErr) throw memberErr;

          const userIds = (memberRows || []).map((m) => m.user_id);
          let profilesById = new Map();
          if (userIds.length > 0) {
            const { data: profileRows, error: profileErr } = await supabase
              .from('profiles')
              .select('id, first_name, last_name, profile_photo_url')
              .in('id', userIds);
            if (profileErr) throw profileErr;
            (profileRows || []).forEach((p) => profilesById.set(p.id, p));
          }

          const merged = (memberRows || []).map((m) => ({
            ...m,
            profile: profilesById.get(m.user_id) || null,
          }));

          if (!cancelled) {
            setCircle(circleRow);
            setMembers(merged);
          }
        } catch (e) {
          console.error('[CircleDetail] load failed:', e);
          Alert.alert('Could not load circle', e.message || 'Please try again.');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [circleId])
  );

  /* ───── loading / error ───── */
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }
  if (!circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Circle not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  /* ───── derived state ───── */
  const viewer = members.find((m) => m.user_id === viewerId) || null;
  const isLeader = viewer?.role === 'leader';

  // Phase 1: contributions not wired yet
  const paidMemberIds = new Set();
  const paidCount = paidMemberIds.size;

  const status = deriveStatus(circle, members.length, paidCount);
  const heroDark = isDarkHero(status);
  const heroText = heroDark ? '#fff' : colors.ink;
  const heroTextMuted = heroDark ? 'rgba(255,255,255,0.78)' : 'rgba(0,0,0,0.6)';

  const pricePerMember = Number(circle.contribution_amount) || 0;
  const memberLimit = circle.member_limit || 0;
  const totalPool = pricePerMember * memberLimit;
  const collected = pricePerMember * paidCount;
  const progressPct =
    status === 'FORMING'
      ? memberLimit > 0
        ? (members.length / memberLimit) * 100
        : 0
      : memberLimit > 0
      ? (paidCount / memberLimit) * 100
      : 0;

  const insurance = totalPool * INSURANCE_RATE;
  const netPayout = totalPool * (1 - SERVICE_FEE_RATE);

  const recipientSlot = circle.current_round || 1;
  const recipient = members.find((m) => m.slot_number === recipientSlot) || null;
  const paidMembers = members.filter((m) => paidMemberIds.has(m.user_id));

  // CTA visible during active states (Phase 1 includes FORMING for testing)
  const showCTA =
    status === 'FORMING' || status === 'COLLECTING';

  /* ───── handlers ───── */
  const handleBack = () => navigation.goBack();
  const handleSettings = () =>
    Alert.alert('Settings', 'Circle settings coming soon.');
  const handleViewSchedule = () =>
    Alert.alert('Payout schedule', 'Schedule view coming soon.');
  const handleSendReminder = () =>
    Alert.alert(
      'Send Reminder',
      'Reminder messaging coming soon. We\u2019ll notify all members who haven\u2019t paid yet.'
    );
  const handleDisburse = () =>
    Alert.alert(
      'Disburse',
      'Payout flow coming soon. This will send the pool to the current recipient.'
    );
  const handleMakeContribution = () => {
    if (status === 'FORMING') {
      Alert.alert(
        'Cycle hasn\u2019t started',
        'Contributions open once all members have joined the circle. Right now you\u2019re still recruiting.'
      );
      return;
    }
    Alert.alert(
      'Make Contribution',
      'Payment flow coming soon. We\u2019ll integrate Paystack to charge your linked bank account.'
    );
  };

  /* ───── render ─────
     Top safe-area is handled by the SafeAreaView. Bottom safe-area is applied
     directly to the CTA bar (or, when there's no CTA, to the scroll content)
     so the gradient/button always extends to the screen edge while the
     tappable text stays clear of the home-indicator. */
  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Header
          title={`Circle \u00B7 ${circle.name}`}
          isLeader={isLeader}
          onBack={handleBack}
          onSettings={handleSettings}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: showCTA ? 24 : insets.bottom + 24 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero */}
          <HeroCard
            status={status}
            collected={collected}
            total={totalPool}
            progressPct={progressPct}
            subtext={heroSubtext(status, members.length, paidCount, memberLimit)}
            roundText={roundLabel(circle)}
            heroText={heroText}
            heroTextMuted={heroTextMuted}
          />

          {/* Recipient section — hidden in FORMING */}
          {recipient && status !== 'FORMING' && (
            <>
              <Text style={styles.sectionTitle}>This round's recipient</Text>

              {isLeader && status === 'READY' && (
                <LeaderDisburseCard
                  slotNumber={recipientSlot}
                  onPress={handleDisburse}
                />
              )}

              {isLeader && (status === 'COLLECTING' || status === 'READY') && (
                <SendReminderButton onPress={handleSendReminder} />
              )}

              <RecipientCard
                member={recipient}
                slotNumber={recipientSlot}
                statusLabel={
                  status === 'READY' ? 'Ready to receive' : 'Is collecting'
                }
                dueDate={circle.next_contribution_date}
              />
            </>
          )}

          <StatsRow
            insurance={insurance}
            netPayout={netPayout}
            slotNumber={recipientSlot}
          />

          <View style={styles.membersHeader}>
            <Text style={styles.membersHeaderTitle}>Members Status</Text>
            <Pressable onPress={handleViewSchedule} hitSlop={8}>
              <Text style={styles.scheduleLink}>View payout schedule {'>'}</Text>
            </Pressable>
          </View>

          {paidMembers.length === 0 ? (
            <View style={styles.emptyMembersWrap}>
              <Text style={styles.emptyMembersText}>
                {status === 'FORMING'
                  ? 'Contributions will appear here once the cycle starts.'
                  : 'No contributions yet for this round.'}
              </Text>
            </View>
          ) : (
            <View style={styles.membersList}>
              {paidMembers.map((m, idx) => (
                <MemberRow
                  key={m.user_id}
                  member={m}
                  isViewer={m.user_id === viewerId}
                  contributionAmount={pricePerMember}
                  isLast={idx === paidMembers.length - 1}
                />
              ))}
            </View>
          )}

          <View style={styles.footnote}>
            <Feather name="shield" size={16} color="#339dff" />
            <Text style={styles.footnoteText}>
              If anyone defaults, the{' '}
              <Text style={styles.footnoteBold}>insurance pool</Text> covers the
              shortfall. The payout to{' '}
              <Text style={styles.footnoteHighlight}>
                Slot #{recipientSlot}
              </Text>{' '}
              is guaranteed.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* CTA bar sits OUTSIDE SafeAreaView so we can extend its background
         all the way to the screen bottom while padding-bottom on the button
         row keeps the touch target above the home-indicator. */}
      {showCTA && (
        <View
          style={[
            styles.ctaBar,
            { paddingBottom: Math.max(insets.bottom, 12) + 12 },
          ]}
        >
          <Pressable
            onPress={handleMakeContribution}
            style={({ pressed }) => [
              styles.ctaButton,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.ctaButtonText}>Make Contribution</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/* ====================================================================== */
/* Sub-components                                                          */
/* ====================================================================== */

function Header({ title, isLeader, onBack, onSettings }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.headerActions}>
        <Pressable hitSlop={6} style={styles.headerIconBtn}>
          <Feather name="users" size={18} color={colors.greenD} />
        </Pressable>
        <Pressable hitSlop={6} style={styles.headerIconBtn}>
          <Feather name="activity" size={18} color={colors.ink2} />
        </Pressable>
        <Pressable hitSlop={6} style={styles.headerIconBtn}>
          <Feather name="message-circle" size={18} color={colors.ink2} />
        </Pressable>
        {isLeader && (
          <Pressable hitSlop={6} style={styles.headerIconBtn} onPress={onSettings}>
            <Feather name="settings" size={18} color={colors.ink2} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function HeroCard({
  status,
  collected,
  total,
  progressPct,
  subtext,
  roundText,
  heroText,
  heroTextMuted,
}) {
  const dark = isDarkHero(status);
  const progressFillColor = dark ? '#fff' : '#000';
  const progressTrackColor = dark
    ? 'rgba(255,255,255,0.25)'
    : 'rgba(0,0,0,0.15)';
  const pillBg = dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.85)';

  return (
    <LinearGradient
      colors={heroColors(status)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <View style={styles.heroTopRow}>
        <Text style={[styles.heroLabel, { color: heroText }]}>{roundText}</Text>
        <View style={[styles.statusPill, { backgroundColor: pillBg }]}>
          <View style={[styles.statusDot, { backgroundColor: '#fff' }]} />
          <Text style={[styles.statusPillText, { color: '#fff' }]}>
            {status}
          </Text>
        </View>
      </View>

      <View style={styles.heroAmountRow}>
        <Text style={[styles.heroCurrency, { color: heroText }]}>{'\u20A6'}</Text>
        <Text style={[styles.heroAmount, { color: heroText }]}>
          {Math.round(collected).toLocaleString('en-NG')}
        </Text>
        <Text style={[styles.heroTotal, { color: heroTextMuted }]}>
          /{'\u20A6'}
          {Math.round(total).toLocaleString('en-NG')}
        </Text>
      </View>

      <Text style={[styles.heroSubtext, { color: heroTextMuted }]}>
        {subtext}
      </Text>

      <View style={styles.heroProgressLabelRow}>
        <Text style={[styles.heroProgressLabel, { color: heroText }]}>
          {roundText.replace(' POOL', ' PROGRESS')}
        </Text>
        <Text style={[styles.heroProgressPct, { color: heroText }]}>
          {Math.round(progressPct)}%
        </Text>
      </View>
      <View
        style={[styles.heroProgressTrack, { backgroundColor: progressTrackColor }]}
      >
        <View
          style={[
            styles.heroProgressFill,
            {
              width: `${Math.min(100, Math.max(0, progressPct))}%`,
              backgroundColor: progressFillColor,
            },
          ]}
        />
      </View>
    </LinearGradient>
  );
}

function LeaderDisburseCard({ slotNumber, onPress }) {
  return (
    <View style={styles.leaderCard}>
      <View style={styles.leaderCardIcon}>
        <Feather name="award" size={18} color="#b45309" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.leaderCardTitle}>You're the circle leader</Text>
        <Text style={styles.leaderCardSubtitle}>
          Disbursement is ready for Slot #{slotNumber}
        </Text>
      </View>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.leaderCardBtn,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.leaderCardBtnText}>Disburse</Text>
      </Pressable>
    </View>
  );
}

function SendReminderButton({ onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.reminderBtn,
        pressed && { opacity: 0.9 },
      ]}
    >
      <Feather name="bell" size={16} color={colors.ink} />
      <Text style={styles.reminderBtnText}>Send Reminder</Text>
    </Pressable>
  );
}

function RecipientCard({ member, slotNumber, statusLabel, dueDate }) {
  const fullName =
    `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() ||
    'Member';
  const photoUrl = member.profile?.profile_photo_url;
  const dueLabel = dueDate
    ? new Date(dueDate).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      })
    : '\u2014';

  return (
    <View style={styles.recipientCard}>
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.recipientAvatarImg} />
      ) : (
        <View style={styles.recipientAvatar}>
          <Text style={styles.recipientAvatarText}>{getInitials(fullName)}</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.recipientSlot}>
          SLOT #{slotNumber} \u00B7 {fullName.toUpperCase()}
        </Text>
        <Text style={styles.recipientStatus}>{statusLabel}</Text>
      </View>
      <Text style={styles.recipientDate}>{dueLabel}</Text>
    </View>
  );
}

function StatsRow({ insurance, netPayout, slotNumber }) {
  return (
    <View style={styles.statsRow}>
      <View style={styles.statBox}>
        <Text style={styles.statLabel}>INSURANCE</Text>
        <Text style={[styles.statValue, { color: '#b45309' }]}>
          {formatNaira(insurance)}
        </Text>
      </View>
      <View style={styles.statBox}>
        <Text style={styles.statLabel}>NET TO SLOT #{slotNumber}</Text>
        <Text style={[styles.statValue, { color: colors.greenD }]}>
          {formatNaira(netPayout)}
        </Text>
      </View>
      <View style={styles.statBox}>
        <Text style={styles.statLabel}>SERVICE FEE</Text>
        <Text style={[styles.statValue, { color: colors.ink }]}>
          {Math.round(SERVICE_FEE_RATE * 100)}%
        </Text>
      </View>
    </View>
  );
}

function MemberRow({ member, isViewer, contributionAmount, isLast }) {
  const fullName =
    `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() ||
    'Member';
  const photoUrl = member.profile?.profile_photo_url;
  const isLeader = member.role === 'leader';

  return (
    <View style={[styles.memberRow, !isLast && styles.memberRowBorder]}>
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.memberAvatarImg} />
      ) : (
        <View style={styles.memberAvatar}>
          <Text style={styles.memberAvatarText}>{getInitials(fullName)}</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <View style={styles.memberNameRow}>
          {isViewer && <Text style={styles.youLabel}>YOU </Text>}
          <Text style={styles.memberName} numberOfLines={1}>
            {fullName}
          </Text>
          {isLeader && (
            <View style={styles.leaderBadge}>
              <Text style={styles.leaderBadgeText}>LEADER</Text>
            </View>
          )}
        </View>
        <Text style={styles.memberSlot}>
          Slot #{member.slot_number ?? '\u2014'}
        </Text>
      </View>
      <Text style={styles.memberAmount}>{formatNaira(contributionAmount)}</Text>
    </View>
  );
}

/* ====================================================================== */
/* Styles                                                                  */
/* ====================================================================== */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
  },
  headerBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Scroll */
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 4 },

  /* Hero */
  hero: { borderRadius: 20, padding: 16 },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  heroAmountRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  heroCurrency: { fontFamily: fonts.heading, fontSize: 24, marginRight: 2 },
  heroAmount: { fontFamily: fonts.heading, fontSize: 36, letterSpacing: -1 },
  heroTotal: { marginLeft: 6, fontFamily: fonts.monoMedium, fontSize: 14 },
  heroSubtext: { marginTop: 4, fontFamily: fonts.bodySemiBold, fontSize: 12 },
  heroProgressLabelRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroProgressLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  heroProgressPct: { fontFamily: fonts.monoBold, fontSize: 12 },
  heroProgressTrack: {
    marginTop: 8,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  heroProgressFill: { height: '100%', borderRadius: 3 },

  /* Section title */
  sectionTitle: {
    marginTop: 18,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
  },

  /* Leader disburse card */
  leaderCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(252, 211, 77, 0.15)',
    borderWidth: 0.5,
    borderColor: 'rgba(180, 83, 9, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  leaderCardIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(252, 211, 77, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaderCardTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  leaderCardSubtitle: {
    marginTop: 2,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  leaderCardBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#000',
  },
  leaderCardBtnText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: '#fff',
  },

  /* Send Reminder */
  reminderBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#f59e0b',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  reminderBtnText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },

  /* Recipient */
  recipientCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.borderS,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recipientAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#bfe0ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipientAvatarImg: { width: 40, height: 40, borderRadius: 20 },
  recipientAvatarText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: '#1568cc',
  },
  recipientSlot: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.ink2,
    letterSpacing: 0.5,
  },
  recipientStatus: {
    marginTop: 2,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  recipientDate: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.greenD,
  },

  /* Stats */
  statsRow: { marginTop: 12, flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.borderS,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    color: colors.ink2,
    letterSpacing: 0.5,
  },
  statValue: { marginTop: 4, fontFamily: fonts.monoBold, fontSize: 14 },

  /* Members header */
  membersHeader: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  membersHeaderTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
  },
  scheduleLink: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.greenD,
  },

  /* Members list */
  membersList: {
    marginTop: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.borderS,
    overflow: 'hidden',
  },
  emptyMembersWrap: {
    marginTop: 10,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.borderS,
    borderStyle: 'dashed',
  },
  emptyMembersText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink2,
    textAlign: 'center',
    lineHeight: 18,
  },
  memberRow: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  memberRowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: colors.borderS,
  },
  memberAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fcd9b6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarImg: { width: 36, height: 36, borderRadius: 18 },
  memberAvatarText: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: '#b45309',
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  youLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    color: colors.ink3,
    letterSpacing: 0.5,
  },
  memberName: {
    flexShrink: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  leaderBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#fef3c7',
  },
  leaderBadgeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    color: '#b45309',
    letterSpacing: 0.5,
  },
  memberSlot: {
    marginTop: 2,
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink2,
  },
  memberAmount: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink },

  /* Footnote */
  footnote: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(51, 157, 255, 0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(51, 157, 255, 0.3)',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  footnoteText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
    lineHeight: 16,
  },
  footnoteBold: { fontFamily: fonts.bodyBold, color: colors.ink },
  footnoteHighlight: { fontFamily: fonts.bodyBold, color: '#339dff' },

  /* CTA bar — sits in normal flow at the bottom of the root View,
     OUTSIDE the SafeAreaView, so its background extends to the screen
     edge while its paddingBottom keeps the button above the home
     indicator. */
  ctaBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: 0.5,
    borderTopColor: colors.borderS,
  },
  ctaButton: {
    height: 54,
    borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaButtonText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
  },
});