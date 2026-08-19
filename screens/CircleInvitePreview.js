import { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import PrimaryButton from '../components/PrimaryButton';
import Skeleton from '../components/Skeleton';
import PremiumCapModal from '../components/PremiumCapModal';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { computeNetPayout } from '../lib/payoutMath';
import { intervalLabel } from '../lib/cycleMath';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

const INSURANCE_RATE = 0.1;
const SERVICE_FEE_RATE = 0.02;

function formatNaira(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}

function getInitials(name) {
  if (!name) return '??';
  return name.trim().substring(0, 2).toUpperCase();
}

function getDayName(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-US', { weekday: 'long' });
}

function getDebitFrequencyLabel(frequency, dateStr) {
  if (frequency === 'weekly') return `every ${getDayName(dateStr)}`;
  if (frequency === 'monthly') return 'every month';
  if (frequency === 'daily') return 'every day';
  return '';
}

function getDebitLabel(frequency) {
  if (frequency === 'weekly') return 'Your weekly debit';
  if (frequency === 'monthly') return 'Your monthly debit';
  if (frequency === 'daily') return 'Your daily debit';
  return 'Your debit';
}

// (frequency label now rendered via intervalLabel from lib/cycleMath)

function getPayoutDate(startDate, slot, frequency) {
  if (!startDate || !slot) return '';
  const date = new Date(startDate);
  const offset = slot - 1;
  if (frequency === 'weekly') date.setDate(date.getDate() + offset * 7);
  else if (frequency === 'monthly') date.setMonth(date.getMonth() + offset);
  else if (frequency === 'daily') date.setDate(date.getDate() + offset);
  return date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    .toUpperCase();
}

// Build the rows + body for the PremiumCapModal from the JSONB
// payload returned by would_joining_exceed_cap or raised by join_circle.
function buildCapModalContent(payload) {
  const cap = Number(payload?.cap || 100000);
  const existing = Number(payload?.existing || 0);
  const newCircle = Number(payload?.new_circle || 0);
  return {
    title: 'Joining would exceed your limit',
    body:
      'Your active circles plus this one would push you over your Tier 1 ' +
      'monthly transaction limit during the month you receive your payout.',
    rows: [
      { label: 'Active circles (max/mo)', value: `₦${formatNaira(existing)}` },
      {
        label: 'This circle would add',
        value: `₦${formatNaira(newCircle)}`,
        tone: 'danger',
      },
      { label: 'Tier 1 monthly limit', value: `₦${formatNaira(cap)}` },
    ],
  };
}

export default function CircleInvitePreview({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const inviteCode = route.params?.code;
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [circle, setCircle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const joiningRef = useRef(false);
  const [error, setError] = useState(null);

  // Cap-exceeded branded modal — driven by either pre-flight or server error.
  const [capModal, setCapModal] = useState({
    visible: false,
    title: '',
    body: '',
    rows: [],
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!inviteCode) throw new Error('Missing invite code');
        const { data, error: rpcErr } = await supabase.rpc(
          'preview_circle_by_code',
          { p_code: inviteCode }
        );
        if (cancelled) return;
        if (rpcErr) throw rpcErr;
        if (!data || data.length === 0) {
          throw new Error(
            'This invite is invalid, expired, or the circle is no longer accepting members.'
          );
        }
        setCircle(data[0]);
      } catch (e) {
        console.error('Failed to load invite:', e);
        if (!cancelled) setError(e.message || 'Could not load circle');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inviteCode]);

  const handleShare = async () => {
    if (!circle) return;
    try {
      const url = `unipurse.app/i/${circle.invite_code}`;
      await Share.share({
        message: `Check out this UniPurse circle "${circle.name}": https://${url}`,
        url: `https://${url}`,
      });
    } catch {
      /* user cancelled */
    }
  };

  const handleJoin = async () => {
    if (joiningRef.current) return;
    joiningRef.current = true;
    setJoining(true);

    try {
      // ── Pre-flight cap check ──
      // would_joining_exceed_cap is cheap (a few aggregates), and intercepting
      // here means the user sees a clean branded modal instead of a server
      // exception. p_user_id defaults to auth.uid() server-side.
      try {
        const { data: capCheck, error: capErr } = await supabase.rpc(
          'would_joining_exceed_cap',
          { p_circle_id: circle.id }
        );
        if (!capErr && capCheck?.blocked) {
          const content = buildCapModalContent(capCheck);
          setCapModal({ visible: true, ...content });
          joiningRef.current = false;
          setJoining(false);
          return;
        }
        // capErr (e.g. DB not migrated yet) → fall through to the server
        // join_circle call, which is the source of truth either way.
      } catch (_) {
        // Same as above — let the authoritative server check run.
      }

      // ── Authoritative join ──
      const { error: rpcErr } = await supabase.rpc('join_circle', {
        p_code: inviteCode,
      });
      if (rpcErr) throw rpcErr;

      // Drop the join screens from the stack and show the success screen.
      // Going back from CircleJoined will land on Dashboard (Circles tab).
      navigation.reset({
        index: 1,
        routes: [
          { name: 'Dashboard' },
          {
            name: 'CircleJoined',
            params: {
              circleName: circle.name,
              yourSlot,
              payoutAmount: netPayout,
              payoutDate,
            },
          },
        ],
      });
    } catch (e) {
      console.error('Join failed:', e);
      const raw = e.message || '';

      // Server-side fallback: if the cap RPC missed (race condition or older
      // client), the join_circle function raises TIER_CAP_BLOCKS_JOIN:<json>.
      // Parse the JSON and show the same premium modal.
      if (raw.startsWith('TIER_CAP_BLOCKS_JOIN:')) {
        try {
          const jsonText = raw.replace(/^TIER_CAP_BLOCKS_JOIN:\s*/, '').trim();
          const payload = JSON.parse(jsonText);
          const content = buildCapModalContent(payload);
          setCapModal({ visible: true, ...content });
        } catch (_) {
          // JSON parse failed — fall back to a basic alert with the explanation.
          Alert.alert(
            'Joining would exceed your limit',
            'Your active circles plus this one would push you over your ' +
              'Tier 1 monthly transaction limit. Upgrade to Tier 2 to continue.'
          );
        }
      } else {
        Alert.alert(
          'Could not join',
          raw || 'Something went wrong. Please try again.'
        );
      }
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  /* ───────────────────────── Skeleton loading state ───────────────────────── */
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <HeaderBar onBack={() => navigation.goBack()} title="Circle Invite" colors={colors} styles={styles} />

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 100 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Skeleton width="100%" height={104} borderRadius={18} />

          <View style={styles.leaderBlock}>
            <Skeleton width={36} height={36} borderRadius={18} />
            <Skeleton width={56} height={16} borderRadius={8} style={{ marginTop: 6 }} />
            <Skeleton width={150} height={14} borderRadius={4} style={{ marginTop: 4 }} />
            <Skeleton width={200} height={11} borderRadius={3} />
          </View>

          <View style={styles.chipsRow}>
            <Skeleton width={120} height={32} borderRadius={22} />
            <Skeleton width={150} height={32} borderRadius={22} />
          </View>

          <View style={styles.previewCardSkeleton}>
            <View style={styles.previewHeader}>
              <View style={styles.previewHeaderLeft}>
                <Skeleton width={32} height={32} borderRadius={10} />
                <Skeleton width={160} height={13} borderRadius={3} style={{ flex: 0 }} />
              </View>
              <Skeleton width={90} height={22} borderRadius={12} />
            </View>

            <View style={styles.previewRows}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={styles.previewRow}>
                  <Skeleton width={150} height={11} borderRadius={3} />
                  <Skeleton width={70} height={12} borderRadius={3} />
                </View>
              ))}
              <View style={styles.previewRowDivider}>
                <Skeleton width={160} height={13} borderRadius={3} />
                <Skeleton width={100} height={16} borderRadius={3} />
              </View>
            </View>
          </View>

          <Skeleton width={140} height={11} borderRadius={3} style={{ marginBottom: 8 }} />

          <View style={styles.agreementList}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.agreementItem}>
                <Skeleton width={22} height={22} borderRadius={6} />
                <View style={{ flex: 1, gap: 5 }}>
                  <Skeleton width="92%" height={12} borderRadius={3} />
                  <Skeleton width="65%" height={12} borderRadius={3} />
                </View>
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={[styles.bottomButtonWrap, { bottom: insets.bottom + 16 }]}>
          <Skeleton width="100%" height={54} borderRadius={16} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !circle) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <HeaderBar onBack={() => navigation.goBack()} title="Circle Invite" colors={colors} styles={styles} />
        <View style={styles.errorWrap}>
          <Feather name="alert-circle" size={32} color={colors.red} />
          <Text style={styles.errorTitle}>Invalid invite</Text>
          <Text style={styles.errorText}>
            {error || 'This invite is not valid.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const leaderName = circle.leader_name?.trim() || 'Unknown';
  const memberCount = Number(circle.member_count || 0);
  const memberLimit = Number(circle.member_limit || 0);
  const isFull = memberCount >= memberLimit;
  const contribution = Number(circle.contribution_amount || 0);
  const debit = contribution;
  // Net payout via the shared helper — subtracts the insurance fee per member,
  // then the service fee on the pool (matches ContributionAmountScreen exactly).
  const { insuranceCut, netPayout } = computeNetPayout({
    contributionAmount: contribution,
    memberCount: memberLimit,
    insuranceRate: INSURANCE_RATE,
    serviceFeeRate: SERVICE_FEE_RATE,
  });
  const yourSlot = Math.min(memberCount + 1, memberLimit);
  const payoutDate = getPayoutDate(circle.start_date, yourSlot, circle.frequency);
  const debitDayLabel = getDebitFrequencyLabel(circle.frequency, circle.start_date);
  const debitLabel = getDebitLabel(circle.frequency);

  const trustScore = Number(circle.leader_trust_score || 0);
  const completedCycles = Number(circle.leader_completed_cycles || 0);

  // Pale-tint→white gradient: switch for dark mode
  const previewCardColors = isDark
    ? ['#15231a', colors.surface]
    : ['#ffffff', '#e5ffe1'];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Reveal index={0}>
        <HeaderBar
          onBack={() => navigation.goBack()}
          title="Circle Invite"
          onShare={handleShare}
          colors={colors}
          styles={styles}
        />
      </Reveal>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Reveal index={1}>
          <LinearGradient
            colors={['#1a1a1a', '#2d3a2d', '#4a8a4a', '#74ff5e']}
            locations={[0, 0.4, 0.75, 1]}
            start={{ x: 0, y: 0.1 }}
            end={{ x: 1, y: 0.7 }}
            style={styles.heroCard}
          >
            <View style={styles.heroIcon}>
              <Feather name="users" size={20} color="#fff" />
            </View>
            <Text style={styles.heroName} numberOfLines={2}>
              {circle.name}
            </Text>
          </LinearGradient>
        </Reveal>

        <Reveal index={2}>
          <View style={styles.leaderBlock}>
            {circle.leader_avatar_url ? (
              <Image
                source={{ uri: circle.leader_avatar_url }}
                style={styles.leaderAvatarImage}
              />
            ) : (
              <View style={styles.leaderAvatar}>
                <Text style={styles.leaderAvatarText}>{getInitials(leaderName)}</Text>
              </View>
            )}
            <View style={styles.leaderPill}>
              <Text style={styles.leaderPillText}>LEADER</Text>
            </View>
            <Text style={styles.leaderName}>{`Led by ${leaderName}`}</Text>
            <Text style={styles.leaderStats}>
              {`Trust score ${trustScore} · ${completedCycles} completed cycle${completedCycles === 1 ? '' : 's'}`}
            </Text>
          </View>
        </Reveal>

        <Reveal index={3}>
          <View style={styles.chipsRow}>
            <View style={styles.chip}>
              <Feather name="users" size={11} color={colors.ink} />
              <Text style={styles.chipText}>
                {`${memberCount}/${memberLimit} members`}
              </Text>
            </View>
            <View style={styles.chip}>
              <Text style={styles.chipNaira}>₦</Text>
              <Text style={styles.chipText}>
                {`${formatNaira(contribution)} / ${intervalLabel(circle)}`}
              </Text>
            </View>
          </View>
        </Reveal>

        <Reveal index={4}>
          <LinearGradient
            colors={previewCardColors}
            start={{ x: 1, y: 1 }}
            end={{ x: 0, y: 0 }}
            style={styles.previewCard}
          >
            <View style={styles.previewHeader}>
              <View style={styles.previewHeaderLeft}>
                <View style={styles.boltIcon}>
                  <Feather name="zap" size={14} color="#1fbf75" />
                </View>
                <Text style={styles.previewHeaderText}>
                  {`You're joining ${memberCount} other${memberCount === 1 ? '' : 's'}`}
                </Text>
              </View>
              <View style={styles.slotPill}>
                <Text style={styles.slotPillText}>
                  {`SLOT #${yourSlot}${payoutDate ? ` · ${payoutDate}` : ''}`}
                </Text>
              </View>
            </View>

            <View style={styles.previewRows}>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>Contribution per member</Text>
                <Text style={styles.previewValue}>₦{formatNaira(contribution)}</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>
                  {`Insurance pool (${Math.round(INSURANCE_RATE * 100)}%)`}
                </Text>
                <Text style={styles.previewValue}>-₦{formatNaira(insuranceCut)}</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>{debitLabel}</Text>
                <Text style={styles.previewValue}>₦{formatNaira(debit)}</Text>
              </View>
              <View style={styles.previewRowDivider}>
                <Text style={styles.previewLabelBold}>Expected payout (net)</Text>
                <Text style={styles.previewValueGreen}>
                  ₦{formatNaira(netPayout)}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </Reveal>

        <Reveal index={5}>
          <>
            <Text style={styles.agreementHeader}>YOU'RE AGREEING TO</Text>
            <View style={styles.agreementList}>
              <AgreementItem colors={colors} styles={styles}>
                <Text style={styles.agreementText}>
                  Your bank is debited{' '}
                  <Text style={styles.agreementBold}>
                    ₦{formatNaira(debit)} {debitDayLabel}
                  </Text>
                </Text>
              </AgreementItem>
              <AgreementItem colors={colors} styles={styles}>
                <Text style={styles.agreementText}>
                  If you default, your BVN{' '}
                  <Text style={styles.agreementBold}>is reported after 14 days</Text>
                </Text>
              </AgreementItem>
              <AgreementItem colors={colors} styles={styles}>
                <Text style={styles.agreementText}>
                  You complete the full {memberLimit}-round cycle unless approved exit
                </Text>
              </AgreementItem>
              <AgreementItem colors={colors} styles={styles}>
                <Text style={styles.agreementText}>
                  {`${Math.round(INSURANCE_RATE * 100)}% goes into the `}
                  <Text style={styles.agreementBold}>insurance pool</Text>
                  , refunded if clean
                </Text>
              </AgreementItem>
              <AgreementItem colors={colors} styles={styles}>
                <Text style={styles.agreementText}>
                  {`${Math.round(SERVICE_FEE_RATE * 100)}% service fee on payout · receive `}
                  <Text style={styles.agreementBold}>₦{formatNaira(netPayout)}</Text>
                  {' net'}
                </Text>
              </AgreementItem>
            </View>
          </>
        </Reveal>
      </ScrollView>

      <View style={[styles.bottomButtonWrap, { bottom: insets.bottom + 16 }]}>
        <PrimaryButton
          label={
            joining ? 'Joining...' : isFull ? 'Circle is full' : 'Join Circle'
          }
          onPress={handleJoin}
          disabled={joining || isFull}
        />
      </View>

      {/* Tier-cap modal — appears when joining would push the user over their
          monthly limit. Tapping Upgrade routes to VerificationStatus, where
          they can complete Tier 2 verification. */}
      <PremiumCapModal
        visible={capModal.visible}
        title={capModal.title}
        body={capModal.body}
        rows={capModal.rows}
        onDismiss={() => setCapModal((m) => ({ ...m, visible: false }))}
        onUpgrade={() => {
          setCapModal((m) => ({ ...m, visible: false }));
          navigation.navigate('VerificationStatus');
        }}
      />
    </SafeAreaView>
  );
}

