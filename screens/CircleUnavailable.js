import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

export default function CircleUnavailable({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const { circleName, avatarUrl, status, memberCount, memberLimit } = route.params || {};

  const full = (memberCount || 0) >= (memberLimit || 0);
  const headline = full && status === 'forming'
    ? 'This circle is full'
    : 'This circle has already started';
  const detail = full && status === 'forming'
    ? `${circleName || 'This circle'} has reached its ${memberLimit || ''}-member limit, so new members can’t join.`
    : `${circleName || 'This circle'} is complete and has started collecting contributions. New members can only join circles that are still forming.`;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.iconBtn}>
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Circle</Text>
          <View style={{ width: 36 }} />
        </View>
      </Reveal>

      <View style={styles.body}>
        <Reveal index={1}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
          ) : (
            <LinearGradient
              colors={['#34d3c0', '#3b82c4']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.avatar}
            >
              <Feather name="users" size={30} color="#fff" />
            </LinearGradient>
          )}

          {!!circleName && <Text style={styles.circleName}>{circleName}</Text>}

          <View style={styles.lockBadge}>
            <Feather name="lock" size={12} color={colors.ink2} />
            <Text style={styles.lockText}>
              {full && status === 'forming' ? 'FULL' : 'COLLECTING'}
            </Text>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Text style={styles.headline}>{headline}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </Reveal>

        {(memberLimit ?? 0) > 0 && (
          <Reveal index={3}>
            <View style={styles.statCard}>
              <Feather name="users" size={16} color={colors.ink2} />
              <Text style={styles.statText}>
                {memberCount}/{memberLimit} members
              </Text>
            </View>
          </Reveal>
        )}
      </View>

      <View style={styles.footer}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.btnText}>Back to search</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 12,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink },

  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  avatar: { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  avatarImg: { width: 72, height: 72, borderRadius: 20, marginBottom: 14 },
  circleName: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, textAlign: 'center', marginBottom: 8 },
  lockBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS, marginBottom: 16,
  },
  lockText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.ink2, letterSpacing: 0.6 },
  headline: { fontFamily: fonts.heading, fontSize: 18, color: colors.ink, textAlign: 'center', marginBottom: 8 },
  detail: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', lineHeight: 20 },
  statCard: {
    marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  statText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink },

  footer: { paddingHorizontal: 20, paddingBottom: 8 },
  btn: {
    height: 54, borderRadius: 16, backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
});
