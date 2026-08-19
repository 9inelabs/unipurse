import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { supabase } from '../lib/supabase';
import { intervalLabel } from '../lib/cycleMath';
import Skeleton from '../components/Skeleton';
import Reveal from '../components/Reveal';

function getInitials(name) {
  if (!name) return '??';
  return name.trim().substring(0, 2).toUpperCase();
}

function shortLeader(fullName) {
  if (!fullName || !fullName.trim()) return 'Unknown';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0]}.`;
}

function getCycleLabel(memberLimit, frequency) {
  if (frequency === 'weekly') return `${memberLimit} wk`;
  if (frequency === 'monthly') return `${memberLimit} mo`;
  if (frequency === 'daily') return `${memberLimit} days`;
  return `${memberLimit} cyc`;
}

function formatNaira(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}

export default function JoinCircle({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Read device safe-area insets so the absolute-positioned safety note
  // sits above the gesture bar / nav buttons on any device.
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [loadingSuggested, setLoadingSuggested] = useState(true);
  const [searching, setSearching] = useState(false);

  const debounceRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.rpc('get_suggested_circles', {
          p_limit: 5,
        });
        if (cancelled) return;
        if (error) throw error;
        setSuggested(data || []);
      } catch (e) {
        console.error('Failed to load suggested circles:', e);
      } finally {
        if (!cancelled) setLoadingSuggested(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc('search_circles', {
          p_query: query.trim(),
          p_limit: 20,
        });
        if (error) throw error;
        setResults(data || []);
      } catch (e) {
        console.error('Search failed:', e);
        Alert.alert('Search error', e.message || 'Please try again.');
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSelectCircle = useCallback(
    (circle) => {
      navigation.navigate('CircleInvitePreview', { code: circle.invite_code });
    },
    [navigation]
  );

  const hasQuery = query.trim().length > 0;
  const listData = hasQuery ? results : suggested;
  const isLoadingList = hasQuery ? searching : loadingSuggested;

  // Reserve enough space at the bottom of the scroll content so the safety
  // note (which is absolute-positioned) never sits on top of the last card.
  // safety note height ≈ 54, plus 16 base offset, plus the device inset.
  const scrollBottomPadding = insets.bottom + 90;

  return (
    // Top edge only — bottom is handled manually below with insets.bottom
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <Reveal index={0}>
        <View style={styles.header}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            accessibilityLabel="Go back"
          >
            <Feather name="chevron-left" size={18} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Join a circle</Text>
        </View>
      </Reveal>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: scrollBottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Search input */}
        <Reveal index={1}>
          <View style={styles.searchInputRow}>
            <Feather name="search" size={13} color={colors.ink3} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Enter circle code or invite link"
              placeholderTextColor={colors.ink3}
              style={styles.searchInput}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {hasQuery && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Feather name="x" size={14} color={colors.ink3} />
              </Pressable>
            )}
          </View>
        </Reveal>

        {/* Tip (only when no query) */}
        {!hasQuery && (
          <Reveal index={2}>
            <View style={styles.tipBox}>
              <Text style={styles.tipText}>
                💡 Tip: ask the circle leader for a code or a unipurse.app/i/... link
              </Text>
            </View>
          </Reveal>
        )}

        {/* Section header */}
        <Reveal index={3}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionLabel}>
              {hasQuery ? 'SEARCH RESULTS' : 'SUGGESTED FOR YOU'}
            </Text>
            {!hasQuery && (
              <Text style={styles.sectionSubLabel}>Based on your contacts</Text>
            )}
          </View>
        </Reveal>

        {/* Loading: three skeleton result cards that mirror the real card shape */}
        {isLoadingList && (
          <>
            <SkeletonResultCard styles={styles} />
            <SkeletonResultCard styles={styles} />
            <SkeletonResultCard styles={styles} />
          </>
        )}

        {!isLoadingList && listData.length === 0 && (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>
              {hasQuery
                ? `No circles found for "${query.trim()}"`
                : 'No circles available right now. Ask a leader for an invite code.'}
            </Text>
          </View>
        )}

        {!isLoadingList &&
          listData.map((circle) => (
            <CircleResultCard
              key={circle.id}
              circle={circle}
              onPress={() => handleSelectCircle(circle)}
              styles={styles}
            />
          ))}
      </ScrollView>

      {/* Bottom safety note — pushed above the device gesture bar / nav buttons */}
      <View style={[styles.safetyNote, { bottom: insets.bottom + 16 }]}>
        <Feather name="shield" size={16} color={colors.posText} />
        <Text style={styles.safetyText}>
          Only join circles led by people you trust. UniPurse insures every cycle.
        </Text>
      </View>
    </SafeAreaView>
  );
}

/* ─── HERO: The summary card at top keeps its current colors in BOTH themes ─── */
/* CircleResultCard uses a blue gradient avatar (brand blue, not accent) — stays as-is */
function CircleResultCard({ circle, onPress, styles }) {
  return (
    <Pressable onPress={onPress} style={styles.resultCard}>
      <View style={styles.resultTopRow}>
        <LinearGradient
          colors={['#339dff', '#1568cc']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.resultAvatar}
        >
          <Text style={styles.resultAvatarText}>{getInitials(circle.name)}</Text>
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={styles.resultName} numberOfLines={1}>
            {circle.name}
          </Text>
          <Text style={styles.resultMeta} numberOfLines={1}>
            {`Leader: ${shortLeader(circle.leader_name)} · ${circle.member_count} of ${circle.member_limit} members`}
          </Text>
        </View>
      </View>

      <View style={styles.resultStatsRow}>
        <View style={styles.statCol}>
          <Text style={styles.statValue}>₦{formatNaira(circle.contribution_amount)}</Text>
          <Text style={styles.statLabel}>CONTRIBUTION</Text>
        </View>
        <View style={[styles.statCol, { alignItems: 'center' }]}>
          <Text style={styles.statValue}>{intervalLabel(circle)}</Text>
          <Text style={styles.statLabel}>FREQUENCY</Text>
        </View>
        <View style={[styles.statCol, { alignItems: 'flex-end' }]}>
          <Text style={styles.statValue}>
            {getCycleLabel(circle.member_limit, circle.frequency)}
          </Text>
          <Text style={styles.statLabel}>CYCLE</Text>
        </View>
      </View>
    </Pressable>
  );
}

// Skeleton placeholder that mirrors CircleResultCard's structure precisely
// so the layout doesn't shift when real data lands.
function SkeletonResultCard({ styles }) {
  return (
    <View style={styles.resultCard}>
      <View style={styles.resultTopRow}>
        <Skeleton width={42} height={42} borderRadius={14} />
        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton width="55%" height={14} borderRadius={3} />
          <Skeleton width="80%" height={11} borderRadius={3} />
        </View>
      </View>

      <View style={styles.resultStatsRow}>
        <View style={styles.statCol}>
          <Skeleton
            width={70}
            height={12}
            borderRadius={3}
            style={{ marginBottom: 4 }}
          />
          <Skeleton width={60} height={9} borderRadius={3} />
        </View>
        <View style={[styles.statCol, { alignItems: 'center' }]}>
          <Skeleton
            width={56}
            height={12}
            borderRadius={3}
            style={{ marginBottom: 4 }}
          />
          <Skeleton width={50} height={9} borderRadius={3} />
        </View>
        <View style={[styles.statCol, { alignItems: 'flex-end' }]}>
          <Skeleton
            width={42}
            height={12}
            borderRadius={3}
            style={{ marginBottom: 4 }}
          />
          <Skeleton width={32} height={9} borderRadius={3} />
        </View>
      </View>
    </View>
  );
}

/* ─── HERO styles — intentionally NOT themed ───────────────────────────────── */
/* JoinCircle has no single big hero banner (the list cards are uniform).       */
/* The safety note at the bottom uses greenSub/greenB tokens for correct dark.  */

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
    letterSpacing: -0.18,
  },

  scrollContent: { paddingHorizontal: 20 },

  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    paddingHorizontal: 16,
    height: 42,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.bodyRegular,
    fontSize: 13,
    color: colors.ink,
    padding: 0,
  },

  tipBox: {
    backgroundColor: colors.blueSub,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 18,
  },
  tipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink2,
    lineHeight: 16,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: colors.ink3,
    letterSpacing: 1.2,
  },
  sectionSubLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: colors.ink3,
    letterSpacing: 0.6,
  },

  emptyWrap: {
    paddingVertical: 32,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 18,
  },

  resultCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  resultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  resultAvatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultAvatarText: {
    fontFamily: fonts.heading,
    fontSize: 14,
    color: '#fff',
  },
  resultName: {
    fontFamily: fonts.heading,
    fontSize: 14,
    color: colors.ink,
    letterSpacing: -0.14,
    marginBottom: 2,
  },
  resultMeta: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink2,
  },
  resultStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 52,
    paddingTop: 6,
  },
  statCol: { flex: 1 },
  statValue: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.ink,
    marginBottom: 2,
  },
  statLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 9,
    color: colors.ink3,
    letterSpacing: 0.54,
  },

  // Bottom safety note — `bottom` is overridden in the JSX to use insets
  safetyNote: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.greenSub,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.greenB,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  safetyText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.ink,
    lineHeight: 16,
  },
});