function HeaderBar({ onBack, title, onShare, colors, styles }) {
  return (
    <View style={styles.headerInline}>
      <Pressable
        onPress={onBack}
        style={styles.backBtn}
        accessibilityLabel="Go back"
      >
        <Feather name="chevron-left" size={18} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>{title}</Text>
      {onShare ? (
        <Pressable
          onPress={onShare}
          style={styles.shareBtn}
          accessibilityLabel="Share"
        >
          <Feather name="share-2" size={15} color={colors.ink} />
        </Pressable>
      ) : (
        <View style={styles.headerSpacer} />
      )}
    </View>
  );
}

function AgreementItem({ children, colors, styles }) {
  return (
    <View style={styles.agreementItem}>
      <View style={styles.agreementCheck}>
        <Feather name="check" size={14} color={colors.onGreen} />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  errorWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  errorTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
    marginTop: 8,
  },
  errorText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 19,
  },

  headerInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
  },
  backBtn: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtn: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: { width: 35, height: 35 },
  headerTitle: {
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
  },

  scrollContent: { paddingHorizontal: 20 },

  heroCard: {
    borderRadius: 18,
    paddingVertical: 32,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroName: {
    flexShrink: 1,
    fontFamily: fonts.heading,
    fontSize: 30,
    color: '#fff',
    letterSpacing: -1.5,
  },

  leaderBlock: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 6,
  },
  leaderAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.greenSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaderAvatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  leaderAvatarText: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.greenD,
  },
  leaderPill: {
    backgroundColor: colors.amberSub,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  leaderPillText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 8,
    color: colors.amber,
    letterSpacing: 0.5,
  },
  leaderName: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink,
    marginTop: 4,
  },
  leaderStats: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink2,
    marginTop: -2,
  },

  chipsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 11,
    marginBottom: 18,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink,
  },
  chipNaira: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.ink,
    lineHeight: 12,
  },

  previewCard: {
    borderRadius: 24,
    borderWidth: colors.hairline,
    borderColor: '#1fbf75',
    padding: 15,
    marginBottom: 24,
  },
  previewCardSkeleton: {
    borderRadius: 24,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    backgroundColor: colors.surface,
    padding: 15,
    marginBottom: 24,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  previewHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  boltIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewHeaderText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.ink,
    flex: 1,
  },
  slotPill: {
    backgroundColor: colors.greenSub,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  slotPillText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: '#1fbf75',
  },
  previewRows: { gap: 0 },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  previewRowDivider: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: colors.hairline,
    borderTopColor: colors.borderS,
    marginTop: 4,
  },
  previewLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink2,
  },
  previewLabelBold: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: colors.ink,
  },
  previewValue: {
    fontFamily: fonts.monoBold || fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink,
  },
  previewValueGreen: {
    fontFamily: fonts.monoBold || fonts.bodyBold,
    fontSize: 16,
    color: '#1fbf75',
  },

  agreementHeader: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.ink3,
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  agreementList: { gap: 5 },
  agreementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  agreementCheck: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agreementText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink,
    lineHeight: 17,
  },
  agreementBold: {
    fontFamily: fonts.bodySemiBold,
  },

  bottomButtonWrap: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
});
