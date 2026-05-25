import { supabase } from '../lib/supabase';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { useProfile } from '../lib/useProfile';

function maskPhone(phone) {
  if (!phone) return '';
  const national = phone.replace(/^\+234/, '');
  if (national.length < 10) return phone;
  return `+234 ${national.slice(0, 3)} ••• ${national.slice(6)}`;
}

function getInitials(firstName, lastName) {
  const a = (firstName?.[0] || '').toUpperCase();
  const b = (lastName?.[0] || '').toUpperCase();
  return (a + b) || '?';
}

function getTrustLabel(score) {
  if (score >= 90) return 'Trusted';
  if (score >= 70) return 'Excellent';
  if (score >= 40) return 'Good';
  return 'Building';
}

function buildSections(profile) {
  const trustScore = profile.trust_score ?? 50;
  const bankCount = profile.bank_account_number ? 1 : 0;
  const verifiedBadge = profile.bvn_verified
    ? { text: 'TIER 1', tone: 'green' }
    : { text: 'PENDING', tone: 'amber' };

  return [
    {
      title: 'ACCOUNT',
      rows: [
        { icon: 'user', label: 'Edit profile' },
        { icon: 'shield', label: 'Verification status', badge: verifiedBadge },
        { icon: 'star', label: 'Trust score', value: String(trustScore) },
        { icon: 'bank-outline', iconLib: 'mci', label: 'Linked bank accounts', value: String(bankCount) },
      ],
    },
    {
      title: 'SECURITY',
      rows: [
        { icon: 'lock', label: 'Security settings' },
        { icon: 'key', label: 'Change PIN' },
        { icon: 'smile', label: 'Biometric settings', badge: { text: 'ON', tone: 'green' } },
      ],
    },
    {
      title: 'SUPPORT',
      rows: [
        { icon: 'help-circle', label: 'Help & support' },
        { icon: 'gift', label: 'Refer a friend', value: '₦500/ref' },
        { icon: 'share-2', label: 'Share the app' },
      ],
    },
    {
      title: 'LEGAL',
      rows: [
        { icon: 'file-text', label: 'Terms & conditions' },
        { icon: 'file-text', label: 'Privacy policy' },
        { icon: 'shield', label: 'Insurance policy' },
      ],
    },
  ];
}

export default function Profile() {
  const navigation = useNavigation();
  const { profile, isLoading } = useProfile();

  const handleSignOut = () => {
    Alert.alert('Sign out?', 'You will need to log in again to access your account.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await supabase.auth.signOut();
          navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
        },
      },
    ]);
  };

  if (isLoading || !profile) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  const fullName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Add your name';
  const initials = getInitials(profile.first_name, profile.last_name);
  const phoneMasked = maskPhone(profile.phone);
  const trustScore = profile.trust_score ?? 50;
  const trustLabel = getTrustLabel(trustScore);
  const tierLabel = profile.bvn_verified ? 'Tier 1 Verified' : 'Verification pending';
  const sections = buildSections(profile);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
        <Pressable style={styles.headerSettingsBtn}>
          <Feather name="settings" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.profileBlock}>
          <View style={styles.avatarWrap}>
  {profile.profile_photo_url ? (
    <Image
      source={{ uri: profile.profile_photo_url }}
      style={styles.avatar}
    />
  ) : (
    <LinearGradient
      colors={['#74ff5e', '#5fe048']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.avatar}
    >
      <Text style={styles.avatarText}>{initials}</Text>
    </LinearGradient>
  )}
  <Pressable style={styles.avatarEditBadge}>
    <Feather name="edit-2" size={11} color={colors.ink} />
  </Pressable>
