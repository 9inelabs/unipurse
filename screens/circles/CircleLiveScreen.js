import { useRef } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import PrimaryButton from '../../components/PrimaryButton';
import { useNewCircle } from './NewCircleContext';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/fonts';

export default function CircleLiveScreen({ navigation }) {
  const { draft, reset } = useNewCircle();

  // Snapshot the circle name on first render so it survives any context
  // reset that happens before this screen finishes its exit animation.
  // useRef avoids re-renders; the snapshot is captured once and never changes.
  const snapshotName = useRef(draft.name).current;

  const handleView = () => {
    // Navigate FIRST so the destination starts loading, THEN reset the draft.
    // Reversing this order matters: if reset() runs before navigate, the
    // screen re-renders during its exit animation and briefly shows the
    // placeholder name. Using a snapshot above also protects against this.
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('Dashboard', { screen: 'Home' });
    } else {
      navigation.popToTop();
    }
    reset();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Concentric-ring check icon */}
        <View style={styles.iconWrap}>
          <View style={[styles.ring, styles.ringOuter]} />
          <View style={[styles.ring, styles.ringMid]} />
          <View style={[styles.ring, styles.ringInner]} />
          <View style={styles.checkCircle}>
            <Feather name="check" size={56} color={colors.ink} />
          </View>
        </View>

        {/* Title + Circle name */}
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Your circle is live!</Text>
          <Text style={styles.titleAccent}>{snapshotName}</Text>
        </View>

        <Text style={styles.body}>
          Members have been notified. The first round begins as soon as everyone confirms.
        </Text>
      </View>

      <View style={styles.ctaWrap}>
        <PrimaryButton label="View My Circle" onPress={handleView} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },

  iconWrap: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderColor: colors.green,
  },
  ringOuter: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1,
    opacity: 0.2,
  },
  ringMid: {
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1,
    opacity: 0.4,
  },
  ringInner: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    opacity: 0.7,
  },
  checkCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.green,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },

  titleBlock: { marginTop: 20, alignItems: 'center' },
  title: {
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -0.84,
  },
  titleAccent: {
    marginTop: 2,
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.green,
    textAlign: 'center',
    letterSpacing: -0.84,
  },

  body: {
    marginTop: 18,
    paddingHorizontal: 24,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    textAlign: 'center',
  },

  ctaWrap: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
});