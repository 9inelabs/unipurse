import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { getScreenCache, setScreenCache } from '../lib/screenCache';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import CircleDetailSkeleton from '../components/skeletons/CircleDetailSkeleton';
import PremiumConfirmModal from '../components/PremiumConfirmModal';
import ChatPreview from '../components/ChatPreview';
import Reveal from '../components/Reveal';

const INSURANCE_RATE = 0.10;
const SERVICE_FEE_RATE = 0.02;

/* ───────────────────────────── helpers ───────────────────────────── */

function formatNaira(amount) {
  const n = Math.round(amount || 0);
  return `₦${n.toLocaleString('en-NG')}`;
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}

function roundLabel(circle) {
  const r = circle?.current_round || 1;
  return `ROUND ${r} POOL`;
}

function deriveStatus(circle, totalMembers, paidCount) {
  if (!circle) return 'FORMING';
  if (circle.status === 'completed') return 'COMPLETED';
  if (circle.status === 'paused') return 'PAUSED';
  if (circle.status === 'forming') return 'FORMING';
  if (paidCount >= (circle.member_limit || 0)) return 'READY';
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
      return `${joinedCount} of ${memberLimit} members joined · Waiting to start`;
    case 'COLLECTING':
      return `${paidCount} of ${memberLimit} members paid`;
    case 'READY':
      return `${paidCount} of ${memberLimit} members paid · Ready to disburse`;
    case 'COMPLETED':
      return 'Cycle complete';
    case 'PAUSED':
      return 'Cycle paused';
    default:
      return '';
  }
}

