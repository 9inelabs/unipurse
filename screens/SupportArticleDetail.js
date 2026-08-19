import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import BackButton from '../components/BackButton';
import { useToast } from '../components/Toast';
import { fetchArticleById, bodyToBlocks } from '../lib/supportContent';
import Reveal from '../components/Reveal';

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function SupportArticleDetail({ navigation, route }) {
  const { articleId } = route?.params || {};
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rated, setRated] = useState(false);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    setLoading(true);
    fetchArticleById(articleId)
      .then((a) => { if (!cancelled) setArticle(a); })
      .catch(() => { if (!cancelled) setArticle(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [articleId]));

  const rate = (helpful) => {
    if (rated) return;
    setRated(true);
    showToast({ title: 'Thanks for the feedback', body: helpful ? 'Glad it helped!' : "We'll keep improving this." });
  };

  const blocks = useMemo(() => bodyToBlocks(article?.body), [article]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.headerTitle} numberOfLines={1}>Help article</Text>
          <View style={{ width: 39 }} />
        </View>
      </Reveal>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.green} /></View>
      ) : !article ? (
        <View style={styles.center}><Text style={styles.muted}>Article not found.</Text></View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Reveal index={1}>
            <Text style={styles.title}>{article.title}</Text>
            {article.created_at ? <Text style={styles.updated}>Updated {fmtDate(article.created_at)}</Text> : null}
          </Reveal>

          <Reveal index={2}>
            <View style={styles.body}>
              {blocks.map((b, i) => {
                if (b.type === 'h') return <Text key={i} style={styles.h}>{b.text}</Text>;
                if (b.type === 'li') {
                  return (
                    <View key={i} style={styles.liRow}>
                      <View style={styles.bullet} />
                      <Text style={styles.li}>{b.text}</Text>
                    </View>
                  );
                }
                return <Text key={i} style={styles.p}>{b.text}</Text>;
              })}
            </View>
          </Reveal>

          {/* Was this helpful */}
          <Reveal index={3}>
            <View style={styles.helpfulCard}>
              <Text style={styles.helpfulText}>{rated ? 'Thanks for your feedback.' : 'Was this article helpful?'}</Text>
              {!rated && (
                <View style={styles.helpfulBtns}>
                  <Pressable style={styles.helpfulBtn} onPress={() => rate(true)} hitSlop={6}>
                    <Feather name="thumbs-up" size={16} color={colors.posText} />
                  </Pressable>
                  <Pressable style={styles.helpfulBtn} onPress={() => rate(false)} hitSlop={6}>
                    <Feather name="thumbs-down" size={16} color={colors.ink3} />
                  </Pressable>
                </View>
              )}
            </View>
          </Reveal>

          {/* Still need help */}
          <Reveal index={4}>
            <Pressable style={styles.chatCta} onPress={() => navigation.navigate('SupportChat')}>
              <Feather name="message-square" size={16} color={colors.posText} />
              <Text style={styles.chatCtaText}>Still need help? Chat with us</Text>
            </Pressable>
          </Reveal>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.4 },

  scroll: { paddingHorizontal: 20, paddingBottom: 28 },
  title: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.7, lineHeight: 30 },
  updated: { marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },

  body: { marginTop: 18 },
  p: { fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink2, lineHeight: 22, marginBottom: 14 },
  h: { fontFamily: fonts.bodyBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2, marginBottom: 8, marginTop: 2 },
  liRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green, marginTop: 8 },
  li: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink2, lineHeight: 21 },

  helpfulCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, marginTop: 12, marginBottom: 14,
  },
  helpfulText: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 13.5, color: colors.ink },
  helpfulBtns: { flexDirection: 'row', gap: 10 },
  helpfulBtn: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: colors.elev,
    alignItems: 'center', justifyContent: 'center',
  },

  chatCta: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.greenSub, borderRadius: 14, paddingVertical: 16,
  },
  chatCtaText: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.posText, letterSpacing: -0.2 },
});
