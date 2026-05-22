import { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import {
  ACTIVITY_SUMMARY,
  MOCK_ACTIVITY_LIST,
  formatNaira,
} from '../data/activityMockData';

const FILTERS = ['All', 'Contributions', 'Payouts', 'Refunds'];

// Map filter label to the transaction types it includes
const FILTER_TYPES = {
  Contributions: ['contribution'],
  Payouts: ['payout'],
  Refunds: ['refund'],
};

export default function Activity() {
  const [activeFilter, setActiveFilter] = useState('All');

  // Counts for each filter (computed from full list)
  const counts = useMemo(() => {
    return {
      All: MOCK_ACTIVITY_LIST.length,
      Contributions: MOCK_ACTIVITY_LIST.filter((t) => t.type === 'contribution').length,
      Payouts: MOCK_ACTIVITY_LIST.filter((t) => t.type === 'payout').length,
      Refunds: MOCK_ACTIVITY_LIST.filter((t) => t.type === 'refund').length,
    };
  }, []);

  // Filtered list based on active filter
  const filteredList = useMemo(() => {
    if (activeFilter === 'All') return MOCK_ACTIVITY_LIST;
    const types = FILTER_TYPES[activeFilter];
    return MOCK_ACTIVITY_LIST.filter((t) => types.includes(t.type));
  }, [activeFilter]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Activity</Text>
        <Pressable style={styles.iconBtn}>
          <Feather name="search" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Month summary card */}
        <SummaryCard />

        {/* Filter pills (horizontally scrollable so they don't squash) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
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
        </ScrollView>

        {/* Transaction list (all in one white card with dividers) */}
        <View style={styles.transactionCard}>
          {filteredList.length === 0 ? (
            <View style={styles.emptyState}>
              <Feather name="inbox" size={32} color={colors.ink3} />
              <Text style={styles.emptyText}>
                No {activeFilter.toLowerCase()} yet
              </Text>
            </View>
          ) : (
            filteredList.map((tx, i) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                isLast={i === filteredList.length - 1}
              />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Summary card ───────────────────────────────────────────────────────────
function SummaryCard() {
  const s = ACTIVITY_SUMMARY;
  return (
    <LinearGradient
      colors={['#e5ffe1', '#ffffff']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.summaryCard}
    >
      <View style={styles.summaryLeft}>
        <View style={styles.summaryIconBox}>
          <Feather name="trending-up" size={22} color={colors.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryTitle}>
            <Text style={{ fontFamily: fonts.bodySemiBold }}>{s.monthLabel} </Text>
            <Text style={styles.summaryTitleLight}>so far</Text>
          </Text>
          <Text style={styles.summarySub}>
            {s.contributions} contributions · {s.payouts} payout · {s.insuranceFund} insurance fund
          </Text>
        </View>
      </View>
      <Text style={styles.summaryAmount}>+ ₦{formatNaira(s.totalNet)}</Text>
    </LinearGradient>
  );
}

// ─── Transaction row ────────────────────────────────────────────────────────
function TransactionRow({ tx, isLast }) {
  // Pick icon + color treatment based on type
  let iconName = 'arrow-down-left';
  let iconBg = colors.greenSub;
  let iconColor = colors.greenD;

  if (tx.type === 'contribution') {
    iconName = 'arrow-up-right';
    iconBg = colors.amberSub;
    iconColor = colors.amberD;
  } else if (tx.type === 'refund') {
    iconName = 'shield';
    iconBg = colors.blueSub;
    iconColor = colors.blueD;
  } else if (tx.type === 'protected') {
    iconName = 'shield';
    iconBg = colors.greenSub;
    iconColor = colors.greenD;
  } else if (tx.type === 'payout') {
    iconName = 'trending-up';
    iconBg = colors.greenSub;
    iconColor = colors.greenD;
  }

  // Build the title with bold prefix + regular circle name
  const renderTitle = () => {
    if (tx.type === 'protected') {
      return <Text style={styles.txTitle}>{tx.title}</Text>;
    }
    return (
      <Text style={styles.txTitle} numberOfLines={1}>
        {tx.title}
        {tx.circle && (
          <Text style={styles.txTitleLight}>
            {' · '}{tx.circle}
          </Text>
        )}
      </Text>
    );
  };

  return (
    <View
      style={[
        styles.txRow,
        !isLast && styles.txRowBorder,
      ]}
    >
      <View style={[styles.txIconBox, { backgroundColor: iconBg }]}>
        <Feather name={iconName} size={18} color={iconColor} />
      </View>

      <View style={{ flex: 1 }}>
        {renderTitle()}
        <Text style={styles.txMeta}>{tx.meta}</Text>
      </View>

      {/* Right side: amount + date OR protected status */}
      <View style={styles.txRight}>
        {tx.type === 'protected' ? (
          <>
            <Text style={styles.txStatusLabel}>{tx.statusLabel}</Text>
            <Text style={styles.txStatusNote}>{tx.statusNote}</Text>
          </>
        ) : (
          <>
            <Text
              style={[
                styles.txAmount,
                {
                  color:
                    tx.sign === 'positive' ? colors.greenD : colors.ink,
                },
              ]}
            >
              {tx.sign === 'positive' ? '+ ' : '- '}₦{formatNaira(tx.amount)}
            </Text>
            <Text style={styles.txDate}>{tx.date}</Text>
          </>
        )}
      </View>
    </View>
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
    paddingBottom: 14,
  },
  headerTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
    letterSpacing: -0.5,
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

  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },

  // Summary card
  summaryCard: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0.5,
    borderColor: colors.green,
    marginBottom: 14,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  summaryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    fontSize: 15,
    color: colors.ink,
    marginBottom: 3,
  },
  summaryTitleLight: {
    fontFamily: fonts.bodyRegular,
  },
  summarySub: {
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: colors.ink3,
  },
  summaryAmount: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.greenD,
  },

  // Filter row
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 20,
    marginBottom: 12,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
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

  // Transaction list card
  transactionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingHorizontal: 12,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  txRowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },
  txIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 3,
  },
  txTitleLight: {
    fontFamily: fonts.bodyRegular,
    color: colors.ink,
  },
  txMeta: {
    fontFamily: fonts.bodyRegular,
    fontSize: 11,
    color: colors.ink3,
  },
  txRight: {
    alignItems: 'flex-end',
  },
  txAmount: {
    fontFamily: fonts.heading,
    fontSize: 14,
    marginBottom: 4,
  },
  txDate: {
    fontFamily: fonts.bodyMedium,
    fontSize: 9,
    color: '#9ca3af',
  },
  txStatusLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: '#3aa82a',
    marginBottom: 2,
  },
  txStatusNote: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: '#9b9b9b',
  },

  // Empty state
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
  },
});