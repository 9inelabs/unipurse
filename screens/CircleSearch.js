import { useCallback, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, TextInput, ScrollView,
  ActivityIndicator, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import Reveal from '../components/Reveal';

function statusMeta(row, colors) {
  // Joinable only when forming AND has an open slot.
  const full = (row.member_count || 0) >= (row.member_limit || 0);
  if (row.is_member) return { kind: 'member', label: 'You’re in', color: colors.posText };
  if (row.status === 'forming' && !full) {
    const left = (row.member_limit || 0) - (row.member_count || 0);
    return { kind: 'joinable', label: `${left} slot${left === 1 ? '' : 's'} left`, color: colors.posText };
  }
  if (full && row.status === 'forming') return { kind: 'full', label: 'Full', color: colors.ink3 };
  return { kind: 'started', label: 'Started', color: colors.ink3 };
}

export default function CircleSearch({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef(null);

  const runSearch = useCallback(async (text) => {
    const q = text.trim();
    if (q.length < 2) {
      setResults([]); setSearched(false); setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('search_circles', { q });
      if (error) throw error;
      setResults(data || []);
    } catch (e) {
      console.error('[CircleSearch] failed:', e);
      setResults([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }, []);

  const onChange = (text) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(text), 300);
  };

  const handleOpen = (row) => {
    const meta = statusMeta(row, colors);
    if (meta.kind === 'member') {
      navigation.navigate('CircleDetail', { circleId: row.id });
    } else if (meta.kind === 'joinable') {
      navigation.navigate('CircleInvitePreview', { code: row.invite_code });
    } else {
      navigation.navigate('CircleUnavailable', {
        circleName: row.name,
        avatarUrl: row.avatar_url,
        status: row.status,
        memberCount: row.member_count,
        memberLimit: row.member_limit,
      });
    }
  };

  const mine = results.filter(r => r.is_member);
  const others = results.filter(r => !r.is_member);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.iconBtn}>
            <Feather name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Find a circle</Text>
          <View style={{ width: 36 }} />
        </View>
      </Reveal>

      <Reveal index={1}>
        <View style={styles.searchWrap}>
          <Feather name="search" size={16} color={colors.ink3} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={onChange}
            placeholder="Search circles by name"
            placeholderTextColor={colors.ink3}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => runSearch(query)}
          />
          {query.length > 0 && (
            <Pressable onPress={() => onChange('')} hitSlop={8}>
              <Feather name="x" size={16} color={colors.ink3} />
            </Pressable>
          )}
        </View>
      </Reveal>

      <ScrollView
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <View style={styles.centerPad}>
            <ActivityIndicator color={colors.green} />
          </View>
        )}

        {!loading && query.trim().length < 2 && (
          <View style={styles.hintWrap}>
            <Feather name="search" size={26} color={colors.ink3} />
            <Text style={styles.hintText}>
              Type at least 2 letters to search every circle on UniPurse.
            </Text>
          </View>
        )}

        {!loading && searched && results.length === 0 && query.trim().length >= 2 && (
          <View style={styles.hintWrap}>
            <Feather name="slash" size={26} color={colors.ink3} />
            <Text style={styles.hintText}>No circles match "{query.trim()}".</Text>
          </View>
        )}

        {!loading && mine.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>YOUR CIRCLES</Text>
            {mine.map(row => (
              <ResultRow key={row.id} row={row} onPress={() => handleOpen(row)} colors={colors} styles={styles} />
            ))}
          </>
        )}

        {!loading && others.length > 0 && (
          <>
            <Text style={[styles.sectionLabel, mine.length > 0 && { marginTop: 18 }]}>
              OTHER CIRCLES
            </Text>
            {others.map(row => (
              <ResultRow key={row.id} row={row} onPress={() => handleOpen(row)} colors={colors} styles={styles} />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ResultRow({ row, onPress, colors, styles }) {
  const meta = statusMeta(row, colors);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
    >
      {row.avatar_url ? (
        <Image source={{ uri: row.avatar_url }} style={styles.avatarImg} />
      ) : (
        <LinearGradient
          colors={['#34d3c0', '#3b82c4']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}
        >
          <Feather name="users" size={18} color="#fff" />
        </LinearGradient>
      )}

      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>{row.name}</Text>
        <Text style={styles.sub}>
          {row.member_count}/{row.member_limit} members
        </Text>
      </View>

      <View style={styles.rightCol}>
        <View style={[
          styles.statusPill,
          meta.kind === 'joinable' && styles.statusPillJoin,
          meta.kind === 'member' && styles.statusPillMember,
        ]}>
          <Text style={[styles.statusPillText, { color: meta.color }]}>{meta.label}</Text>
        </View>
        <Feather name="chevron-right" size={16} color={colors.ink3} />
      </View>
    </Pressable>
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
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },

  searchWrap: {
    marginHorizontal: 20, marginBottom: 8,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, height: 46, borderRadius: 14,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  searchInput: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, paddingVertical: 0,
  },

  listContent: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 30 },
  centerPad: { paddingTop: 40, alignItems: 'center' },
  hintWrap: { paddingTop: 60, alignItems: 'center', gap: 12, paddingHorizontal: 30 },
  hintText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2, textAlign: 'center', lineHeight: 19 },

  sectionLabel: {
    fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3,
    letterSpacing: 0.8, marginBottom: 8,
  },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 12, marginBottom: 8,
    borderRadius: 16, backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  avatar: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 44, height: 44, borderRadius: 13 },
  name: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  sub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 },

  rightCol: { alignItems: 'flex-end', gap: 6 },
  statusPill: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8,
    backgroundColor: colors.elev,
  },
  statusPillJoin: { backgroundColor: colors.greenSub },
  statusPillMember: { backgroundColor: colors.greenSub },
  statusPillText: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.3 },
});
