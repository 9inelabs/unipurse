import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useProfile } from '../lib/useProfile';
import { useDashboard } from '../lib/useDashboard';
import { formatNaira, formatNairaK } from '../data/dashboardMockData';
import Skeleton from '../components/Skeleton';
import Reveal from '../components/Reveal';

function getInitials(firstName, lastName) {
  const a = (firstName?.[0] || '').toUpperCase();
  const b = (lastName?.[0] || '').toUpperCase();
  return (a + b) || '?';
}

function formatTodayDate() {
  const d = new Date();
  return d.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
}

function formatMonthLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
}

function formatDateShort(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

// ─── Main screen ──────────────────────────────────────────────────────
export default function Dashboard() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { profile } = useProfile();
  const { circles, stats, activity, loading, refresh } = useDashboard();

  useFocusEffect(
    useCallback(() => { refresh(); }, [refresh])
  );

  if (loading && !stats) {
    return <DashboardSkeleton />;
  }

  if (circles.length === 0) {
    return <EmptyDashboard profile={profile} stats={stats} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Reveal index={0}>
          <Header
            profile={profile}
            stats={stats}
            navigation={navigation}
            onChat={() => navigation.navigate('CircleChats')}
          />
        </Reveal>
        <Reveal index={1}>
          <HeroCard stats={stats} />
        </Reveal>
        {stats.upcomingAmount > 0 && (
          <Reveal index={2}>
            <UpcomingAlert stats={stats} navigation={navigation} />
          </Reveal>
        )}
        <Reveal index={3}>
          <ProtectionRow
            stats={stats}
            onPress={() => navigation.navigate('InsurancePool')}
          />
        </Reveal>
        <Reveal index={4}>
          <CirclesSection
            circles={circles}
            totalCircles={stats.totalCircles}
            navigation={navigation}
          />
        </Reveal>
        <Reveal index={5}>
          <ActivitySection activity={activity} navigation={navigation} />
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Skeleton mockup ──────────────────────────────────────────────────
function DashboardSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Skeleton width={32} height={32} borderRadius={8} />
            <Skeleton width={36} height={36} borderRadius={18} />
            <View style={{ gap: 5 }}>
              <Skeleton width={140} height={11} borderRadius={3} />
              <Skeleton width={100} height={16} borderRadius={4} />
            </View>
          </View>
          <Skeleton width={36} height={36} borderRadius={8} />
        </View>

        <Skeleton width="100%" height={260} borderRadius={20} style={{ marginBottom: 12 }} />
        <Skeleton width="100%" height={62} borderRadius={14} style={{ marginBottom: 18 }} />

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Skeleton width={100} height={16} borderRadius={4} />
            <Skeleton width={140} height={12} borderRadius={3} />
          </View>
          <Skeleton width="100%" height={142} borderRadius={18} style={{ marginBottom: 8 }} />
          <Skeleton width="100%" height={142} borderRadius={18} style={{ marginBottom: 8 }} />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Skeleton width={130} height={16} borderRadius={4} />
            <Skeleton width={56} height={12} borderRadius={3} />
          </View>
          <View style={styles.activityCard}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.activityRow, i < 2 && styles.activityRowBorder]}>
                <Skeleton width={34} height={34} borderRadius={10} />
                <View style={{ flex: 1, gap: 5 }}>
                  <Skeleton width="65%" height={13} borderRadius={3} />
                  <Skeleton width="45%" height={11} borderRadius={3} />
                </View>
                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                  <Skeleton width={80} height={13} borderRadius={3} />
                  <Skeleton width={50} height={10} borderRadius={3} />
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────
function EmptyDashboard({ profile, stats }) {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const initials = profile ? getInitials(profile.first_name, profile.last_name) : '';
  const firstName = profile?.first_name || '';
  const notificationCount = stats?.notificationCount || 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {profile?.profile_photo_url ? (
              <Image source={{ uri: profile.profile_photo_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            )}
            <View>
              <Text style={styles.headerDate}>{formatTodayDate()}</Text>
              {profile && <Text style={styles.headerGreeting}>Hey, {firstName}</Text>}
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={styles.bellBtn}
              onPress={() => navigation.navigate('Notifications')}
            >
              <Feather name="bell" size={16} color={colors.ink} />
              {notificationCount > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{notificationCount}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.emptyWrap}>
        <View style={styles.emptyIcon}>
          <Feather name="users" size={56} color={colors.green} />
        </View>
        <Text style={styles.emptyTitle}>Start your first circle</Text>
        <Text style={styles.emptyBody}>
          Save together and get paid out one at a time. Invite friends or family to a circle and watch your goal grow.
        </Text>
        <Pressable
          onPress={() => navigation.navigate('CreateCircle')}
          style={styles.emptyCTA}
        >
          <Feather name="plus" size={18} color={colors.onGreen} />
          <Text style={styles.emptyCTAText}>Create a circle</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// ─── Header ───────────────────────────────────────────────────────────
function Header({ profile, stats, onChat, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const initials = profile ? getInitials(profile.first_name, profile.last_name) : '';
  const firstName = profile?.first_name || '';

  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {/* Profile avatar */}
        {profile?.profile_photo_url ? (
          <Image source={{ uri: profile.profile_photo_url }} style={styles.avatar} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
        )}

        {/* Greeting block */}
        <View>
          <Text style={styles.headerDate}>{formatTodayDate()}</Text>
          {profile && <Text style={styles.headerGreeting}>Hey, {firstName}</Text>}
        </View>
      </View>

      <View style={styles.headerActions}>
        <Pressable style={styles.chatBtn} onPress={onChat}>
          <Feather name="message-circle" size={16} color={colors.ink} />
          <Text style={styles.chatBtnLabel}>Circle Chat</Text>
          {stats.chatUnreadCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{stats.chatUnreadCount}</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          style={styles.bellBtn}
          onPress={() => navigation.navigate('Notifications')}
        >
          <Feather name="bell" size={16} color={colors.ink} />
          {stats.notificationCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{stats.notificationCount}</Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

// ─── Live status dot ──────────────────────────────────────────────────
// Slowly pulses between full and ~10% opacity to read as a "live" status.
function LiveDot() {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.10, duration: 900, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1,    duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[heroStyles.heroMonthDot, { opacity }]} />;
}

// ─── Hero ─────────────────────────────────────────────────────────────
// Kept hardcoded (same dark gradient + accents) in BOTH themes per design.
// A faint border + elevation keep it distinct on the dark page background.
function HeroCard({ stats }) {
  return (
    <LinearGradient
      colors={['#1a1a1a', '#20281f', '#2b4631', '#3c6e48', '#52ab5e', '#74ff5e']}
      locations={[0, 0.45, 0.95, 1, 1, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={heroStyles.heroCard}
    >
      <View style={heroStyles.heroTopRow}>
        <Text style={heroStyles.heroLabel}>CONTRIBUTED THIS MONTH</Text>
        <View style={heroStyles.heroMonthPill}>
          <LiveDot />
          <Text style={heroStyles.heroMonthText}>{formatMonthLabel()}</Text>
        </View>
      </View>

      <View style={heroStyles.heroAmountRow}>
        <Text style={heroStyles.heroCurrency}>₦</Text>
        <Text style={heroStyles.heroAmount}>{formatNaira(stats.contributedThisMonth)}</Text>
        <Text style={heroStyles.heroDecimals}>.00</Text>
      </View>

      <View style={heroStyles.heroComparisonRow}>
        <Text style={heroStyles.heroComparisonText}>
          Across {stats.activeCircles} {stats.activeCircles === 1 ? 'circle' : 'circles'}
        </Text>
        {stats.vsLastMonth > 0 && (
          <>
            <View style={heroStyles.heroDeltaPill}>
              <Feather name="trending-up" size={10} color="#74ff5e" />
              <Text style={heroStyles.heroDeltaText}>+₦{formatNaira(stats.vsLastMonth)}</Text>
            </View>
            <Text style={heroStyles.heroVsText}>vs last month</Text>
          </>
        )}
      </View>

      <View style={heroStyles.heroDivider} />

      <View style={heroStyles.heroStatsRow}>
        <View style={heroStyles.heroStatCol}>
          <Text style={heroStyles.heroStatLabel}>ACTIVE CIRCLES</Text>
          <Text style={heroStyles.heroStatValue}>{stats.activeCircles}</Text>
          <Text style={heroStyles.heroStatSub}>
            {stats.leadingCount} leading · {stats.memberCount} member
          </Text>
        </View>

        <View style={[heroStyles.heroStatCol, { alignItems: 'center' }]}>
          <Text style={heroStyles.heroStatLabel}>NEXT PAYOUT</Text>
          <Text style={[heroStyles.heroStatValue, { color: '#74ff5e' }]}>
            {stats.nextPayoutAmount > 0
              ? `₦${formatNaira(stats.nextPayoutAmount)}`
              : '—'}
          </Text>
          <Text style={heroStyles.heroStatSub}>
            {stats.nextPayoutDate
              ? `${formatDateShort(stats.nextPayoutDate)} · ${stats.nextPayoutDaysLeft}d`
              : 'No upcoming payout'}
          </Text>
        </View>

        <View style={[heroStyles.heroStatCol, { alignItems: 'flex-end' }]}>
          <Text style={heroStyles.heroStatLabel}>ON-TIME RATE</Text>
          <Text style={[heroStyles.heroStatValue, { color: '#ffb423' }]}>
            {stats.onTimeRate}%
          </Text>
          <Text style={heroStyles.heroStatSub}>Trust score {stats.trustScore}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

// ─── Upcoming alert ───────────────────────────────────────────────────
function UpcomingAlert({ stats, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const onPress = () => {
    if (stats.upcomingCircleId) {
      navigation.navigate('CircleDetail', { circleId: stats.upcomingCircleId });
    }
  };
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.upcomingCard, pressed && { opacity: 0.92 }]}
    >
      <View style={{ flex: 1 }}>
        <View style={styles.upcomingDuePill}>
          <Feather name="clock" size={9} color={colors.onGreen} />
          <Text style={styles.upcomingDueText}>
            {stats.upcomingDaysLeft === 0 ? 'DUE TODAY' : `DUE IN ${stats.upcomingDaysLeft} DAY${stats.upcomingDaysLeft === 1 ? '' : 'S'}`}
          </Text>
        </View>
        <Text style={styles.upcomingName}>{stats.upcomingCircleName}</Text>
        <Text style={styles.upcomingMeta}>
          Round {stats.upcomingRound} · {formatDateShort(stats.upcomingDate)}
        </Text>
      </View>

      <View style={styles.upcomingRight}>
        <Text style={styles.upcomingAmount}>₦{formatNaira(stats.upcomingAmount)}</Text>
        <View style={styles.payEarlyBtn}>
          <Text style={styles.payEarlyText}>Pay now</Text>
          <Feather name="arrow-right" size={11} color={colors.amber} />
        </View>
      </View>
    </Pressable>
  );
}

function ProtectionRow({ stats, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.protectionRow, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.protectionIconBox}>
        <Feather name="shield" size={18} color={colors.green} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.protectionTitle}>Your protection</Text>
        <Text style={styles.protectionSub}>
          Pool: ₦{formatNaira(stats.protectionPool)} · Backed by {stats.protectionBackedBy}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.ink3} />
    </Pressable>
  );
}

// ─── My Circles section ────────────────────────────────────────────────
function CirclesSection({ circles, totalCircles, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const hasMore = totalCircles > circles.length;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>My Circles</Text>
        {hasMore && (
          <Pressable onPress={() => navigation.navigate('Circles')}>
            <Text style={styles.sectionLink}>
              View all ({totalCircles})
            </Text>
          </Pressable>
        )}
      </View>

      {circles.map((circle) => (
        <CircleCard
          key={circle.id}
          circle={circle}
          onPress={() => navigation.navigate('CircleDetail', { circleId: circle.id })}
        />
      ))}
    </View>
  );
}

function CircleCard({ circle, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const progressPct = Math.min(
    (circle.progressCurrent / Math.max(circle.progressTotal, 1)) * 100,
    100
  );

  let statusColor = colors.ink3;
  let statusLabel = `Round ${circle.current_round || 1} of ${circle.member_limit}`;
  let StatusIcon = <Feather name="clock" size={10} color={statusColor} />;

  if (circle.status === 'completed') {
    statusColor = colors.blueD;
    statusLabel = 'Circle Ended';
    StatusIcon = <Feather name="check" size={10} color={statusColor} />;
  } else if (circle.status === 'forming') {
    statusColor = colors.ink3;
    statusLabel = 'Forming · invite members';
    StatusIcon = <Feather name="users" size={10} color={statusColor} />;
  } else if (circle.mySlot && circle.mySlot === circle.current_round) {
    statusColor = colors.amberD;
    statusLabel = 'Your turn';
    StatusIcon = <Feather name="clock" size={10} color={statusColor} />;
  }

  const isCompleted = circle.status === 'completed';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.circleCard,
        circle.isDue && styles.circleCardDue,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.circleTopRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.circleNameRow}>
            <Text style={styles.circleName}>{circle.name}</Text>
            {circle.isDue && (
              <View style={styles.dueBadge}>
                <Text style={styles.dueBadgeText}>DUE</Text>
              </View>
            )}
          </View>
          <View style={styles.circleMetaRow}>
            <Text style={styles.circleRound}>
              Round {circle.current_round || 1} of {circle.member_limit}
            </Text>
            <AvatarStack members={circle.members} extra={circle.extraMembers} />
          </View>
        </View>
        <RoleBadge role={circle.myRole} />
      </View>

      <View style={styles.circleProgressRow}>
        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${progressPct}%` }]} />
        </View>
        <Text style={styles.circleProgressAmount}>
          <Text style={{ color: colors.ink }}>{formatNairaK(circle.progressCurrent)}</Text>
          <Text style={{ color: colors.ink3 }}> / {formatNairaK(circle.progressTotal)}</Text>
        </Text>
      </View>

      <View style={styles.dashedDivider} />

      <View style={styles.circleFooter}>
        <View style={styles.circleStatusBox}>
          {StatusIcon}
          <Text style={[styles.circleStatusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
        {isCompleted ? (
          <Text style={styles.circleSlotText}>ALL PAID</Text>
        ) : circle.mySlot ? (
          <Text style={styles.circleSlotText}>
            SLOT #{circle.mySlot} · ₦
            {formatNaira(Number(circle.contribution_amount) * circle.member_limit)}
          </Text>
        ) : (
          <Text style={styles.circleSlotText}>SLOT NOT ASSIGNED</Text>
        )}
      </View>
    </Pressable>
  );
}

function AvatarStack({ members, extra }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!members || members.length === 0) return null;
  return (
    <View style={styles.avatarStack}>
      {members.map((m, i) => (
        <View
          key={i}
          style={[
            styles.miniAvatar,
            { backgroundColor: m.color, marginLeft: i === 0 ? 0 : -5 },
          ]}
        >
          <Text style={styles.miniAvatarText}>{m.initials}</Text>
        </View>
      ))}
      {extra > 0 && <Text style={styles.avatarStackPlus}>+{extra}</Text>}
    </View>
  );
}

function RoleBadge({ role }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isLeading = role === 'leader';
  return (
    <View
      style={[styles.roleBadge, isLeading ? styles.roleBadgeLeading : styles.roleBadgeMember]}
    >
      <Text
        style={[
          styles.roleBadgeText,
          isLeading ? { color: colors.amberD } : { color: colors.ink3 },
        ]}
      >
        {isLeading ? 'LEADING' : 'MEMBER'}
      </Text>
    </View>
  );
}

// ─── Activity section ─────────────────────────────────────────────────
function ActivitySection({ activity, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <Pressable onPress={() => navigation.navigate('Activity')}>
          <Text style={styles.sectionLink}>View all</Text>
        </Pressable>
      </View>

      {activity.length === 0 ? (
        <View style={styles.activityEmpty}>
          <Text style={styles.activityEmptyText}>No activity yet</Text>
        </View>
      ) : (
        <View style={styles.activityCard}>
          {activity.map((item, i) => (
            <ActivityRow key={item.id} item={item} isLast={i === activity.length - 1} />
          ))}
        </View>
      )}
    </View>
  );
}

function ActivityRow({ item, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  let iconName = 'arrow-down-left';
  let iconBg = colors.greenSub;
  let iconColor = colors.greenD;

  if (item.type === 'contribution') {
    iconName = 'arrow-up-right';
    iconBg = colors.amberSub;
    iconColor = colors.amberD;
  } else if (item.type === 'refund') {
    iconName = 'shield';
    iconBg = colors.blueSub;
    iconColor = colors.blueD;
  }

  const amountColor = item.sign === 'positive' ? colors.greenD : colors.ink;
  const amountPrefix = item.sign === 'positive' ? '+ ' : '- ';

  return (
    <View style={[styles.activityRow, !isLast && styles.activityRowBorder]}>
      <View style={[styles.activityIconBox, { backgroundColor: iconBg }]}>
        <Feather name={iconName} size={16} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.activityTitle} numberOfLines={1}>{item.title}</Text>
        <Text style={styles.activitySub}>{item.subtitle}</Text>
      </View>
      <View style={styles.activityRight}>
        <Text style={[styles.activityAmount, { color: amountColor }]}>
          {amountPrefix}₦{formatNaira(item.amount)}
        </Text>
        <Text style={styles.activityStatus}>{item.status}</Text>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────
const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 100, paddingTop: 10 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  // New: brand logo at the start of the header

  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  avatarText: { fontFamily: fonts.heading, fontSize: 13, color: colors.onGreen },
  headerDate: { fontFamily: fonts.bodyRegular, fontSize: 11, color: colors.ink3, marginBottom: 2 },
  headerGreeting: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink },
  bellBtn: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  chatBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chatBtnLabel: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.ink },
  bellBadge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: colors.bg },
  bellBadgeText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff' },

  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 80 },
  emptyIcon: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.greenSub, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, textAlign: 'center', marginBottom: 8 },
  emptyBody: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', lineHeight: 19, marginBottom: 24 },
  emptyCTA: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 14, backgroundColor: colors.green },
  emptyCTAText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.onGreen },

  upcomingCard: { backgroundColor: colors.amber, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  upcomingDuePill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: '#d2ac63', marginBottom: 8 },
  upcomingDueText: { fontFamily: fonts.bodyBold, fontSize: 8, color: colors.onGreen, letterSpacing: 0.7 },
  upcomingName: { fontFamily: fonts.heading, fontSize: 16, color: colors.onGreen, marginBottom: 2 },
  upcomingMeta: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  upcomingRight: { alignItems: 'flex-end', gap: 8 },
  upcomingAmount: { fontFamily: fonts.heading, fontSize: 15, color: colors.onGreen },
  payEarlyBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: colors.onGreen, borderRadius: 14 },
  payEarlyText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.amber },

  protectionRow: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  protectionIconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.greenSub, alignItems: 'center', justifyContent: 'center' },
  protectionTitle: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink, marginBottom: 2 },
  protectionSub: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },

  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink },
  sectionLink: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.green, textDecorationLine: 'underline' },

  circleCard: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: colors.hairline, borderColor: colors.border, padding: 14, marginBottom: 8 },
  circleCardDue: { borderWidth: 1, borderColor: colors.red },
  circleTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  circleNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  circleName: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink },
  dueBadge: { backgroundColor: colors.red, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  dueBadgeText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff', letterSpacing: 0.5 },
  circleMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleRound: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  avatarStack: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  miniAvatar: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.surface },
  miniAvatarText: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.onGreen },
  avatarStackPlus: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3, marginLeft: 2 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, borderWidth: colors.hairline },
  roleBadgeLeading: { backgroundColor: colors.amberSub, borderColor: colors.amberB },
  roleBadgeMember: { backgroundColor: colors.elev, borderColor: colors.borderS },
  roleBadgeText: { fontFamily: fonts.bodyMedium, fontSize: 9, letterSpacing: 0.4 },
  circleProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  progressBarFill: { height: '100%', backgroundColor: colors.amber, borderRadius: 2 },
  circleProgressAmount: { fontFamily: fonts.bodyMedium, fontSize: 10 },
  dashedDivider: { height: 1, borderBottomWidth: 1, borderColor: colors.border, borderStyle: 'dashed', marginBottom: 12 },
  circleFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  circleStatusBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  circleStatusText: { fontFamily: fonts.bodySemiBold, fontSize: 11 },
  circleSlotText: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink },

  activityCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 6 },
  activityEmpty: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: colors.hairline, borderColor: colors.border, padding: 24, alignItems: 'center' },
  activityEmptyText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  activityRowBorder: { borderBottomWidth: colors.hairline, borderBottomColor: colors.border },
  activityIconBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  activityTitle: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink, marginBottom: 4 },
  activitySub: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },
  activityRight: { alignItems: 'flex-end' },
  activityAmount: { fontFamily: fonts.bodyBold, fontSize: 13, marginBottom: 4 },
  activityStatus: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3, letterSpacing: 0.5 },
});

/* HERO styles — intentionally NOT themed. The gradient hero keeps its exact
   look in both light and dark. The faint border + elevation keep it distinct
   once the page background goes dark. */
const heroStyles = StyleSheet.create({
  heroCard: {
    borderRadius: 20, padding: 18, marginBottom: 12, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  heroLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: '#9b9b9b', letterSpacing: 0.6 },
  heroMonthPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(229,255,225,0.34)' },
  heroMonthDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#74ff5e' },
  heroMonthText: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: '#74ff5e' },
  heroAmountRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 8 },
  heroCurrency: { fontFamily: fonts.heading, fontSize: 16, color: '#9b9b9b', marginBottom: 4, marginRight: 2 },
  heroAmount: { fontFamily: fonts.heading, fontSize: 36, color: '#fff', letterSpacing: -1.5, lineHeight: 38 },
  heroDecimals: { fontFamily: fonts.heading, fontSize: 14, color: '#9b9b9b', marginBottom: 6 },
  heroComparisonRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 18 },
  heroComparisonText: { fontFamily: fonts.bodyMedium, fontSize: 11, color: '#9b9b9b' },
  heroDeltaPill: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  heroDeltaText: { fontFamily: fonts.bodyBold, fontSize: 11, color: '#74ff5e' },
  heroVsText: { fontFamily: fonts.bodyMedium, fontSize: 9, color: '#9b9b9b' },
  heroDivider: { height: 0.5, backgroundColor: 'rgba(217,217,217,0.3)', marginBottom: 20 },
  heroStatsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  heroStatCol: { flex: 1 },
  heroStatLabel: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#9b9b9b', letterSpacing: 0.4, marginBottom: 6 },
  heroStatValue: { fontFamily: fonts.heading, fontSize: 16, color: '#fff', marginBottom: 2 },
  heroStatSub: { fontFamily: fonts.bodyMedium, fontSize: 10, color: '#9b9b9b' },
});