function formatPaidAt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    + ' · '
    + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function CircleDetail({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [members, setMembers] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [viewerId, setViewerId] = useState(null);

  // Modal state — one modal, swappable variant: 'none' | 'contribute' | 'disburse' | 'restart'
  const [modal, setModal] = useState({ kind: 'none', loading: false });

  const loadData = useCallback(async () => {
    if (!circleId) return;
    try {
      // Auth, circle, and members are independent — fetch concurrently.
      const [userRes, circleRes, memberRes] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('circles').select('*').eq('id', circleId).single(),
        supabase.from('circle_members')
          .select('id, user_id, role, slot_number, joined_at, status')
          .eq('circle_id', circleId)
          .order('slot_number', { ascending: true, nullsFirst: false })
          .order('joined_at', { ascending: true }),
      ]);

      setViewerId(userRes?.data?.user?.id || null);

      if (circleRes.error) throw circleRes.error;
      if (memberRes.error) throw memberRes.error;
      const circleRow = circleRes.data;
      const memberRows = memberRes.data;

      // Filter out soft-removed members for current-state computations
      const activeMembers = (memberRows || []).filter((m) => m.status !== 'removed');
      const userIds = activeMembers.map((m) => m.user_id);
      const currentRound = circleRow.current_round || 1;

      // Profiles (needs member ids) and contributions (needs current round) are
      // independent of each other — fetch concurrently.
      const [profileRes, contribRes] = await Promise.all([
        userIds.length > 0
          ? supabase.from('profiles')
              .select('id, first_name, last_name, profile_photo_url').in('id', userIds)
          : Promise.resolve({ data: [] }),
        supabase.from('contributions')
          .select('member_id, amount, paid_at, status, round_number')
          .eq('circle_id', circleId).eq('round_number', currentRound).eq('status', 'paid'),
      ]);
      if (profileRes.error) throw profileRes.error;
      if (contribRes.error) throw contribRes.error;

      const profilesById = new Map();
      (profileRes.data || []).forEach((p) => profilesById.set(p.id, p));

      const mergedMembers = activeMembers.map((m) => ({
        ...m,
        profile: profilesById.get(m.user_id) || null,
      }));

      const memberIdToUserId = new Map();
      mergedMembers.forEach((m) => memberIdToUserId.set(m.id, m.user_id));

      const enriched = (contribRes.data || []).map((c) => ({
        ...c,
        user_id: memberIdToUserId.get(c.member_id) || null,
      }));

      setCircle(circleRow);
      setMembers(mergedMembers);
      setContributions(enriched);
      setScreenCache(`circleDetail:${circleId}`, {
        circle: circleRow, members: mergedMembers, contributions: enriched,
      });
    } catch (e) {
      console.error('[CircleDetail] load failed:', e);
      Alert.alert('Could not load circle', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  // Cache-first: paint last-known circle data instantly, then refresh in the
  // background. Local UI (the `modal` state) is never cached, so it's preserved.
  useEffect(() => {
    let alive = true;
    getScreenCache(`circleDetail:${circleId}`).then((cached) => {
      if (!alive || !cached) return;
      if (cached.circle) setCircle(cached.circle);
      if (cached.members) setMembers(cached.members);
      if (cached.contributions) setContributions(cached.contributions);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [circleId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  if (loading && !circle) {
    return <CircleDetailSkeleton />;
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

  const viewer = members.find((m) => m.user_id === viewerId) || null;
  const isLeader = viewer?.role === 'leader';

  const paidUserIds = new Set(contributions.map((c) => c.user_id).filter(Boolean));
  const paidCount = paidUserIds.size;
  const viewerHasPaid = paidUserIds.has(viewerId);

  const status = deriveStatus(circle, members.length, paidCount);
  const heroDark = isDarkHero(status);
  // Hero is intentionally NOT themed: light gradients (e.g. the green collecting
  // state) keep BLACK text in both light and dark mode — '#2a2a2a', never
  // colors.ink (which flips to near-white in dark). Dark gradients use white.
  const heroText = heroDark ? '#fff' : '#2a2a2a';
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
  // poolPerRound is what remains after each member's 10% insurance is held
  // back — matches ContributionAmountScreen / NewCircleContext exactly.
  const poolPerRound = totalPool - insurance;
  const netPayout = poolPerRound * (1 - SERVICE_FEE_RATE);

  const recipientSlot = circle.current_round || 1;
  const recipient = members.find((m) => m.slot_number === recipientSlot) || null;
  const recipientName =
    `${recipient?.profile?.first_name || ''} ${recipient?.profile?.last_name || ''}`.trim()
    || 'Member';

  const paidMembers = members
    .filter((m) => paidUserIds.has(m.user_id))
    .map((m) => {
      const c = contributions.find((c) => c.user_id === m.user_id);
      return { ...m, paid_at: c?.paid_at, amount: c?.amount };
    });

  const showContributeButton =
    status === 'COLLECTING' && !viewerHasPaid && viewer != null;

  /* ─────────── Action handlers ─────────── */

  const handleBack = () => navigation.goBack();
  const handleViewMembers = () =>
    navigation.navigate('CircleMembersList', { circleId });
  const handleViewAnalytics = () =>
    navigation.navigate('CircleAnalytics', { circleId });
  const handleViewChat = () =>
    navigation.navigate('ChatDetail', {
      circleId,
      circleName: circle.name,
      avatarUrl: circle.avatar_url,
    });
  const handleSettings = () =>
    navigation.navigate('EditCircleSettings', { circleId });
  const handleViewSchedule = () =>
    navigation.navigate('PayoutSchedule', { circleId });
  const handleSendReminder = () =>
    navigation.navigate('SendReminder', { circleId });

  const openContributeModal = () => {
    if (status === 'FORMING') {
      Alert.alert(
        'Cycle hasn’t started',
        'Contributions open once all members have joined the circle.'
      );
      return;
    }
    setModal({ kind: 'contribute', loading: false });
  };

  const confirmContribute = async () => {
    setModal((m) => ({ ...m, loading: true }));
    try {
      const { error: rpcErr } = await supabase.rpc('record_contribution', {
        p_circle_id: circleId,
      });
      if (rpcErr) throw rpcErr;
      setModal({ kind: 'none', loading: false });
      await loadData();
    } catch (e) {
      setModal({ kind: 'none', loading: false });
      // Tier monthly cap is the only error worth a custom title — the
      // server's exception begins with MONTHLY_CAP_EXCEEDED: and includes
      // a user-readable explanation after the colon.
      const raw = e.message || '';
      if (raw.startsWith('MONTHLY_CAP_EXCEEDED:')) {
        Alert.alert(
          'Monthly limit reached',
          raw.replace(/^MONTHLY_CAP_EXCEEDED:\s*/, '').trim()
            + '\n\nUpgrade your tier or wait for next month to continue.',
          [
            { text: 'OK', style: 'cancel' },
            { text: 'View tier', onPress: () => navigation.navigate('VerificationStatus') },
          ]
        );
      } else {
        Alert.alert(
          'Could not record contribution',
          raw || 'Please try again.'
        );
      }
    }
  };

  const openDisburseModal = () => {
    setModal({ kind: 'disburse', loading: false });
  };

  const confirmDisburse = async () => {
    setModal((m) => ({ ...m, loading: true }));
    try {
      const { error: rpcErr } = await supabase.rpc('disburse_round', {
        p_circle_id: circleId,
      });
      if (rpcErr) throw rpcErr;
      setModal({ kind: 'none', loading: false });
      await loadData();
      Alert.alert(
        'Disbursed',
        `${formatNaira(netPayout)} has been sent to ${recipientName}.`
      );
    } catch (e) {
      setModal({ kind: 'none', loading: false });
      Alert.alert('Could not disburse', e.message || 'Please try again.');
    }
  };

  const openRestartModal = () => setModal({ kind: 'restart', loading: false });

  const confirmRestart = async () => {
    setModal((m) => ({ ...m, loading: true }));
    try {
      // Wipe old payouts and contributions for this circle
      const { error: payoutErr } = await supabase
        .from('payouts').delete().eq('circle_id', circleId);
      if (payoutErr) throw payoutErr;

      const { error: contribErr } = await supabase
        .from('contributions').delete().eq('circle_id', circleId);
      if (contribErr) throw contribErr;

      // Decide target status based on whether the active roster fills the original limit.
      // If under-filled, go back to 'forming' so the leader can add more members
      // before contributions reopen. member_limit itself is left untouched
      // because it has DB check constraints that may forbid lowering it.
      const enoughMembers = members.length >= (circle.member_limit || 1);
      const targetStatus = enoughMembers ? 'active' : 'forming';

      const { error: circleErr } = await supabase
        .from('circles')
        .update({
          status: targetStatus,
          current_round: 1,
        })
        .eq('id', circleId);
      if (circleErr) throw circleErr;

      setModal({ kind: 'none', loading: false });
      await loadData();
      Alert.alert(
        'Circle restarted',
        targetStatus === 'active'
          ? `A new cycle has begun with ${members.length} member${members.length === 1 ? '' : 's'}.`
          : `The circle is now in forming stage. Invite ${(circle.member_limit || 0) - members.length} more member${((circle.member_limit || 0) - members.length) === 1 ? '' : 's'} to start the cycle.`
      );
    } catch (e) {
      setModal({ kind: 'none', loading: false });
      Alert.alert('Could not restart', e.message || 'Please try again.');
    }
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Reveal index={0}>
          <Header
            title={`Circle · ${circle.name}`}
            isLeader={isLeader}
            onBack={handleBack}
            onMembers={handleViewMembers}
            onAnalytics={handleViewAnalytics}
            onChat={handleViewChat}
            onSettings={handleSettings}
            colors={colors}
            styles={styles}
          />
        </Reveal>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: showContributeButton ? 24 : insets.bottom + 24 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Reveal index={1}>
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
          </Reveal>

          {/* Restart card: shown when cycle is completed AND viewer is leader */}
          {status === 'COMPLETED' && isLeader && (
            <Reveal index={2}>
              <LeaderRestartCard
                memberCount={members.length}
                onPress={openRestartModal}
                colors={colors}
                styles={styles}
              />
            </Reveal>
          )}

          {recipient && status !== 'FORMING' && status !== 'COMPLETED' && (
            <Reveal index={3}>
              <>
                <Text style={styles.sectionTitle}>This round's recipient</Text>

                {isLeader && status === 'READY' && (
                  <LeaderDisburseCard
                    slotNumber={recipientSlot}
                    onPress={openDisburseModal}
                    colors={colors}
                    styles={styles}
                  />
                )}

                {isLeader && status === 'COLLECTING' && (
                  <SendReminderButton onPress={handleSendReminder} colors={colors} styles={styles} />
                )}

                <RecipientCard
                  member={recipient}
                  slotNumber={recipientSlot}
                  statusLabel={
                    status === 'READY' ? 'Ready to receive' : 'Is collecting'
                  }
                  dueDate={circle.next_contribution_date}
                  colors={colors}
                  styles={styles}
                />
              </>
            </Reveal>
          )}

          {viewerHasPaid && status === 'COLLECTING' && (
            <Reveal index={4}>
              <View style={styles.paidNotice}>
                <Feather name="check-circle" size={18} color={colors.posText} />
                <Text style={styles.paidNoticeText}>
                  You've paid for Round {recipientSlot}. Waiting for {memberLimit - paidCount} more
                  {memberLimit - paidCount === 1 ? ' member' : ' members'}.
                </Text>
              </View>
            </Reveal>
          )}

          <Reveal index={5}>
            <StatsRow
              insurance={insurance}
              netPayout={netPayout}
              slotNumber={recipientSlot}
              colors={colors}
              styles={styles}
            />
          </Reveal>

          {/* Circle chat preview — latest message, taps through to full chat */}
          <Reveal index={6}>
            <ChatPreview
              circleId={circleId}
              circleName={circle.name}
              avatarUrl={circle.avatar_url}
            />
          </Reveal>

          <Reveal index={7}>
            <View style={styles.membersHeader}>
              <Text style={styles.membersHeaderTitle}>Members Status</Text>
              <Pressable onPress={handleViewSchedule} hitSlop={8}>
                <Text style={styles.scheduleLink}>View payout schedule {'>'}</Text>
              </Pressable>
            </View>
          </Reveal>

          <Reveal index={8}>
            {paidMembers.length === 0 ? (
              <View style={styles.emptyMembersWrap}>
                <Text style={styles.emptyMembersText}>
                  {status === 'FORMING'
                    ? 'Contributions will appear here once the cycle starts.'
                    : status === 'COMPLETED'
                    ? 'This cycle is complete.'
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
                    isLast={idx === paidMembers.length - 1}
                    colors={colors}
                    styles={styles}
                  />
                ))}
              </View>
            )}
          </Reveal>

          <Reveal index={9}>
            <View style={styles.footnote}>
              <Feather name="shield" size={16} color={colors.blue} />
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
          </Reveal>
        </ScrollView>
      </SafeAreaView>

      {showContributeButton && (
        <View
          style={[
            styles.ctaBar,
            { paddingBottom: Math.max(insets.bottom, 12) + 12 },
          ]}
        >
          <Pressable
            onPress={openContributeModal}
            style={({ pressed }) => [
              styles.ctaButton,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.ctaButtonText}>
              Make Contribution {formatNaira(pricePerMember)}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Contribute confirmation */}
      <PremiumConfirmModal
        visible={modal.kind === 'contribute'}
        onDismiss={() => setModal({ kind: 'none', loading: false })}
        iconName="arrow-up-right"
        iconBg="rgba(116, 255, 94, 0.18)"
        iconColor={colors.posText}
        title="Confirm contribution"
        subtitle={`You're paying for Round ${recipientSlot} of ${circle.name}.`}
        rows={[
          { label: 'Circle', value: circle.name },
          { label: 'Round', value: `${recipientSlot} of ${memberLimit}` },
          { label: 'Amount', value: formatNaira(pricePerMember), emphasis: true },
        ]}
        confirmLabel="Pay now"
        confirmTone="primary"
        loading={modal.loading}
        onConfirm={confirmContribute}
      />

      {/* Disburse confirmation */}
      <PremiumConfirmModal
        visible={modal.kind === 'disburse'}
        onDismiss={() => setModal({ kind: 'none', loading: false })}
        iconName="award"
        iconBg="rgba(252, 211, 77, 0.30)"
        iconColor="#b45309"
        title="Confirm disbursement"
        subtitle="This action cannot be undone."
        rows={[
          { label: 'Recipient', value: recipientName },
          { label: 'Slot', value: `#${recipientSlot}` },
          { label: 'Round', value: `${recipientSlot} of ${memberLimit}` },
          { label: 'Net payout', value: formatNaira(netPayout), emphasis: true },
        ]}
        confirmLabel="Disburse"
        confirmTone="danger"
        loading={modal.loading}
        onConfirm={confirmDisburse}
      />

      {/* Restart confirmation */}
      <PremiumConfirmModal
        visible={modal.kind === 'restart'}
        onDismiss={() => setModal({ kind: 'none', loading: false })}
        iconName="rotate-cw"
        iconBg="rgba(116, 255, 94, 0.18)"
        iconColor={colors.posText}
        title="Restart this circle"
        subtitle={
          members.length >= (circle.member_limit || 1)
            ? 'A new cycle will start immediately. All previous contributions and payouts will be cleared.'
            : `Roster is under-filled. The circle will return to forming until you reach ${circle.member_limit} members. Previous contributions and payouts will be cleared.`
        }
        rows={[
          { label: 'Active members', value: `${members.length} of ${circle.member_limit}` },
          { label: 'Next status', value: members.length >= (circle.member_limit || 1) ? 'Active · Round 1' : 'Forming' },
          { label: 'Previous data', value: 'Will be cleared', emphasis: true },
        ]}
        confirmLabel="Restart cycle"
        confirmTone="danger"
        loading={modal.loading}
        onConfirm={confirmRestart}
      />
    </View>
  );
}

/* ====================================================================== */
/* Sub-components                                                          */
/* ====================================================================== */

function Header({ title, isLeader, onBack, onMembers, onAnalytics, onChat, onSettings, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.headerActions}>
        <Pressable hitSlop={6} style={styles.headerIconBtn} onPress={onMembers}>
          <Feather name="users" size={18} color={colors.posText} />
        </Pressable>
        <Pressable hitSlop={6} style={styles.headerIconBtn} onPress={onAnalytics}>
          <Feather name="activity" size={18} color={colors.ink2} />
        </Pressable>
        <Pressable hitSlop={6} style={styles.headerIconBtn} onPress={onChat}>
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

/* HERO CARD — intentionally NOT themed. The gradient fills keep their exact
   light-mode values in both light and dark. The faint border distinguishes
   the card against the dark page background. */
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
      style={heroStyles.hero}
    >
      <View style={heroStyles.heroTopRow}>
        <Text style={[heroStyles.heroLabel, { color: heroText }]}>{roundText}</Text>
        <View style={[heroStyles.statusPill, { backgroundColor: pillBg }]}>
          <View style={[heroStyles.statusDot, { backgroundColor: '#fff' }]} />
          <Text style={[heroStyles.statusPillText, { color: '#fff' }]}>{status}</Text>
        </View>
      </View>

      <View style={heroStyles.heroAmountRow}>
        <Text style={[heroStyles.heroCurrency, { color: heroText }]}>₦</Text>
        <Text style={[heroStyles.heroAmount, { color: heroText }]}>
          {Math.round(collected).toLocaleString('en-NG')}
        </Text>
        <Text style={[heroStyles.heroTotal, { color: heroTextMuted }]}>
          /₦{Math.round(total).toLocaleString('en-NG')}
        </Text>
      </View>

      <Text style={[heroStyles.heroSubtext, { color: heroTextMuted }]}>
        {subtext}
      </Text>

      <View style={heroStyles.heroProgressLabelRow}>
        <Text style={[heroStyles.heroProgressLabel, { color: heroText }]}>
          {roundText.replace(' POOL', ' PROGRESS')}
        </Text>
        <Text style={[heroStyles.heroProgressPct, { color: heroText }]}>
          {Math.round(progressPct)}%
        </Text>
      </View>
      <View
        style={[heroStyles.heroProgressTrack, { backgroundColor: progressTrackColor }]}
      >
        <View
          style={[
            heroStyles.heroProgressFill,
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

function LeaderRestartCard({ memberCount, onPress, colors, styles }) {
  return (
    <View style={styles.restartCard}>
      <View style={styles.restartCardIcon}>
        <Feather name="rotate-cw" size={18} color={colors.posText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.restartCardTitle}>Cycle complete</Text>
        <Text style={styles.restartCardSubtitle}>
          Start a fresh cycle with {memberCount} active member{memberCount === 1 ? '' : 's'}
        </Text>
      </View>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.restartCardBtn,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.restartCardBtnText}>Restart</Text>
      </Pressable>
    </View>
  );
}

function LeaderDisburseCard({ slotNumber, onPress, colors, styles }) {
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

function SendReminderButton({ onPress, colors, styles }) {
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

function RecipientCard({ member, slotNumber, statusLabel, dueDate, colors, styles }) {
  const fullName =
    `${member.profile?.first_name || ''} ${member.profile?.last_name || ''}`.trim() ||
    'Member';
  const photoUrl = member.profile?.profile_photo_url;
  const dueLabel = dueDate
    ? new Date(dueDate).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      })
    : '—';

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
          SLOT #{slotNumber} · {fullName.toUpperCase()}
        </Text>
        <Text style={styles.recipientStatus}>{statusLabel}</Text>
      </View>
      <Text style={styles.recipientDate}>{dueLabel}</Text>
    </View>
  );
}

function StatsRow({ insurance, netPayout, slotNumber, colors, styles }) {
  return (
    <View style={styles.statsRow}>
      <View style={styles.statBox}>
        <Text style={styles.statLabel}>INSURANCE</Text>
        <Text style={[styles.statValue, { color: colors.amberD }]}>
          {formatNaira(insurance)}
        </Text>
      </View>
      <View style={styles.statBox}>
        <Text style={styles.statLabel}>NET TO SLOT #{slotNumber}</Text>
        <Text style={[styles.statValue, { color: colors.posText }]}>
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

function MemberRow({ member, isViewer, isLast, colors, styles }) {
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
          Paid {formatPaidAt(member.paid_at)}
        </Text>
      </View>
      <View style={styles.memberRight}>
        <Text style={styles.memberAmount}>{formatNaira(member.amount)}</Text>
        <Feather name="check-circle" size={16} color={colors.posText} style={{ marginTop: 4 }} />
      </View>
    </View>
  );
}

/* ====================================================================== */
/* Styles                                                                  */
/* ====================================================================== */

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 10,
  },
  headerBackBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: {
    flex: 1, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerIconBtn: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 4 },

  sectionTitle: {
    marginTop: 18, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink,
  },

  paidNotice: {
    marginTop: 12, padding: 12, borderRadius: 12,
    backgroundColor: 'rgba(116,255,94,0.12)',
    borderWidth: colors.hairline, borderColor: colors.posText,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  paidNoticeText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13,
    color: colors.ink, lineHeight: 18,
  },

  restartCard: {
    marginTop: 14, padding: 12, borderRadius: 14,
    backgroundColor: 'rgba(116, 255, 94, 0.12)',
    borderWidth: colors.hairline, borderColor: 'rgba(26, 122, 79, 0.30)',
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  restartCardIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(116, 255, 94, 0.30)',
    alignItems: 'center', justifyContent: 'center',
  },
  restartCardTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  restartCardSubtitle: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },
  restartCardBtn: {
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, backgroundColor: colors.posText,
    minWidth: 80, alignItems: 'center',
  },
  restartCardBtnText: { fontFamily: fonts.bodyBold, fontSize: 13, color: '#fff' },

  leaderCard: {
    marginTop: 12, padding: 12, borderRadius: 14,
    backgroundColor: 'rgba(252, 211, 77, 0.15)',
    borderWidth: colors.hairline, borderColor: 'rgba(180, 83, 9, 0.3)',
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  leaderCardIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(252, 211, 77, 0.5)',
    alignItems: 'center', justifyContent: 'center',
  },
  leaderCardTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  leaderCardSubtitle: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },
  leaderCardBtn: {
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, backgroundColor: colors.ink,
    minWidth: 80, alignItems: 'center',
  },
  leaderCardBtnText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.bg },

  reminderBtn: {
    marginTop: 12, height: 48, borderRadius: 14,
    backgroundColor: colors.amber,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  reminderBtnText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },

  recipientCard: {
    marginTop: 12, padding: 12, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  recipientAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.blueSub,
    alignItems: 'center', justifyContent: 'center',
  },
  recipientAvatarImg: { width: 40, height: 40, borderRadius: 20 },
  recipientAvatarText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.blueD },
  recipientSlot: {
    fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink2, letterSpacing: 0.5,
  },
  recipientStatus: {
    marginTop: 2, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink,
  },
  recipientDate: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.posText },

  statsRow: { marginTop: 12, flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1, padding: 10, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  statLabel: {
    fontFamily: fonts.bodyBold, fontSize: 9,
    color: colors.ink2, letterSpacing: 0.5,
  },
  statValue: { marginTop: 4, fontFamily: fonts.monoBold, fontSize: 14 },

  membersHeader: {
    marginTop: 18, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
  },
  membersHeaderTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  scheduleLink: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.posText },

  membersList: {
    marginTop: 10, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, overflow: 'hidden',
  },
  emptyMembersWrap: {
    marginTop: 10, padding: 16, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, borderStyle: 'dashed',
  },
  emptyMembersText: {
    fontFamily: fonts.bodyMedium, fontSize: 13,
    color: colors.ink2, textAlign: 'center', lineHeight: 18,
  },
  memberRow: {
    paddingHorizontal: 12, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  memberRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.borderS },
  memberAvatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.amberSub,
    alignItems: 'center', justifyContent: 'center',
  },
  memberAvatarImg: { width: 36, height: 36, borderRadius: 18 },
  memberAvatarText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.amberD },
  memberNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  youLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10,
    color: colors.ink3, letterSpacing: 0.5,
  },
  memberName: {
    flexShrink: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink,
  },
  leaderBadge: {
    paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 4, backgroundColor: colors.amberSub,
  },
  leaderBadgeText: {
    fontFamily: fonts.bodyBold, fontSize: 9,
    color: colors.amberD, letterSpacing: 0.5,
  },
  memberSlot: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink2,
  },
  memberRight: { alignItems: 'flex-end' },
  memberAmount: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.ink },

  footnote: {
    marginTop: 14, padding: 12, borderRadius: 12,
    backgroundColor: 'rgba(51, 157, 255, 0.08)',
    borderWidth: colors.hairline, borderColor: 'rgba(51, 157, 255, 0.3)',
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
  },
  footnoteText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink2, lineHeight: 16,
  },
  footnoteBold: { fontFamily: fonts.bodyBold, color: colors.ink },
  footnoteHighlight: { fontFamily: fonts.bodyBold, color: colors.blue },

  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  ctaButton: {
    height: 54, borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaButtonText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onGreen },
});

