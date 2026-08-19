import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, Image, ScrollView, StyleSheet, Pressable,
  ActivityIndicator, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useProfile } from '../lib/useProfile';
import { useToast } from '../components/Toast';
import AvatarActionSheet from '../components/AvatarActionSheet';
import PremiumConfirmModal from '../components/PremiumConfirmModal';
import { getTierInfo } from '../lib/tier';
import Reveal from '../components/Reveal';

/* ─────────────────────────── helpers ─────────────────────────── */

function maskPhone(phone) {
  if (!phone) return '';
  // Reduce to the Nigerian national number (last 10 digits) so the country code
  // is never doubled — handles values stored as +234…, 0-prefixed, or with a
  // duplicated country code (+234234…).
  const national = String(phone).replace(/\D/g, '').slice(-10);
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

function formatNairaK(amount) {
  const n = Number(amount) || 0;
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}K`;
  return `₦${n}`;
}

/* ─────────────────────────── screen ─────────────────────────── */

export default function Profile() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { profile, isLoading, refresh } = useProfile();
  const { show: showToast } = useToast();

  const [stats, setStats] = useState({ circles: 0, cyclesDone: 0, totalSaved: 0 });
  const [statsLoading, setStatsLoading] = useState(true);
  const [bankCount, setBankCount] = useState(0);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);

  /* ── Stats loading (real numbers from DB) ───────────────────── */
  const loadStats = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) return;

      // Bank count runs independent of circle membership.
      const bankCountPromise = supabase
        .from('linked_bank_accounts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid);

      // 1. Memberships → circle IDs
      const { data: memberships } = await supabase
        .from('circle_members')
        .select('id, circle_id, status')
        .eq('user_id', uid);
      const myMemberships = (memberships || []).filter(m => m.status !== 'removed');
      const memberIds = myMemberships.map(m => m.id);
      const circleIds = [...new Set(myMemberships.map(m => m.circle_id))];

      if (circleIds.length === 0) {
        const bankRes = await bankCountPromise;
        setStats({ circles: 0, cyclesDone: 0, totalSaved: 0 });
        setBankCount(bankRes.count || 0);
        return;
      }

      // 2. Circles + contributions + bank count in parallel
      const [circlesRes, contribRes, bankRes] = await Promise.all([
        supabase.from('circles')
          .select('id, status, archived_at, interval_days')
          .in('id', circleIds),
        memberIds.length > 0
          ? supabase.from('contributions')
              .select('amount, status')
              .in('member_id', memberIds)
              .eq('status', 'paid')
          : Promise.resolve({ data: [] }),
        bankCountPromise,
      ]);

      const activeCircles = (circlesRes.data || []).filter(c => !c.archived_at);
      const cyclesDone = activeCircles.filter(c => c.status === 'completed').length;
      const totalSaved = (contribRes.data || []).reduce((s, c) => s + Number(c.amount || 0), 0);

      setStats({
        circles: activeCircles.length,
        cyclesDone,
        totalSaved,
      });
      setBankCount(bankRes.count || 0);
    } catch (e) {
      console.error('[Profile] stats load failed:', e);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadStats(); }, [loadStats]));

  /* ── Avatar upload helpers ──────────────────────────────────── */
  const uploadAvatar = useCallback(async (base64Data) => {
    setAvatarBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) throw new Error('Not signed in');

      const path = `${uid}/avatar-${Date.now()}.jpg`;

      // Decode base64 to Uint8Array — required by Supabase Storage in RN.
      // (FileSystem-based reads hit EncodingType crashes; this is the clean path.)
      const bytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));

      const { error: uploadErr } = await supabase
        .storage
        .from('profile-photos')
        .upload(path, bytes, {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase
        .storage
        .from('profile-photos')
        .getPublicUrl(path);
      const publicUrl = urlData?.publicUrl;

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({ profile_photo_url: publicUrl })
        .eq('id', uid);
      if (updateErr) throw updateErr;

      await refresh();
      showToast({ title: 'Photo updated', body: 'Looking good.' });
    } catch (e) {
      console.error('[Profile] avatar upload failed:', e);
      showToast({ title: 'Upload failed', body: e.message || 'Please try again.' });
    } finally {
      setAvatarBusy(false);
    }
  }, [refresh, showToast]);

  const handleTakePhoto = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showToast({ title: 'Camera blocked', body: 'Enable camera access in Settings.' });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]?.base64) {
      uploadAvatar(result.assets[0].base64);
    }
  }, [uploadAvatar, showToast]);

  const handlePickFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast({ title: 'Library blocked', body: 'Enable photo access in Settings.' });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]?.base64) {
      uploadAvatar(result.assets[0].base64);
    }
  }, [uploadAvatar, showToast]);

  const handleRemovePhoto = useCallback(async () => {
    setAvatarBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      const { error } = await supabase
        .from('profiles')
        .update({ profile_photo_url: null })
        .eq('id', uid);
      if (error) throw error;
      await refresh();
      showToast({ title: 'Photo removed' });
    } catch (e) {
      showToast({ title: 'Could not remove', body: e.message || 'Please try again.' });
    } finally {
      setAvatarBusy(false);
    }
  }, [refresh, showToast]);

  /* ── Share the app ──────────────────────────────────────────── */
  const handleShare = useCallback(async () => {
    try {
      await Share.share({
        message:
          'Save together with UniPurse — a Nigerian thrift app that pools your savings with friends and family. Get your turn, get paid out.',
      });
    } catch (e) {
      // Share dialog cancellations throw on some platforms; ignore silently.
    }
  }, []);

  /* ── Sign out ───────────────────────────────────────────────── */
  const handleSignOutConfirm = useCallback(async () => {
    setSignOutBusy(true);
    try {
      await supabase.auth.signOut();
      setSignOutVisible(false);
      // Use parent navigator to escape the tab stack and land on Onboarding.
      navigation.getParent()?.reset({
        index: 0,
        routes: [{ name: 'Onboarding' }],
      }) || navigation.reset({
        index: 0,
        routes: [{ name: 'Onboarding' }],
      });
    } finally {
      setSignOutBusy(false);
    }
  }, [navigation]);

  /* ── Coming-soon stub ──────────────────────────────────────── */
  const comingSoon = useCallback((feature) => {
    showToast({
      title: 'Coming soon',
      body: `${feature} is on the way.`,
    });
  }, [showToast]);

  /* ── Loading guard ─────────────────────────────────────────── */
  if (isLoading || !profile) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  /* ── Derived values ────────────────────────────────────────── */
  const fullName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Add your name';
  const initials = getInitials(profile.first_name, profile.last_name);
  const phoneMasked = maskPhone(profile.phone);
  const hasPhoto = !!profile.profile_photo_url;
  const trustScore = profile.trust_score ?? 50;
  const trustLabel = getTrustLabel(trustScore);

  // Verification tier comes from the shared lib/tier helper — single source of
  // truth, so Profile and VerificationStatus can't drift apart.
  const { tier } = getTierInfo(profile);

  const tierLabel =
    tier === 2 ? 'Tier 2 · Full KYC' :
    tier === 1 ? 'Tier 1 Verified' :
    'Verification pending';
  const tierBadgeText =
    tier === 2 ? 'TIER 2' :
    tier === 1 ? 'TIER 1' :
    'PENDING';
  const tierBadgeTone = tier >= 1 ? 'green' : 'amber';

  const sections = [
    {
      title: 'ACCOUNT',
      rows: [
        { icon: 'user', label: 'Edit profile', onPress: () => navigation.navigate('EditProfile') },
        { icon: 'shield', label: 'Verification status', badge: { text: tierBadgeText, tone: tierBadgeTone }, onPress: () => navigation.navigate('VerificationStatus') },
        { icon: 'star', label: 'Trust score', value: String(trustScore), onPress: () => navigation.navigate('TrustScoreDetail') },
        { icon: 'bank-outline', iconLib: 'mci', label: 'Linked bank accounts', value: String(bankCount), onPress: () => navigation.navigate('BankAccountsList') },
        { icon: 'umbrella', label: 'Insurance Pool balance', onPress: () => navigation.navigate('InsurancePool') },
      ],
    },
    {
      title: 'SECURITY',
      rows: [
        { icon: 'lock', label: 'Security settings', onPress: () => navigation.navigate('SecuritySettings') },
        { icon: 'key', label: 'Change PIN', onPress: () => navigation.navigate('ChangePin') },
      ],
    },
    {
      title: 'SUPPORT',
      rows: [
        { icon: 'help-circle', label: 'Help & support', onPress: () => navigation.navigate('HelpSupport') },
        { icon: 'gift', label: 'Refer a friend', value: '₦500/ref', onPress: () => comingSoon('Referrals') },
        { icon: 'share-2', label: 'Share the app', onPress: handleShare },
      ],
    },
    {
      title: 'LEGAL',
      rows: [
        { icon: 'file-text', label: 'Terms & conditions', onPress: () => comingSoon('Terms & Conditions') },
        { icon: 'file-text', label: 'Privacy policy', onPress: () => comingSoon('Privacy Policy') },
        { icon: 'shield', label: 'Insurance policy', onPress: () => comingSoon('Insurance policy') },
      ],
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
        <Pressable
          style={styles.headerDeleteBtn}
          onPress={() => navigation.navigate('DeleteAccount')}
        >
          <Feather name="trash-2" size={18} color={colors.red} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Reveal index={0}>
          <View style={styles.profileBlock}>
            <View style={styles.avatarWrap}>
              {hasPhoto ? (
                <Image source={{ uri: profile.profile_photo_url }} style={styles.avatar} />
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
              {avatarBusy && (
                <View style={styles.avatarBusyOverlay}>
                  <ActivityIndicator color="#fff" />
                </View>
              )}
              <Pressable
                style={styles.avatarEditBadge}
                onPress={() => setSheetVisible(true)}
                hitSlop={8}
              >
                <Feather name="edit-2" size={11} color={colors.onGreen} />
              </Pressable>
            </View>

            <Text style={styles.userName}>{fullName}</Text>
            <Text style={styles.userPhone}>{phoneMasked}</Text>

            <View style={styles.badgeRow}>
              <View style={[
                styles.tierBadge,
                tierBadgeTone === 'amber' && styles.tierBadgeAmber,
              ]}>
                <Feather
                  name="shield"
                  size={10}
                  color={tierBadgeTone === 'green' ? colors.greenD : colors.amberD}
                />
                <Text style={[
                  styles.tierBadgeText,
                  tierBadgeTone === 'amber' && { color: colors.amberD },
                ]}>
                  {tierLabel}
                </Text>
              </View>
              <View style={styles.trustBadge}>
                <Feather name="star" size={10} color={colors.amberD} />
                <Text style={styles.trustBadgeText}>{trustScore} · {trustLabel}</Text>
              </View>
            </View>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View style={styles.statsRow}>
            <StatCard value={statsLoading ? '—' : String(stats.circles)} label="CIRCLES" />
            <StatCard value={statsLoading ? '—' : String(stats.cyclesDone)} label="CYCLES DONE" />
            <StatCard value={statsLoading ? '—' : formatNairaK(stats.totalSaved)} label="TOTAL SAVED" />
          </View>
        </Reveal>

        <Reveal index={2}>
          <ThemeModeSelector />
        </Reveal>

        {sections.map((section, i) => (
          <Reveal key={section.title} index={3 + i}>
            <SettingsSection section={section} />
          </Reveal>
        ))}

        <Reveal index={3 + sections.length}>
          <Pressable
            style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.7 }]}
            onPress={() => setSignOutVisible(true)}
          >
            <Feather name="log-out" size={16} color={colors.red} />
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </Reveal>
      </ScrollView>

      {/* Avatar action sheet */}
      <AvatarActionSheet
        visible={sheetVisible}
        hasPhoto={hasPhoto}
        onTakePhoto={handleTakePhoto}
        onPickFromLibrary={handlePickFromLibrary}
        onRemovePhoto={handleRemovePhoto}
        onDismiss={() => setSheetVisible(false)}
      />

      {/* Sign out confirm */}
      <PremiumConfirmModal
        visible={signOutVisible}
        onDismiss={() => setSignOutVisible(false)}
        iconName="log-out"
        iconBg="rgba(244,113,113,0.18)"
        iconColor={colors.red}
        title="Sign out?"
        subtitle="You'll need to log in again to access your account."
        rows={[]}
        confirmLabel="Sign out"
        confirmTone="danger"
        loading={signOutBusy}
        onConfirm={handleSignOutConfirm}
      />
    </SafeAreaView>
  );
}

/* ─────────────────────────── sub-components ─────────────────────────── */

function StatCard({ value, label }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Light / Dark / System selector — shares theme state with the Home toggle.
function ThemeModeSelector() {
  const { colors, mode, setMode } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const opts = [
    { key: 'light', label: 'Light', icon: 'sun' },
    { key: 'dark', label: 'Dark', icon: 'moon' },
    { key: 'system', label: 'System', icon: 'smartphone' },
  ];
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>APPEARANCE</Text>
      <View style={styles.segmentWrap}>
        {opts.map((o) => {
          const active = mode === o.key;
          return (
            <Pressable
              key={o.key}
              onPress={() => setMode(o.key)}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Feather name={o.icon} size={14} color={active ? colors.onGreen : colors.ink2} />
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function SettingsSection({ section }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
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
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const IconComp = row.iconLib === 'mci' ? MaterialCommunityIcons : Feather;
  return (
    <Pressable
      onPress={row.onPress}
      style={({ pressed }) => [
        styles.row,
        !isLast && styles.rowBorder,
        pressed && { backgroundColor: 'rgba(0,0,0,0.025)' },
      ]}
    >
      <View style={styles.rowIconBox}>
        <IconComp name={row.icon} size={16} color={colors.ink} />
      </View>
      <Text style={styles.rowLabel}>{row.label}</Text>
      {row.badge && (
        <View style={[
          styles.rowBadge,
          row.badge.tone === 'green' && styles.rowBadgeGreen,
          row.badge.tone === 'amber' && styles.rowBadgeAmber,
          row.badge.tone === 'gray' && styles.rowBadgeGray,
        ]}>
          <Text style={[
            styles.rowBadgeText,
            row.badge.tone === 'green' && { color: colors.greenD },
            row.badge.tone === 'amber' && { color: colors.amberD },
            row.badge.tone === 'gray' && { color: colors.ink2 },
          ]}>
            {row.badge.text}
          </Text>
        </View>
      )}
      {row.value && <Text style={styles.rowValue}>{row.value}</Text>}
      <Feather name="chevron-right" size={16} color={colors.ink3} />
    </Pressable>
  );
}

/* ─────────────────────────── styles ─────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  headerTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, letterSpacing: -0.5 },
  headerDeleteBtn: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.redB, backgroundColor: colors.redSub, alignItems: 'center', justifyContent: 'center' },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 110 },

  profileBlock: { alignItems: 'center', paddingTop: 10, paddingBottom: 14 },
  avatarWrap: { width: 88, height: 88, marginBottom: 12 },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.heading, fontSize: 28, color: colors.onGreen },
  avatarBusyOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 44, backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarEditBadge: { position: 'absolute', bottom: 0, right: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.green, borderWidth: 3, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },

  userName: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, letterSpacing: -0.4, marginBottom: 3 },
  userPhone: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, marginBottom: 9 },

  badgeRow: { flexDirection: 'row', gap: 6 },
  tierBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: colors.greenSub, borderRadius: 100, borderWidth: 1, borderColor: colors.greenB },
  tierBadgeAmber: { backgroundColor: colors.amberSub, borderColor: colors.amberB },
  tierBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: 10, color: colors.greenD },
  trustBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: colors.amberSub, borderRadius: 100, borderWidth: 1, borderColor: colors.amberB },
  trustBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: 10, color: colors.amberD },

  statsRow: { flexDirection: 'row', gap: 6, marginBottom: 18 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 13, borderWidth: 1, borderColor: colors.border, paddingVertical: 11, alignItems: 'center' },
  statValue: { fontFamily: fonts.heading, fontSize: 17, color: colors.ink, marginBottom: 3 },
  statLabel: { fontFamily: fonts.bodyMedium, fontSize: 9, color: colors.ink3, letterSpacing: 0.5 },

  section: { marginBottom: 18 },
  sectionLabel: { fontFamily: fonts.bodySemiBold, fontSize: 10, color: colors.ink3, letterSpacing: 1.2, marginBottom: 8 },
  sectionCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },

  // Appearance segmented control
  segmentWrap: { flexDirection: 'row', gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 4 },
  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10 },
  segmentActive: { backgroundColor: colors.green },
  segmentText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink2 },
  segmentTextActive: { color: colors.onGreen },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowIconBox: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.elev, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },
  rowBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 },
  rowBadgeGreen: { backgroundColor: colors.greenSub },
  rowBadgeAmber: { backgroundColor: colors.amberSub },
  rowBadgeGray: { backgroundColor: colors.elev },
  rowBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: 9, letterSpacing: 0.4 },

  signOutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, marginTop: 4 },
  signOutText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.red },
});