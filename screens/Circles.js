import { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';

import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { supabase } from '../lib/supabase';
import { formatNaira, formatNairaK } from '../data/circlesMockData';

const FILTERS = ['All', 'Leading', 'Member'];

// "weekly" -> "Weekly" etc. so the meta row reads naturally.
function capitalizeCadence(c) {
  if (c === 'weekly') return 'Weekly';
  if (c === 'monthly') return 'Monthly';
  if (c === 'daily') return 'Daily';
  return c || '—';
}

// Convert a raw DB circle row (with its embedded circle_members) into the
// shape the CircleCard expects. Same field names as the original mock data,
// so the card markup below didn't need to change.
function mapDbCircleToCard(circle, userId) {
  const members = circle.circle_members || [];
  const memberCount = members.length;
  const myMembership = members.find((m) => m.user_id === userId);

  const isLeader = myMembership?.role === 'leader';
  const yourSlot = myMembership?.slot_number ?? 1;

  const memberLimit = circle.member_limit ?? memberCount;
  const totalRounds = memberLimit;
  // current_round = 0 while forming; show 1 in UI so the card doesn't say "Round 0".
  const round = Math.max(1, circle.current_round || 0);

  // Contributions aren't wired yet — every circle is in "forming" state,
  // so 0 members have paid this round. When the contribute flow is built,
  // this will be a count from the contributions table for the current round.
  const membersPaid = 0;
  const totalMembers = memberLimit;
  const roundPoolTotal = (circle.contribution_amount || 0) * memberLimit;
  const roundPoolCurrent = (circle.contribution_amount || 0) * membersPaid;
  const progressPct = memberLimit > 0 ? membersPaid / memberLimit : 0;

  return {
    id: circle.id,
    name: circle.name,
    avatarUrl: circle.avatar_url,
    memberCount,
    frequency: capitalizeCadence(circle.frequency),
    round,
    totalRounds,
    roundPoolCurrent,
    roundPoolTotal,
    membersPaid,
    totalMembers,
    yourSlot,
    role: isLeader ? 'leading' : 'member',
    isDue: false, // wired later when contributions exist
    progressPct,
    progressColor: progressPct >= 1 ? 'green' : 'amber',
  };
}

export default function Circles({ navigation }) {
  const [activeFilter, setActiveFilter] = useState('All');
  const [circles, setCircles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCircles = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) {
        setCircles([]);
        return;
      }

      // RLS guarantees we only see circles where the user is a member.
      // The nested circle_members select gives us all co-members of each circle
      // (also via RLS), which we use to compute memberCount and the user's role.
      const { data, error } = await supabase
        .from('circles')
        .select(
          `
          id,
          name,
          contribution_amount,
          frequency,
          member_limit,
          current_round,
          status,
          start_date,
          next_contribution_date,
          created_at,
          avatar_url,
          circle_members (user_id, role, slot_number)
        `
        )
        .order('created_at', { ascending: false });

      if (error) throw error;

      const mapped = (data || []).map((c) => mapDbCircleToCard(c, userId));
      setCircles(mapped);
    } catch (e) {
      console.error('Failed to load circles:', e);
      Alert.alert('Could not load circles', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Re-load every time the screen comes into focus. This covers the user
  // returning from the Create Circle wizard (so the new circle appears
  // immediately) without us having to pass a callback prop.
  useFocusEffect(
    useCallback(() => {
      loadCircles();
    }, [loadCircles])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadCircles(true);
    setRefreshing(false);
  }, [loadCircles]);

  // Filter counts always come from the full list, not the filtered subset
  const counts = useMemo(
    () => ({
      All: circles.length,
      Leading: circles.filter((c) => c.role === 'leading').length,
      Member: circles.filter((c) => c.role === 'member').length,
    }),
    [circles]
  );

  const filteredCircles = useMemo(() => {
    if (activeFilter === 'All') return circles;
    if (activeFilter === 'Leading') {
      return circles.filter((c) => c.role === 'leading');
    }
    return circles.filter((c) => c.role === 'member');
  }, [circles, activeFilter]);

  // Summary card stats. Both zero until contributions/payouts are wired.
  const summary = useMemo(
    () => ({
      thisMonthContributed: 0,
      nextPayoutAmount: 0,
      nextPayoutInDays: null,
    }),
    [circles]
  );

  const isEmpty = !loading && circles.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Circles</Text>
        <View style={styles.headerActions}>
         <Pressable
            style={styles.iconBtn}
            onPress={() => navigation.navigate('JoinCircle')}
          >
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

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : isEmpty ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconWrap}>
            <Feather name="users" size={28} color={colors.ink3} />
          </View>
          <Text style={styles.emptyTitle}>No circles yet</Text>
          <Text style={styles.emptySubtitle}>
            Start your first circle and invite friends or family to save together.
          </Text>
          <Pressable
            style={styles.emptyCta}
            onPress={() => navigation.navigate('CreateCircle')}
          >
            <Feather name="plus" size={14} color={colors.ink} />
            <Text style={styles.emptyCtaText}>Create your first circle</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.ink3}
            />
          }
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
                  {formatNaira(summary.thisMonthContributed)}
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
                  {formatNaira(summary.nextPayoutAmount)}
                </Text>
              </View>
              <Text style={styles.summarySub}>
                {summary.nextPayoutInDays != null
                  ? `in ${summary.nextPayoutInDays} days`
                  : 'no upcoming'}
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
                  style={[styles.filterPill, active && styles.filterPillActive]}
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

          {/* Circle cards — tapping a card opens its detail screen */}
          {filteredCircles.map((circle) => (
            <CircleCard
              key={circle.id}
              circle={circle}
              onPress={() =>
                navigation.navigate('CircleDetail', { circleId: circle.id })
              }
            />
          ))}

          {/* Sub-empty state when the active filter has no matches */}
          {filteredCircles.length === 0 && (
            <View style={styles.subEmptyWrap}>
              <Text style={styles.subEmptyText}>
                {activeFilter === 'Leading'
                  ? "You're not leading any circles."
                  : "You're not a member of any circles."}
              </Text>
            </View>
          )}

          {/* Bottom spacer so FAB doesn't cover the last card */}
          <View style={{ height: 80 }} />
        </ScrollView>
      )}

      {/* Floating Create Circle button — only when not empty (empty has its own CTA) */}
      {!isEmpty && !loading && (
        <Pressable
          style={styles.fab}
          onPress={() => navigation.navigate('CreateCircle')}
        >
          <Feather name="users" size={14} color={colors.ink} />
          <Text style={styles.fabText}>Create Circle</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

// ─── Single circle card ─────────────────────────────────────────────────────
function CircleCard({ circle, onPress }) {
  const progressColor =
    circle.progressColor === 'green' ? colors.green : colors.amber;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.circleCard,
        circle.isDue && styles.circleCardDue,
        pressed && { opacity: 0.85 },
      ]}
    >
      {/* Top row: avatar + name + meta */}
      <View style={styles.cardTopRow}>
        {circle.avatarUrl ? (
          <Image
            source={{ uri: circle.avatarUrl }}
            style={styles.cardAvatarImage}
          />
        ) : (
          <LinearGradient
            colors={['#74ff5e', '#1fbf75', '#2a8a6a']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cardAvatar}
          >
            <Feather name="users" size={20} color={colors.ink} />
          </LinearGradient>
        )}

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
              {' '}
              /{formatNairaK(circle.roundPoolTotal).replace('₦', '')}
            </Text>
          </Text>
        </View>

        <View style={[styles.statsCol, { alignItems: 'center' }]}>
          <Text style={styles.statsLabel}>MEMBERS PAID</Text>
          <Text style={styles.statsValue}>
            <Text style={{ color: colors.red }}>{circle.membersPaid}</Text>
            <Text style={styles.statsValueDim}> /{circle.totalMembers}</Text>
          </Text>
        </View>

        <View style={[styles.statsCol, { alignItems: 'flex-end' }]}>
          <Text style={styles.statsLabel}>YOUR SLOT</Text>
          <Text style={styles.statsValue}>#{circle.yourSlot}</Text>
        </View>
      </View>

      {/* Progress bar */}
      <View>
        <Text style={styles.progressLabel}>Round {circle.round} collection</Text>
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
  headerActions: { flexDirection: 'row', gap: 12 },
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
  bellBadgeText: { fontFamily: fonts.bodyBold, fontSize: 9, color: '#fff' },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 20 },

  // Loader
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Empty state (no circles at all)
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 60,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    textAlign: 'center',
    marginBottom: 22,
    lineHeight: 19,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 42,
    backgroundColor: colors.green,
  },
  emptyCtaText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.ink,
  },

  // Sub-empty (filter has no matches)
  subEmptyWrap: { paddingVertical: 32, alignItems: 'center' },
  subEmptyText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    textAlign: 'center',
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
  summarySub: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.ink3 },

  // Filter row
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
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
  filterPillTextActive: { color: colors.ink },
  filterPillCount: {
    fontFamily: fonts.bodyRegular,
    fontSize: 10,
    color: colors.ink3,
  },
  filterPillCountActive: { color: '#5a7d50' },

  // Circle card
  circleCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 8,
  },
  circleCardDue: { borderWidth: 0.5, borderColor: colors.red },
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
  cardAvatarImage: {
    width: 45,
    height: 45,
    borderRadius: 12,
  },
  cardNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  cardName: { fontFamily: fonts.heading, fontSize: 15, color: colors.ink },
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
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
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
  statsCol: { flex: 1 },
  statsLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: colors.ink3,
    marginBottom: 2,
  },
  statsValue: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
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
  progressBarFill: { height: '100%', borderRadius: 32 },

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
  fabText: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.ink },
});