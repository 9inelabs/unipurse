import { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import {
  CIRCLES_SUMMARY,
  MY_CIRCLES_LIST,
  formatNaira,
  formatNairaK,
} from '../data/circlesMockData';

const FILTERS = ['All', 'Leading', 'Member'];

export default function Circles({ navigation }) {
  const [activeFilter, setActiveFilter] = useState('All');

  // Filtered list + counts (counts always come from the full list)
  const allCount = MY_CIRCLES_LIST.length;
  const leadingCount = MY_CIRCLES_LIST.filter((c) => c.role === 'leading').length;
  const memberCount = MY_CIRCLES_LIST.filter((c) => c.role === 'member').length;
  const counts = { All: allCount, Leading: leadingCount, Member: memberCount };

  const filteredCircles = useMemo(() => {
    if (activeFilter === 'All') return MY_CIRCLES_LIST;
    if (activeFilter === 'Leading')
      return MY_CIRCLES_LIST.filter((c) => c.role === 'leading');
    return MY_CIRCLES_LIST.filter((c) => c.role === 'member');
  }, [activeFilter]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Circles</Text>
        <View style={styles.headerActions}>
          <Pressable style={styles.iconBtn}>
            <Feather name="search" size={18} color={colors.ink} />
          </Pressable>
          <Pressable style={styles.iconBtn}>
            <Feather name="bell" size={16} color={colors.ink} />
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>2</Text>
            </View>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Mini summary card with gradient */}
        <LinearGradient
          colors={['#1a1a1a', '#2a2a2a', '#3a6243', '#74ff5e']}
          locations={[0, 0.55, 0.85, 1.4]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.summaryCard}
        >
          <View>
            <Text style={styles.summaryLabel}>THIS MONTH</Text>
            <View style={styles.summaryAmountRow}>
              <Text style={styles.summaryCurrency}>₦</Text>
              <Text style={styles.summaryAmount}>
                {formatNaira(CIRCLES_SUMMARY.thisMonthContributed)}
              </Text>
            </View>
            <Text style={styles.summarySub}>contributed</Text>
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.summaryLabel}>NEXT PAYOUT</Text>
            <View style={styles.summaryAmountRow}>
              <Text style={[styles.summaryCurrency, { color: colors.green }]}>
                ₦
              </Text>
              <Text style={[styles.summaryAmount, { color: colors.green }]}>
                {formatNaira(CIRCLES_SUMMARY.nextPayoutAmount)}
              </Text>
            </View>
            <Text style={styles.summarySub}>
              in {CIRCLES_SUMMARY.nextPayoutInDays} days
            </Text>
          </View>
        </LinearGradient>

        {/* Filter pills */}
        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = f === activeFilter;
            return (
              <Pressable
                key={f}
                onPress={() => setActiveFilter(f)}
                style={[
                  styles.filterPill,
                  active && styles.filterPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}
                >
                  {f}
                </Text>
                <Text
                  style={[
                    styles.filterPillCount,
                    active && styles.filterPillCountActive,
                  ]}
                >
                  {counts[f]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Circle cards */}
        {filteredCircles.map((circle) => (
          <CircleCard key={circle.id} circle={circle} />
        ))}

        {/* Bottom spacer so FAB doesn't sit on top of the last card */}
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Floating Create Circle button */}
      <Pressable
        style={styles.fab}
        onPress={() => navigation.navigate('CreateCircle')}
      >
        <Feather name="users" size={14} color={colors.ink} />
        <Text style={styles.fabText}>Create Circle</Text>
      </Pressable>
    </SafeAreaView>
  );
}

