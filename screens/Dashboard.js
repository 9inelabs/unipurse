import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import {
  DASHBOARD_SUMMARY,
  MOCK_CIRCLES,
  MOCK_ACTIVITY,
  formatNaira,
  formatNairaK,
} from '../data/dashboardMockData';

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function Dashboard() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Header />
        <HeroCard />
        <UpcomingAlert />
        <ProtectionRow />
        <CirclesSection />
        <ActivitySection />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── 1. Header ───────────────────────────────────────────────────────────────
function Header() {
  const s = DASHBOARD_SUMMARY;
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{s.userInitials}</Text>
        </View>
        <View>
          <Text style={styles.headerDate}>{s.todayDate}</Text>
          <Text style={styles.headerGreeting}>Hey, {s.userName}</Text>
        </View>
      </View>
      <Pressable style={styles.bellBtn}>
        <Feather name="bell" size={16} color={colors.ink} />
        {s.notificationCount > 0 && (
          <View style={styles.bellBadge}>
            <Text style={styles.bellBadgeText}>{s.notificationCount}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

// ─── 2. Hero Card (Contributed this month) ───────────────────────────────────
function HeroCard() {
  const s = DASHBOARD_SUMMARY;
  return (
    <LinearGradient
      colors={['#1a1a1a', '#2a2a2a', '#3a6243', '#74ff5e']}
      locations={[0, 0.55, 0.85, 1.4]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.heroCard}
    >
      {/* Top row: label + month pill */}
      <View style={styles.heroTopRow}>
        <Text style={styles.heroLabel}>CONTRIBUTED THIS MONTH</Text>
        <View style={styles.heroMonthPill}>
          <View style={styles.heroMonthDot} />
          <Text style={styles.heroMonthText}>{s.monthLabel}</Text>
        </View>
      </View>

      {/* Big amount */}
      <View style={styles.heroAmountRow}>
        <Text style={styles.heroCurrency}>₦</Text>
        <Text style={styles.heroAmount}>{formatNaira(s.contributedThisMonth)}</Text>
        <Text style={styles.heroDecimals}>.00</Text>
      </View>

      {/* Comparison row */}
      <View style={styles.heroComparisonRow}>
        <Text style={styles.heroComparisonText}>
          Across {s.activeCircles} circles
        </Text>
        <View style={styles.heroDeltaPill}>
          <Feather name="trending-up" size={10} color={colors.green} />
          <Text style={styles.heroDeltaText}>+₦{formatNaira(s.vsLastMonth)}</Text>
        </View>
        <Text style={styles.heroVsText}>vs April</Text>
      </View>

      {/* Divider */}
      <View style={styles.heroDivider} />

      {/* 3 stat columns */}
      <View style={styles.heroStatsRow}>
        <View style={styles.heroStatCol}>
          <Text style={styles.heroStatLabel}>ACTIVE CIRCLES</Text>
          <Text style={styles.heroStatValue}>{s.activeCircles}</Text>
          <Text style={styles.heroStatSub}>
            {s.leadingCount} leading · {s.memberCount} member
          </Text>
        </View>

        <View style={[styles.heroStatCol, { alignItems: 'center' }]}>
          <Text style={styles.heroStatLabel}>NEXT PAYOUT</Text>
          <Text style={[styles.heroStatValue, { color: colors.green }]}>
            ₦{formatNaira(s.nextPayoutAmount)}
          </Text>
          <Text style={styles.heroStatSub}>
            {s.nextPayoutDate} · {s.nextPayoutDaysLeft} days
          </Text>
        </View>

        <View style={[styles.heroStatCol, { alignItems: 'flex-end' }]}>
          <Text style={styles.heroStatLabel}>ON-TIME RATE</Text>
          <Text style={[styles.heroStatValue, { color: colors.amber }]}>
            {s.onTimeRate}%
          </Text>
          <Text style={styles.heroStatSub}>Trust score {s.trustScore}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

// ─── 3. Upcoming Alert (amber pay-early card) ────────────────────────────────
function UpcomingAlert() {
  const s = DASHBOARD_SUMMARY;
  return (
    <View style={styles.upcomingCard}>
      <View style={{ flex: 1 }}>
        <View style={styles.upcomingDuePill}>
          <Feather name="clock" size={9} color={colors.ink} />
          <Text style={styles.upcomingDueText}>
            DUE IN {s.upcomingDaysLeft} DAYS
          </Text>
        </View>
        <Text style={styles.upcomingName}>{s.upcomingCircleName}</Text>
        <Text style={styles.upcomingMeta}>
          Round {s.upcomingRound} · {s.upcomingDate} · auto debit
        </Text>
      </View>

      <View style={styles.upcomingRight}>
        <Text style={styles.upcomingAmount}>
          ₦{formatNaira(s.upcomingAmount)}
        </Text>
        <Pressable style={styles.payEarlyBtn}>
          <Text style={styles.payEarlyText}>Pay early</Text>
          <Feather name="arrow-right" size={11} color={colors.amber} />
        </Pressable>
      </View>
    </View>
  );
}

// ─── 4. Protection Row ───────────────────────────────────────────────────────
function ProtectionRow() {
  const s = DASHBOARD_SUMMARY;
  return (
    <Pressable style={styles.protectionRow}>
      <View style={styles.protectionIconBox}>
        <Feather name="shield" size={18} color={colors.green} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.protectionTitle}>Your protection</Text>
        <Text style={styles.protectionSub}>
          Pool: ₦{formatNaira(s.protectionPool)} · Backed by {s.protectionBackedBy}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.ink3} />
    </Pressable>
  );
}

// ─── 5. Circles Section ──────────────────────────────────────────────────────
function CirclesSection() {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>My Circles</Text>
        <Pressable>
          <Text style={styles.sectionLink}>View transaction history</Text>
        </Pressable>
      </View>

      {MOCK_CIRCLES.map((circle) => (
        <CircleCard key={circle.id} circle={circle} />
      ))}
    </View>
  );
}

function CircleCard({ circle }) {
  const progressPct = Math.min(
    (circle.progressCurrent / circle.progressTotal) * 100,
    100
  );

  // Pick a colour for the status text + icon
  let statusColor = colors.ink3;
  let StatusIcon = null;
  if (circle.status === 'your-turn') {
    statusColor = colors.amberD;
    StatusIcon = <Feather name="clock" size={10} color={statusColor} />;
  } else if (circle.status === 'paid') {
    statusColor = colors.greenD;
    StatusIcon = <Feather name="check-circle" size={10} color={statusColor} />;
  } else if (circle.status === 'ended') {
    statusColor = colors.blueD;
    StatusIcon = <Feather name="check" size={10} color={statusColor} />;
  }

  return (
    <Pressable style={styles.circleCard}>
      {/* Top section: name + role badge */}
      <View style={styles.circleTopRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.circleName}>{circle.name}</Text>
          <View style={styles.circleMetaRow}>
            <Text style={styles.circleRound}>
              Round {circle.round} of {circle.totalRounds}
            </Text>
            <AvatarStack
              members={circle.members}
              extra={circle.extraMembers}
            />
          </View>
        </View>
        <RoleBadge role={circle.role} />
      </View>

      {/* Progress bar + amount */}
      <View style={styles.circleProgressRow}>
        <View style={styles.progressBarBg}>
          <View
            style={[styles.progressBarFill, { width: `${progressPct}%` }]}
          />
        </View>
        <Text style={styles.circleProgressAmount}>
          <Text style={{ color: colors.ink }}>
            {formatNairaK(circle.progressCurrent)}
          </Text>
          <Text style={{ color: colors.ink3 }}>
            {' '}/ {formatNairaK(circle.progressTotal)}
          </Text>
        </Text>
      </View>

      {/* Dashed divider */}
      <View style={styles.dashedDivider} />

      {/* Footer: status + slot info */}
      <View style={styles.circleFooter}>
        <View style={styles.circleStatusBox}>
          {StatusIcon}
          <Text style={[styles.circleStatusText, { color: statusColor }]}>
            {circle.statusLabel}
          </Text>
        </View>
        {circle.allPaid ? (
          <Text style={styles.circleSlotText}>ALL PAID</Text>
        ) : (
          <Text style={styles.circleSlotText}>
            SLOT #{circle.slot} · ₦{formatNaira(circle.slotAmount)}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

// Small reusable: stack of overlapping member avatars
function AvatarStack({ members, extra }) {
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

// Small reusable: LEADING/MEMBER pill
function RoleBadge({ role }) {
  const isLeading = role === 'leading';
  return (
    <View
      style={[
        styles.roleBadge,
        isLeading ? styles.roleBadgeLeading : styles.roleBadgeMember,
      ]}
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

// ─── 6. Activity Section ─────────────────────────────────────────────────────
function ActivitySection() {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <Pressable>
          <Text style={styles.sectionLink}>View all</Text>
        </Pressable>
      </View>

      <View style={styles.activityCard}>
        {MOCK_ACTIVITY.map((item, i) => (
          <ActivityRow
            key={item.id}
            item={item}
            isLast={i === MOCK_ACTIVITY.length - 1}
          />
        ))}
      </View>
    </View>
  );
}

function ActivityRow({ item, isLast }) {
  // Per-type icon + background tint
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

  const amountColor =
    item.sign === 'positive' ? colors.greenD : colors.ink;
  const amountPrefix = item.sign === 'positive' ? '+ ' : '- ';

  return (
    <View
      style={[
        styles.activityRow,
        !isLast && styles.activityRowBorder,
      ]}
    >
      <View style={[styles.activityIconBox, { backgroundColor: iconBg }]}>
        <Feather name={iconName} size={16} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.activityTitle} numberOfLines={1}>
          {item.title}
        </Text>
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

// ─── Styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 10 },

  // ─── Header ───
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  avatarText: {
    fontFamily: fonts.heading,
    fontSize: 13,
    color: colors.ink,
  },
  headerDate: {
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: '#c3c3c3',
    marginBottom: 2,
  },
  headerGreeting: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
  },
  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  bellBadgeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    color: '#fff',
  },

  // ─── Hero Card ───
  heroCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  heroLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.ink3,
    letterSpacing: 0.6,
  },
  heroMonthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(229,255,225,0.34)',
    borderWidth: 0.5,
    borderColor: colors.greenD,
  },
  heroMonthDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.green,
  },
  heroMonthText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    color: colors.green,
  },
  heroAmountRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 8,
  },
  heroCurrency: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink3,
    marginBottom: 4,
    marginRight: 2,
  },
  heroAmount: {
    fontFamily: fonts.heading,
    fontSize: 36,
    color: '#fff',
    letterSpacing: -1.5,
    lineHeight: 38,
  },
  heroDecimals: {
    fontFamily: fonts.heading,
    fontSize: 14,
    color: colors.ink3,
    marginBottom: 6,
  },
  heroComparisonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 18,
  },
  heroComparisonText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
  },
  heroDeltaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  heroDeltaText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.green,
  },
  heroVsText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 9,
    color: colors.ink3,
  },
  heroDivider: {
    height: 0.5,
    backgroundColor: 'rgba(217,217,217,0.3)',
    marginBottom: 20,
  },
  heroStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroStatCol: {
    flex: 1,
  },
  heroStatLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    color: colors.ink3,
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  heroStatValue: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: '#fff',
    marginBottom: 2,
  },
  heroStatSub: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink3,
  },

  // ─── Upcoming Alert ───
  upcomingCard: {
    backgroundColor: colors.amber,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  upcomingDuePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
    backgroundColor: '#d2ac63',
    marginBottom: 8,
  },
  upcomingDueText: {
    fontFamily: fonts.bodyBold,
    fontSize: 8,
    color: colors.ink,
    letterSpacing: 0.7,
  },
  upcomingName: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 2,
  },
  upcomingMeta: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
  },
  upcomingRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  upcomingAmount: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: colors.ink,
  },
  payEarlyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: colors.ink,
    borderRadius: 14,
  },
  payEarlyText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.amber,
  },

  // ─── Protection Row ───
  protectionRow: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ededed',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  protectionIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#e9fff4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  protectionTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.ink,
    marginBottom: 2,
  },
  protectionSub: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
  },

  // ─── Section common ───
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
  },
  sectionLink: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.green,
    textDecorationLine: 'underline',
  },

  // ─── Circle Card ───
  circleCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 0.5,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 8,
  },
  circleTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  circleName: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 5,
  },
  circleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  circleRound: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  miniAvatarText: {
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    color: colors.ink,
  },
  avatarStackPlus: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
    marginLeft: 2,
  },

  // Role badge
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 0.5,
  },
  roleBadgeLeading: {
    backgroundColor: '#fffae8',
    borderColor: '#ffd480',
  },
  roleBadgeMember: {
    backgroundColor: '#ededed',
    borderColor: '#bfbfbf',
  },
  roleBadgeText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 9,
    letterSpacing: 0.4,
  },

  // Progress bar
  circleProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  progressBarBg: {
    flex: 1,
    height: 3,
    backgroundColor: '#e9e9e9',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.amber,
    borderRadius: 2,
  },
  circleProgressAmount: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
  },

  dashedDivider: {
    height: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    marginBottom: 12,
  },

  circleFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  circleStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  circleStatusText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
  },
  circleSlotText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink,
  },

  // ─── Activity card ───
  activityCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  activityRowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },
  activityIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink,
    marginBottom: 4,
  },
  activitySub: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
  },
  activityRight: {
    alignItems: 'flex-end',
  },
  activityAmount: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    marginBottom: 4,
  },
  activityStatus: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink3,
    letterSpacing: 0.5,
  },
});