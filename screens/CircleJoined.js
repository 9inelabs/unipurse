import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import PrimaryButton from '../components/PrimaryButton';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

function formatNaira(n) {
  return Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });
}

export default function CircleJoined({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const {
    circleName,
    yourSlot,
    payoutAmount,
    payoutDate,
  } = route.params || {};

  // Because we got here via navigation.reset (see CircleInvitePreview),
  // the stack underneath is just [Dashboard]. Going back drops us there
  // on the Circles tab (which auto-refreshes via useFocusEffect).
  const handleView = () => {
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Celebratory icon */}
        <Reveal index={0}>
          <LinearGradient
            colors={['#74ff5e', '#1fbf75']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.iconCircle}
          >
            <Feather name="check" size={48} color="#fff" />
          </LinearGradient>
        </Reveal>

        {/* Title + subtitle */}
        <Reveal index={1}>
          <>
            <Text style={styles.title}>You're all set!</Text>
            <Text style={styles.subtitle}>
              Welcome to{' '}
              <Text style={styles.subtitleBold}>{circleName || 'your new circle'}</Text>
            </Text>
          </>
        </Reveal>

        {/* Stats card */}
        {(yourSlot != null || payoutAmount != null) && (
          <Reveal index={2}>
            <View style={styles.statsCard}>
              {yourSlot != null && (
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>YOUR SLOT</Text>
                  <Text style={styles.statValue}>#{yourSlot}</Text>
                </View>
              )}
              {payoutAmount != null && (
                <View
                  style={[
                    styles.statRow,
                    yourSlot != null && styles.statRowDivider,
                  ]}
                >
                  <Text style={styles.statLabel}>EXPECTED PAYOUT</Text>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.statValueGreen}>
                      ₦{formatNaira(payoutAmount)}
                    </Text>
                    {payoutDate ? (
                      <Text style={styles.statDate}>{payoutDate}</Text>
                    ) : null}
                  </View>
                </View>
              )}
            </View>
          </Reveal>
        )}

        {/* Reassurance line */}
        <Reveal index={3}>
          <Text style={styles.reassurance}>
            We'll remind you before each contribution is due.
          </Text>
        </Reveal>
      </View>

      {/* Button at bottom */}
      <View style={styles.bottomButtonWrap}>
        <PrimaryButton label="View Circle" onPress={handleView} />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 14,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.84,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink2,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
  },
  subtitleBold: {
    fontFamily: fonts.bodyBold,
    color: colors.ink,
  },
  statsCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statRowDivider: {
    borderTopWidth: colors.hairline,
    borderTopColor: colors.borderS,
    marginTop: 4,
    paddingTop: 12,
    alignItems: 'flex-start',
  },
  statLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10,
    color: colors.ink3,
    letterSpacing: 1,
  },
  statValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  statValueGreen: {
    fontFamily: fonts.monoBold,
    fontSize: 18,
    color: colors.posText,
  },
  statDate: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink3,
    marginTop: 2,
  },
  reassurance: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 12,
  },
  bottomButtonWrap: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
});