</View>

          <Text style={styles.userName}>{fullName}</Text>
          <Text style={styles.userPhone}>{phoneMasked}</Text>

          <View style={styles.badgeRow}>
            <View style={styles.tierBadge}>
              <Feather name="shield" size={10} color="#3aa82a" />
              <Text style={styles.tierBadgeText}>{tierLabel}</Text>
            </View>
            <View style={styles.trustBadge}>
              <Feather name="star" size={10} color="#a06f00" />
              <Text style={styles.trustBadgeText}>{trustScore} · {trustLabel}</Text>
            </View>
          </View>
        </View>

        {/* TODO: replace with real counts when circles/contributions tables exist */}
        <View style={styles.statsRow}>
          <StatCard value="0" label="CIRCLES" />
          <StatCard value="0" label="CYCLES DONE" />
          <StatCard value="₦0" label="TOTAL SAVED" />
        </View>

        {sections.map((section) => (
          <SettingsSection key={section.title} section={section} />
        ))}

        <Pressable style={styles.signOutBtn} onPress={handleSignOut}>
          <Feather name="log-out" size={16} color={colors.red} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ value, label }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SettingsSection({ section }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{section.title}</Text>
      <View style={styles.sectionCard}>
        {section.rows.map((row, i) => (
          <SettingsRow key={i} row={row} isLast={i === section.rows.length - 1} />
        ))}
      </View>
    </View>
  );
}

function SettingsRow({ row, isLast }) {
  const IconComp = row.iconLib === 'mci' ? MaterialCommunityIcons : Feather;
  return (
    <Pressable style={[styles.row, !isLast && styles.rowBorder]}>
      <View style={styles.rowIconBox}>
        <IconComp name={row.icon} size={16} color={colors.ink} />
      </View>
      <Text style={styles.rowLabel}>{row.label}</Text>
      {row.badge && (
        <View style={[styles.rowBadge, row.badge.tone === 'green' ? styles.rowBadgeGreen : styles.rowBadgeAmber]}>
          <Text style={[styles.rowBadgeText, row.badge.tone === 'green' ? { color: '#3aa82a' } : { color: '#a06f00' }]}>
            {row.badge.text}
          </Text>
        </View>
      )}
      {row.value && <Text style={styles.rowValue}>{row.value}</Text>}
      <Feather name="chevron-right" size={16} color={colors.ink3} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  headerTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, letterSpacing: -0.5 },
  headerSettingsBtn: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: '#ededed', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 30 },
  profileBlock: { alignItems: 'center', paddingTop: 10, paddingBottom: 14 },
  avatarWrap: { width: 88, height: 88, marginBottom: 12 },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.heading, fontSize: 28, color: colors.ink },
  avatarEditBadge: { position: 'absolute', bottom: 0, right: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.green, borderWidth: 3, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  userName: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, letterSpacing: -0.4, marginBottom: 3 },
  userPhone: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, marginBottom: 9 },
  badgeRow: { flexDirection: 'row', gap: 6 },
  tierBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: '#e9fff4', borderRadius: 100, borderWidth: 1, borderColor: '#c9e8c3' },
  tierBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: 10, color: '#3aa82a' },
  trustBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: '#fff8db', borderRadius: 100, borderWidth: 1, borderColor: '#ece0c2' },
  trustBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: 10, color: '#a06f00' },
  statsRow: { flexDirection: 'row', gap: 6, marginBottom: 18 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 13, borderWidth: 1, borderColor: '#ededed', paddingVertical: 11, alignItems: 'center' },
  statValue: { fontFamily: fonts.heading, fontSize: 17, color: colors.ink, marginBottom: 3 },
  statLabel: { fontFamily: fonts.bodyMedium, fontSize: 9, color: colors.ink3, letterSpacing: 0.5 },
  section: { marginBottom: 18 },
  sectionLabel: { fontFamily: fonts.bodySemiBold, fontSize: 10, color: '#9b9b9b', letterSpacing: 1.2, marginBottom: 8 },
  sectionCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: '#ededed', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#ededed' },
  rowIconBox: { width: 32, height: 32, borderRadius: 9, backgroundColor: '#f1f1ee', alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 12, color: '#9b9b9b' },
  rowBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 },
  rowBadgeGreen: { backgroundColor: '#e9fff4' },
  rowBadgeAmber: { backgroundColor: '#fff8db' },
  rowBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: 9, letterSpacing: 0.4 },
  signOutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, marginTop: 4 },
  signOutText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.red },
});