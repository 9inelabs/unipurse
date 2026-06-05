import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Skeleton from '../Skeleton';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Skeleton for the Dashboard / Home tab. Top greeting row, hero card,
 * quick actions, then a list of recent activity rows.
 */
export default function DashboardSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.body}>
        {/* Greeting row */}
        <View style={styles.greetingRow}>
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width={120} height={14} borderRadius={4} />
            <Skeleton width={180} height={22} borderRadius={4} />
          </View>
          <Skeleton width={40} height={40} borderRadius={20} />
        </View>

        {/* Hero card */}
        <Skeleton
          width="100%"
          height={170}
          borderRadius={20}
          style={{ marginTop: 16 }}
        />

        {/* Quick actions */}
        <View style={styles.quickActions}>
          <Skeleton width="48%" height={80} borderRadius={14} />
          <Skeleton width="48%" height={80} borderRadius={14} />
        </View>

        {/* Section title */}
        <Skeleton
          width={140}
          height={18}
          borderRadius={4}
          style={{ marginTop: 22 }}
        />

        {/* Activity rows */}
        <View style={styles.list}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.row, i < 3 && styles.rowBorder]}>
              <Skeleton width={36} height={36} borderRadius={10} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="65%" height={14} borderRadius={3} />
                <Skeleton width="40%" height={11} borderRadius={3} />
              </View>
              <Skeleton width={70} height={14} borderRadius={3} />
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 10 },

  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },

  quickActions: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  list: {
    marginTop: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    overflow: 'hidden',
  },
  row: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.borderS,
  },
});
