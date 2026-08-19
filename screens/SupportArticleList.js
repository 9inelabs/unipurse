import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import BackButton from '../components/BackButton';
import { fetchArticlesByTopic, excerptOf } from '../lib/supportContent';
import Reveal from '../components/Reveal';

// Shared row used by both the article list and search results.
export function ArticleRow({ article, onPress, colors, styles }) {
  const excerpt = excerptOf(article);
  return (
    <Pressable style={styles.row} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={2}>{article.title}</Text>
        {excerpt ? <Text style={styles.rowExcerpt} numberOfLines={2}>{excerpt}</Text> : null}
      </View>
      <Feather name="chevron-right" size={18} color={colors.ink3} />
    </Pressable>
  );
}

export function makeArticleListStyles(colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    errorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, textAlign: 'center' },
    header: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
    },
    headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.4 },
    listContent: { paddingHorizontal: 20, paddingBottom: 28 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
      borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 10,
    },
    rowTitle: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink, letterSpacing: -0.2 },
    rowExcerpt: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink3, lineHeight: 17 },
    empty: { alignItems: 'center', paddingTop: 80, gap: 8 },
    emptyText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
    emptySub: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3, textAlign: 'center', paddingHorizontal: 24 },
  });
}

export default function SupportArticleList({ navigation, route }) {
  // `category` is the exact DB label (e.g. "Getting started"). topicLabel is for the header.
  const { category, topicLabel } = route?.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeArticleListStyles(colors), [colors]);

  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setArticles(await fetchArticlesByTopic(category));
    } catch {
      setError('Could not load articles. Pull to refresh to try again.');
    }
  }, [category]);

  // Refetch on focus so dashboard edits appear when the user reopens this topic.
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    setLoading(true);
    load().finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [load]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.headerTitle} numberOfLines={1}>{topicLabel || 'Help articles'}</Text>
          <View style={{ width: 39 }} />
        </View>
      </Reveal>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      ) : error ? (
        <View style={styles.center}><Text style={styles.errorText}>{error}</Text></View>
      ) : (
        <FlatList
          data={articles}
          keyExtractor={(a) => String(a.id)}
          renderItem={({ item }) => (
            <ArticleRow
              article={item}
              onPress={() => navigation.navigate('SupportArticleDetail', { articleId: item.id })}
              colors={colors}
              styles={styles}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="book-open" size={28} color={colors.ink3} />
              <Text style={styles.emptyText}>No articles yet</Text>
              <Text style={styles.emptySub}>We're adding help for this topic soon.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