// ─── Single circle card ─────────────────────────────────────────────────────
function CircleCard({ circle }) {
  const progressColor =
    circle.progressColor === 'green' ? colors.green : colors.amber;

  return (
    <Pressable
      style={[
        styles.circleCard,
        circle.isDue && styles.circleCardDue,
      ]}
    >
      {/* Top row: avatar + name + meta */}
      <View style={styles.cardTopRow}>
        <LinearGradient
          colors={['#74ff5e', '#1fbf75', '#2a8a6a']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.cardAvatar}
        >
          <Feather name="users" size={20} color={colors.ink} />
        </LinearGradient>

        <View style={{ flex: 1 }}>
          <View style={styles.cardNameRow}>
            <Text style={styles.cardName}>{circle.name}</Text>
            {circle.isDue && (
              <View style={styles.dueBadge}>
                <Text style={styles.dueBadgeText}>DUE</Text>
              </View>
            )}
          </View>
          <View style={styles.cardMetaRow}>
            <View style={styles.metaItem}>
              <Feather name="user" size={9} color={colors.ink3} />
              <Text style={styles.metaText}>{circle.memberCount}</Text>
            </View>
            <View style={styles.metaItem}>
              <Feather name="refresh-cw" size={9} color={colors.ink3} />
              <Text style={styles.metaText}>{circle.frequency}</Text>
            </View>
            <Text style={styles.metaText}>
              Round {circle.round}/{circle.totalRounds}
            </Text>
          </View>
        </View>
      </View>

      {/* Stats grid */}
      <View style={styles.statsBox}>
        <View style={styles.statsCol}>
          <Text style={styles.statsLabel}>ROUND POOL</Text>
          <Text style={styles.statsValue}>
            {formatNairaK(circle.roundPoolCurrent)}
            <Text style={styles.statsValueDim}>
              {' '}/{formatNairaK(circle.roundPoolTotal).replace('₦', '')}
            </Text>
          </Text>
        </View>

        <View style={[styles.statsCol, { alignItems: 'center' }]}>
          <Text style={styles.statsLabel}>MEMBERS PAID</Text>
          <Text style={styles.statsValue}>
            <Text style={{ color: colors.red }}>{circle.membersPaid}</Text>
            <Text style={styles.statsValueDim}>
              {' '}/{circle.totalMembers}
            </Text>
          </Text>
        </View>

        <View style={[styles.statsCol, { alignItems: 'flex-end' }]}>
          <Text style={styles.statsLabel}>YOUR SLOT</Text>
          <Text style={styles.statsValue}>#{circle.yourSlot}</Text>
        </View>
      </View>

      {/* Progress bar */}
      <View>
        <Text style={styles.progressLabel}>
          Round {circle.round} collection
        </Text>
        <View style={styles.progressBarBg}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${circle.progressPct * 100}%`,
                backgroundColor: progressColor,
              },
            ]}
          />
        </View>
      </View>
    </Pressable>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  headerTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 12,
  },
  iconBtn: {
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

  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },

  // Summary card
  summaryCard: {
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    color: colors.ink3,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  summaryAmountRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 4,
  },
  summaryCurrency: {
    fontFamily: fonts.heading,
    fontSize: 13,
    color: '#fff',
    marginBottom: 2,
    marginRight: 1,
  },
  summaryAmount: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: '#fff',
    letterSpacing: -1,
    lineHeight: 24,
  },
  summarySub: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink3,
  },

  // Filter row
  filterRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 0.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterPillActive: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  filterPillText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: '#747474',
  },
  filterPillTextActive: {
    color: colors.ink,
  },
  filterPillCount: {
    fontFamily: fonts.bodyRegular,
    fontSize: 10,
    color: colors.ink3,
  },
  filterPillCountActive: {
    color: '#5a7d50',
  },

  // Circle card
  circleCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 8,
  },
  circleCardDue: {
    borderWidth: 0.5,
    borderColor: colors.red,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  cardAvatar: {
    width: 45,
    height: 45,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  cardName: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: colors.ink,
  },
  dueBadge: {
    backgroundColor: colors.red,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dueBadgeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 8,
    color: '#fff',
    letterSpacing: 0.5,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink3,
  },

  // Stats box
  statsBox: {
    backgroundColor: '#f2f2f2',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statsCol: {
    flex: 1,
  },
  statsLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: colors.ink3,
    marginBottom: 2,
  },
  statsValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  statsValueDim: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink3,
  },

  // Progress
  progressLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: colors.ink3,
    marginBottom: 5,
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#d9d9d9',
    borderRadius: 32,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 32,
  },

  // FAB
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 42,
    backgroundColor: colors.green,
    shadowColor: colors.green,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 6,
  },
  fabText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.ink,
  },
});