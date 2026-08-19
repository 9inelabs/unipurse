import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import BackButton from '../components/BackButton';
import { fetchPublishedArticles, filterArticles } from '../lib/supportContent';
import { ArticleRow, makeArticleListStyles } from './SupportArticleList';
import Reveal from '../components/Reveal';

export default function SupportSearch({ navigation, route }) {
  const { colors } = useTheme();
  const listStyles = useMemo(() => makeArticleListStyles(colors), [colors]);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const inputRef = useRef(null);

  const [query, setQuery] = useState(route?.params?.query || '');
  const [allArticles, setAllArticles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, []);

  // Pull the published set on focus (so dashboard edits appear), then filter locally.
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublishedArticles()
      .then((d) => { if (!cancelled) setAllArticles(d); })
      .catch(() => { if (!cancelled) setAllArticles([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []));

  const results = useMemo(() => filterArticles(allArticles, query), [allArticles, query]);
  const trimmed = query.trim();

  return (
    <SafeAreaView style={listStyles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <View style={styles.searchBar}>
            <Feather name="search" size={16} color={colors.ink3} />
            <TextInput
              ref={inputRef}
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search for help..."
              placeholderTextColor={colors.ink3}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Feather name="x" size={16} color={colors.ink3} />
              </Pressable>
            )}
          </View>
        </View>
      </Reveal>

      {loading ? (
        <View style={listStyles.center}><ActivityIndicator color={colors.green} /></View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(a) => String(a.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <ArticleRow
              article={item}
              onPress={() => navigation.navigate('SupportArticleDetail', { articleId: item.id })}
              colors={colors}
              styles={listStyles}
            />
          )}
          contentContainerStyle={listStyles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={listStyles.empty}>
              <Feather name={trimmed ? 'search' : 'help-circle'} size={28} color={colors.ink3} />
              <Text style={listStyles.emptyText}>{trimmed ? 'No results' : 'Search the help centre'}</Text>
              <Text style={listStyles.emptySub}>
                {trimmed ? `Nothing matched "${trimmed}". Try different words or browse topics.` : 'Type a question or keyword to find articles.'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  searchBar: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 12, paddingHorizontal: 12, height: 44,
  },
  searchInput: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
});
