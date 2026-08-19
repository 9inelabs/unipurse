import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Linking, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather, MaterialCommunityIcons, FontAwesome6 } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { useToast } from '../components/Toast';
import BackButton from '../components/BackButton';
import { fetchTopicCounts } from '../lib/supportContent';
import Reveal from '../components/Reveal';

/* ── Support contacts — central so they're easy to change ── */
// ⚠️ FILL IN before launch: the real support phone line + inbox.
const SUPPORT_PHONE = '+2347008648787';        // ⚠️ PLACEHOLDER — replace with the real support line
const SUPPORT_EMAIL = 'support@unipurse.app';  // ⚠️ PLACEHOLDER — replace with the real support inbox
// Official UniPurse WhatsApp business number.
const WHATSAPP_NUMBER = '2349024201857';
const WHATSAPP_NUMBER_DISPLAY = '+234 902 420 1857';
const WHATSAPP_PREFILL = 'Hi UniPurse Support 👋, I need help with ';
const X_URL = 'https://x.com/unipurse';
const IG_URL = 'https://instagram.com/unipurse';

// Browse-topics list. These ids/labels are the shared support categories — the
// dispute form reuses the same set, and `id` is the value stored in
// help_articles.category. Article counts come from help_articles (fetched on focus).
export const SUPPORT_TOPICS = [
  { id: 'getting-started', label: 'Getting started',          lib: 'mci', icon: 'rocket-launch-outline', tint: 'green' },
  { id: 'contributions',   label: 'Contributions & payments', icon: 'dollar-sign',  tint: 'blue' },
  { id: 'payouts',         label: 'Payouts & disbursements',  icon: 'shopping-bag', tint: 'green' },
  { id: 'insurance',       label: 'Insurance & defaults',     icon: 'shield',       tint: 'amber' },
  { id: 'account',         label: 'Account & security',       icon: 'lock',         tint: 'blue' },
  { id: 'circles',         label: 'Circles & members',        icon: 'users',        tint: 'green' },
];

