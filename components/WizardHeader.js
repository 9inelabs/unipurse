import { useMemo } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import BackButton from './BackButton';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

// Top-of-screen pattern shared by every wizard form step:
//   [Back]   Title           STEP n OF total
//   [nn]  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//
// Props: { title, step, totalSteps, onBack? }
export default function WizardHeader({ title, step, totalSteps, onBack }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      {/* Top row: back, title, step counter */}
      <View style={styles.topRow}>
        <BackButton onPress={onBack} />
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <Text style={styles.stepCounter}>STEP {step} OF {totalSteps}</Text>
      </View>

      <View style={styles.spacer} />

      {/* Step bar row: step badge + 5 segments */}
      <View style={styles.barRow}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>{String(step).padStart(2, '0')}</Text>
        </View>

        <View style={styles.segmentTrack}>
          {[0, 1, 2, 3, 4].map((i) => {
            const filled = i < step;
            const isLast = i === 4;
            return (
              <View
                key={i}
                style={[
                  styles.segment,
                  filled ? styles.segmentFilled : styles.segmentEmpty,
                  isLast ? styles.segmentLast : styles.segmentNotLast,
                ]}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { width: '100%' },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flex: 1,
    marginLeft: 12,
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
  },
  stepCounter: {
    fontFamily: fonts.headingMedium,
    fontSize: 13,
    color: colors.ink3,
  },
  spacer: { height: 10 },
  barRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBadge: {
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 9,
    backgroundColor: colors.greenSub,
    borderWidth: 1,
    borderColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    color: colors.greenD,
  },
  segmentTrack: {
    flex: 1,
    marginLeft: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segment: {
    height: 3,
    borderRadius: 11,
  },
  segmentFilled: { backgroundColor: colors.green },
  segmentEmpty: { backgroundColor: colors.surface },
  segmentNotLast: { width: 55, marginRight: -2 },
  segmentLast: { flex: 1 },
});
