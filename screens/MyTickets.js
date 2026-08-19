import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, SectionList, Pressable, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import BackButton from '../components/BackButton';
import { statusLabel, statusTone, categoryLabel } from '../lib/disputes';
import Reveal from '../components/Reveal';

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MyTickets({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data: ures } = await supabase.auth.getUser();
      const uid = ures?.user?.id;
      if (!uid) { setRows([]); return; }
      const { data, error } = await supabase
        .from('disputes')
        .select('id, reference, category, status, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setRows(data || []);
    } catch (e) {
      console.error('[MyTickets] load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  // Open first, then resolved — preserving the created_at desc order within each.
  const sections = useMemo(() => {
    const open = rows.filter((r) => r.status !== 'resolved');
    const resolved = rows.filter((r) => r.status === 'resolved');
    const s = [];
    if (open.length) s.push({ title: 'OPEN', data: open });
    if (resolved.length) s.push({ title: 'RESOLVED', data: resolved });
    return s;
  }, [rows]);

  const pillFor = (tone) => ({
    green: { bg: colors.greenSub, fg: colors.posText },
    amber: { bg: colors.amberSub, fg: colors.amberD },
    blue:  { bg: colors.blueSub,  fg: colors.blueD },
    red:   { bg: colors.redSub,   fg: colors.red },
  }[tone] || { bg: colors.amberSub, fg: colors.amberD });

  const renderItem = ({ item }) => {
    const pill = pillFor(statusTone(item.status));
    return (
      <Pressable
        style={styles.row}
        onPress={() => navigation.navigate('DisputeDetail', { disputeId: item.id, reference: item.reference })}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>{categoryLabel(item.category)}</Text>
          <Text style={styles.rowMeta} numberOfLines={1}>{item.reference} · {fmtDate(item.created_at)}</Text>
        </View>
        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
          <Text style={[styles.pillText, { color: pill.fg }]}>{statusLabel(item.status).toUpperCase()}</Text>
        </View>
        <Feather name="chevron-right" size={16} color={colors.ink3} />
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.headerTitle}>My tickets</Text>
          <View style={{ width: 39 }} />
        </View>
      </Reveal>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => <Text style={styles.sectionLabel}>{section.title}</Text>}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="inbox" size={28} color={colors.ink3} />
              <Text style={styles.emptyText}>No tickets yet.</Text>
              <Text style={styles.emptySub}>When you report a problem, it'll show up here.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.4 },

  listContent: { paddingHorizontal: 20, paddingBottom: 28 },
  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink3, letterSpacing: 0.6,
    marginTop: 14, marginBottom: 10,
  },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 10,
  },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  rowMeta: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.4 },

  empty: { alignItems: 'center', paddingTop: 80, gap: 8 },
  emptyText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  emptySub: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3, textAlign: 'center' },
});
