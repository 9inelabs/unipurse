import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Skeleton from '../Skeleton';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Skeleton for CircleDetail. Mirrors header → hero card → recipient card →
 * stats row → members header → members list placeholder → footnote.
 */
export default function CircleDetailSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Skeleton width={36} height={36} borderRadius={12} />
        <Skeleton
          width={180}
          height={20}
          borderRadius={4}
          style={{ flex: 1, marginLeft: 10 }}
        />
        <View style={styles.headerActions}>
          <Skeleton width={32} height={32} borderRadius={10} />
          <Skeleton width={32} height={32} borderRadius={10} />
          <Skeleton width={32} height={32} borderRadius={10} />
        </View>
      </View>

      <View style={styles.body}>
        {/* Hero card */}
        <Skeleton width="100%" height={170} borderRadius={20} />

        {/* "This round's recipient" title */}
        <Skeleton
          width={180}
          height={18}
          borderRadius={4}
          style={{ marginTop: 18 }}
        />

        {/* Recipient card */}
        <View style={styles.recipientCard}>
          <Skeleton width={40} height={40} borderRadius={20} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="70%" height={12} borderRadius={3} />
            <Skeleton width="40%" height={14} borderRadius={3} />
          </View>
          <Skeleton width={50} height={12} borderRadius={3} />
        </View>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Skeleton
              width="80%"
              height={10}
              borderRadius={3}
              style={{ marginBottom: 6 }}
            />
            <Skeleton width="60%" height={14} borderRadius={3} />
          </View>
          <View style={styles.statBox}>
            <Skeleton
              width="80%"
              height={10}
              borderRadius={3}
              style={{ marginBottom: 6 }}
            />
            <Skeleton width="70%" height={14} borderRadius={3} />
          </View>
          <View style={styles.statBox}>
            <Skeleton
              width="60%"
              height={10}
              borderRadius={3}
              style={{ marginBottom: 6 }}
            />
            <Skeleton width="40%" height={14} borderRadius={3} />
          </View>
        </View>

        {/* Members header */}
        <View style={styles.membersHeader}>
          <Skeleton width={140} height={18} borderRadius={4} />
          <Skeleton width={130} height={14} borderRadius={4} />
        </View>

        {/* Members list */}
        <View style={styles.membersList}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.memberRow, i < 3 && styles.memberRowBorder]}>
              <Skeleton width={36} height={36} borderRadius={18} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="50%" height={14} borderRadius={3} />
                <Skeleton width="30%" height={11} borderRadius={3} />
              </View>
              <Skeleton width={70} height={13} borderRadius={3} />
            </View>
          ))}
        </View>

        {/* Footnote */}
        <Skeleton
          width="100%"
          height={56}
          borderRadius={12}
          style={{ marginTop: 14 }}
        />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 4,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },

  body: { paddingHorizontal: 20, paddingTop: 4 },

  recipientCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  statsRow: { marginTop: 12, flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
  },

  membersHeader: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  membersList: {
    marginTop: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    overflow: 'hidden',
  },
  memberRow: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  memberRowBorder: {
    borderBottomWidth: colors.hairline,
    borderBottomColor: colors.borderS,
  },
});