export default function HelpSupport({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [openTickets, setOpenTickets] = useState(null);
  const [articleCounts, setArticleCounts] = useState({});
  const [refreshing, setRefreshing] = useState(false);

  const loadHub = useCallback(async () => {
    try {
      const { data: ures } = await supabase.auth.getUser();
      const uid = ures?.user?.id;
      if (uid) {
        const { count, error } = await supabase
          .from('disputes')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', uid)
          .neq('status', 'resolved');
        if (!error) setOpenTickets(count ?? null);
      }
    } catch { /* ignore */ }
    try {
      setArticleCounts(await fetchTopicCounts());
    } catch { /* counts just show 0 */ }
  }, []);

  // Refetch on focus so dashboard edits show on reopening the help centre.
  useFocusEffect(useCallback(() => { loadHub(); }, [loadHub]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadHub();
    setRefreshing(false);
  }, [loadHub]);

  const tintOf = (tint) => ({
    green: { bg: colors.greenSub, fg: colors.posText },
    blue:  { bg: colors.blueSub,  fg: colors.blueD },
    amber: { bg: colors.amberSub, fg: colors.amberD },
  }[tint] || { bg: colors.greenSub, fg: colors.posText });

  // Call Linking.openURL directly — never gate on canOpenURL, which returns
  // false on Android 11+ for tel:/mailto:/https without package-visibility
  // queries. Only show an error if the OS actually fails to open it.
  const openUrl = async (url) => {
    try {
      await Linking.openURL(url);
    } catch {
      showToast({ title: "Couldn't open", body: 'No app available to handle that.' });
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.headerTitle}>Help &amp; support</Text>
          <View style={{ width: 39 }} />
        </View>
      </Reveal>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />
        }
      >
        {/* Response-time card */}
        <Reveal index={1}>
          <View style={styles.respCard}>
            <View style={styles.respIcon}>
              <Feather name="clock" size={18} color={colors.onGreen} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.respTitle}>Average response: under 2 hours</Text>
              <Text style={styles.respSub}>We know your money matters. We don't keep you waiting.</Text>
            </View>
          </View>
        </Reveal>

        {/* Search */}
        <Reveal index={2}>
          <Pressable style={styles.searchBar} onPress={() => navigation.navigate('SupportSearch')}>
            <Feather name="search" size={16} color={colors.ink3} />
            <Text style={styles.searchPlaceholder}>Search for help...</Text>
          </Pressable>
        </Reveal>

        {/* Quick actions */}
        <Reveal index={3}>
          <View style={styles.quickRow}>
            <QuickCard icon="message-square" tint="green" label="Chat with us"
              onPress={() => navigation.navigate('SupportChat')} colors={colors} styles={styles} tintOf={tintOf} />
            <QuickCard icon="phone" tint="blue" label="Call support"
              onPress={() => openUrl(`tel:${SUPPORT_PHONE}`)} colors={colors} styles={styles} tintOf={tintOf} />
            <QuickCard icon="mail" tint="amber" label="Email support"
              onPress={() => openUrl(`mailto:${SUPPORT_EMAIL}`)} colors={colors} styles={styles} tintOf={tintOf} />
          </View>
        </Reveal>

        {/* WhatsApp — opens a chat with the official number, message prefilled */}
        <Reveal index={4}>
          <Pressable
            style={styles.rowCard}
            onPress={() => openUrl(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_PREFILL)}`)}
          >
            <View style={styles.waIcon}>
              <MaterialCommunityIcons name="whatsapp" size={22} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>WhatsApp</Text>
              <Text style={styles.rowSub}>Message us · {WHATSAPP_NUMBER_DISPLAY}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.ink3} />
          </Pressable>
        </Reveal>

        {/* Browse topics */}
        <Reveal index={5}>
          <Text style={styles.sectionTitle}>Browse topics</Text>
          {SUPPORT_TOPICS.map((t) => {
            const tint = tintOf(t.tint);
            // Counts are keyed by the DB category value (= the label). Send the
            // exact label to Supabase, not the slug.
            const count = articleCounts[t.label] || 0;
            return (
              <Pressable
                key={t.id}
                style={styles.rowCard}
                onPress={() => navigation.navigate('SupportArticleList', { category: t.label, topicLabel: t.label })}
              >
                <View style={[styles.rowIcon, { backgroundColor: tint.bg }]}>
                  {t.lib === 'mci'
                    ? <MaterialCommunityIcons name={t.icon} size={18} color={tint.fg} />
                    : <Feather name={t.icon} size={18} color={tint.fg} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{t.label}</Text>
                  <Text style={styles.rowSub}>{count} {count === 1 ? 'article' : 'articles'}</Text>
                </View>
                <Feather name="chevron-right" size={18} color={colors.ink3} />
              </Pressable>
            );
          })}
        </Reveal>

        {/* Follow us */}
        <Reveal index={6}>
          <Text style={styles.sectionTitle}>Follow us</Text>
          <View style={styles.quickRow}>
            <Pressable style={styles.socialCard} onPress={() => openUrl(X_URL)}>
              <View style={styles.socialIcon}>
                <FontAwesome6 name="x-twitter" size={18} color={colors.ink} />
              </View>
              <Text style={styles.socialLabel}>X (Twitter)</Text>
            </Pressable>
            <Pressable style={styles.socialCard} onPress={() => openUrl(IG_URL)}>
              <View style={styles.socialIcon}>
                <FontAwesome6 name="instagram" size={18} color={colors.ink} />
              </View>
              <Text style={styles.socialLabel}>Instagram</Text>
            </Pressable>
          </View>
        </Reveal>

        {/* Report a problem */}
        <Reveal index={7}>
          <Pressable style={styles.reportBtn} onPress={() => navigation.navigate('DisputeForm')}>
            <Feather name="flag" size={17} color={colors.ink} />
            <Text style={styles.reportText}>Report a problem or dispute</Text>
          </Pressable>
        </Reveal>

        {/* Open tickets */}
        <Reveal index={8}>
          <Pressable style={styles.ticketsLink} onPress={() => navigation.navigate('MyTickets')} hitSlop={8}>
            <Text style={styles.ticketsLinkText}>
              View my open tickets{typeof openTickets === 'number' ? ` · ${openTickets}` : ''}
            </Text>
          </Pressable>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickCard({ icon, tint, label, onPress, styles, tintOf }) {
  const t = tintOf(tint);
  return (
    <Pressable style={styles.quickCard} onPress={onPress}>
      <View style={[styles.quickIcon, { backgroundColor: t.bg }]}>
        <Feather name={icon} size={20} color={t.fg} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.4 },

  scroll: { paddingHorizontal: 20, paddingBottom: 28 },

  /* Response card */
  respCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
    borderRadius: 16, padding: 14, marginBottom: 14,
  },
  respIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center',
  },
  respTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  respSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2, lineHeight: 16 },

  /* Search */
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 14, height: 48, marginBottom: 14,
  },
  searchPlaceholder: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3 },

  /* Quick actions row */
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  quickCard: {
    flex: 1, alignItems: 'center', gap: 8,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingVertical: 16, paddingHorizontal: 8,
  },
  quickIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontFamily: fonts.bodySemiBold, fontSize: 12.5, color: colors.ink, textAlign: 'center' },

  /* Generic row card (WhatsApp, topics) */
  rowCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, marginBottom: 10,
  },
  rowIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  waIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, letterSpacing: -0.2 },
  rowSub: { marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },

  /* Section title */
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.3, marginTop: 8, marginBottom: 12 },

  /* Social cards */
  socialCard: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 16,
  },
  socialIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.elev, alignItems: 'center', justifyContent: 'center' },
  socialLabel: { fontFamily: fonts.bodySemiBold, fontSize: 13.5, color: colors.ink },

  /* Report button */
  reportBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    borderRadius: 14, paddingVertical: 16, marginTop: 6, marginBottom: 16,
  },
  reportText: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink, letterSpacing: -0.2 },

  /* Tickets link */
  ticketsLink: { alignItems: 'center', paddingVertical: 4 },
  ticketsLinkText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.posText, letterSpacing: -0.2 },
});
