import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Skeleton from '../Skeleton';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Skeleton for CircleInvitePreview. Header + tall hero card + leader info
 * row + payout breakdown rows + sticky bottom CTA placeholder.
 */
export default function CircleInvitePreviewSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Skeleton width={36} height={36} borderRadius={12} />
        <Skeleton width={140} height={20} borderRadius={4} />
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.body}>
        {/* Hero card */}
        <Skeleton width="100%" height={220} borderRadius={20} />

        {/* Leader info */}
        <View style={styles.leaderRow}>
          <Skeleton width={36} height={36} borderRadius={18} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="60%" height={14} borderRadius={3} />
            <Skeleton width="45%" height={11} borderRadius={3} />
          </View>
        </View>

        {/* Breakdown */}
        <Skeleton
          width={160}
          height={18}
          borderRadius={4}
          style={{ marginTop: 22 }}
        />

        <View style={styles.breakdown}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[styles.breakdownRow, i < 3 && styles.breakdownRowBorder]}
            >
              <Skeleton width={130} height={13} borderRadius={3} />
              <Skeleton width={80} height={13} borderRadius={3} />
            </View>
          ))}
        </View>

        {/* Safety note */}
        <Skeleton
          width="100%"
          height={48}
          borderRadius={12}
          style={{ marginTop: 14 }}
        />
      </View>

      {/* Sticky join CTA */}
      <View style={styles.ctaBar}>
        <Skeleton width="100%" height={54} borderRadius={16} />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  body: { paddingHorizontal: 20 },

  leaderRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  breakdown: {
    marginTop: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    overflow: 'hidden',
  },
  breakdownRow: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  breakdownRowBorder: {
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.borderS,
  },

  ctaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline,
    borderTopColor: colors.borderS,
  },
});
