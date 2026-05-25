import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Skeleton from '../Skeleton';
import { colors } from '../../theme/colors';

/**
 * Skeleton for the Circles tab. Mirrors header → summary card → filter pills →
 * three circle card placeholders. Renders inside the same SafeAreaView the real
 * screen uses so the spacing is identical.
 */
export default function CirclesSkeleton() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Skeleton width={120} height={22} borderRadius={6} />
        <View style={styles.headerActions}>
          <Skeleton width={36} height={36} borderRadius={8} />
          <Skeleton width={36} height={36} borderRadius={8} />
        </View>
      </View>

      <View style={styles.body}>
        {/* Summary card */}
        <Skeleton
          width="100%"
          height={92}
          borderRadius={16}
          style={{ marginBottom: 12 }}
        />

        {/* Filter pills */}
        <View style={styles.filterRow}>
          <Skeleton width={72} height={32} borderRadius={11} />
          <Skeleton width={92} height={32} borderRadius={11} />
          <Skeleton width={86} height={32} borderRadius={11} />
        </View>

        {/* Three circle cards */}
        {[0, 1, 2].map((i) => (
          <CircleCardSkeleton key={i} />
        ))}
      </View>
    </SafeAreaView>
  );
}

function CircleCardSkeleton() {
  return (
    <View style={styles.card}>
      {/* Top row: avatar + name + meta */}
      <View style={styles.cardTopRow}>
        <Skeleton width={45} height={45} borderRadius={12} />
        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton width="60%" height={16} borderRadius={4} />
          <Skeleton width="40%" height={11} borderRadius={4} />
        </View>
      </View>

      {/* Stats grid */}
      <View style={styles.statsBox}>
        <View style={styles.statsCol}>
          <Skeleton
            width="80%"
            height={10}
            borderRadius={3}
            style={{ marginBottom: 6 }}
          />
          <Skeleton width="60%" height={14} borderRadius={3} />
        </View>
        <View style={styles.statsCol}>
          <Skeleton
            width="70%"
            height={10}
            borderRadius={3}
            style={{ marginBottom: 6 }}
          />
          <Skeleton width="50%" height={14} borderRadius={3} />
        </View>
        <View style={styles.statsCol}>
          <Skeleton
            width="60%"
            height={10}
            borderRadius={3}
            style={{ marginBottom: 6 }}
          />
          <Skeleton width="40%" height={14} borderRadius={3} />
        </View>
      </View>

      {/* Progress label + bar */}
      <Skeleton
        width="40%"
        height={10}
        borderRadius={3}
        style={{ marginBottom: 8 }}
      />
      <Skeleton width="100%" height={6} borderRadius={32} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  headerActions: { flexDirection: 'row', gap: 12 },

  body: { paddingHorizontal: 20 },

  filterRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  statsBox: {
    backgroundColor: '#f2f2f2',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statsCol: { flex: 1 },
});