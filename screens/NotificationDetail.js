import { useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

/* Full datetime, e.g. "3 June 2026 · 14:08" */
function formatStamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${date} · ${time}`;
}

export default function NotificationDetail({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const n = route.params?.notification || {};

  // Defensive read-mark: the list already marks read before navigating here,
  // but ensure read_at is set if this screen is reached another way.
  useEffect(() => {
    if (n.id && !n.read_at) {
      supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', n.id)
        .then(({ error }) => {
          if (error) console.error('[NotificationDetail] mark read failed:', error);
        });
    }
  }, [n.id, n.read_at]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.iconBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Announcement</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Reveal index={0}>
          {/* Official brand mark */}
          <View style={styles.logoTile}>
            <Image
              source={require('../assets/logo.png')}
              style={styles.logoMark}
              resizeMode="contain"
            />
          </View>

          {/* Official badge */}
          <View style={styles.badge}>
            <Feather name="check-circle" size={12} color={colors.greenD} />
            <Text style={styles.badgeText}>Official · UniPurse</Text>
          </View>

          {!!n.title && <Text style={styles.title}>{n.title}</Text>}

          {!!n.created_at && <Text style={styles.stamp}>{formatStamp(n.created_at)}</Text>}

          <View style={styles.divider} />

          {!!n.body && <Text style={styles.body}>{n.body}</Text>}
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: 12,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },

  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, alignItems: 'center' },

  logoTile: {
    width: 72, height: 72, borderRadius: 20,
    backgroundColor: colors.greenSub, borderWidth: colors.hairline, borderColor: colors.greenB,
    alignItems: 'center', justifyContent: 'center',
  },
  logoMark: { width: 48, height: 48 },

  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    marginTop: 16, paddingHorizontal: 10, height: 26, borderRadius: 13,
    backgroundColor: colors.greenSub, borderWidth: colors.hairline, borderColor: colors.greenB,
  },
  badgeText: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: colors.greenD },

  title: {
    fontFamily: fonts.heading, fontSize: 22, color: colors.ink,
    textAlign: 'center', marginTop: 16, lineHeight: 30,
  },
  stamp: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, marginTop: 8 },

  divider: {
    alignSelf: 'stretch', height: 0.5, backgroundColor: colors.border,
    marginTop: 20, marginBottom: 20,
  },

  body: {
    alignSelf: 'stretch', fontFamily: fonts.bodyRegular, fontSize: 15,
    color: colors.ink, lineHeight: 24,
  },
});