/* HERO styles — intentionally NOT themed. The hero card (the big round-pool
   gradient at the top) keeps its exact light-mode gradient in both themes.
   Hero picked: the prominent LinearGradient collecting/forming/ready/done
   card showing the round pool balance + progress bar. */
const heroStyles = StyleSheet.create({
  hero: {
    borderRadius: 20, padding: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  heroTopRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  heroLabel: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.5 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.5 },
  heroAmountRow: { marginTop: 14, flexDirection: 'row', alignItems: 'baseline' },
  heroCurrency: { fontFamily: fonts.heading, fontSize: 24, marginRight: 2 },
  heroAmount: { fontFamily: fonts.heading, fontSize: 36, letterSpacing: -1 },
  heroTotal: { marginLeft: 6, fontFamily: fonts.monoMedium, fontSize: 14 },
  heroSubtext: { marginTop: 4, fontFamily: fonts.bodySemiBold, fontSize: 12 },
  heroProgressLabelRow: {
    marginTop: 18, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
  },
  heroProgressLabel: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 0.5 },
  heroProgressPct: { fontFamily: fonts.monoBold, fontSize: 12 },
  heroProgressTrack: { marginTop: 8, height: 6, borderRadius: 3, overflow: 'hidden' },
  heroProgressFill: { height: '100%', borderRadius: 3 },
});
