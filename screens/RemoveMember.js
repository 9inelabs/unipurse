import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Image,
  Alert,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';

const REASONS = [
  { key: 'unavailable', label: 'No longer available' },
  { key: 'non_payment', label: 'Non-payment / default' },
  { key: 'mutual', label: 'Mutual agreement' },
  { key: 'other', label: 'Other reason' },
];

/* ───────────────────────────── helpers ───────────────────────────── */

const AVATAR_PALETTE = [
  { bg: '#74ff5e', text: '#1a7a4f' },
  { bg: '#bfe0ff', text: '#1568cc' },
  { bg: '#fbcfe8', text: '#be185d' },
  { bg: '#ddd6fe', text: '#5b21b6' },
  { bg: '#fed7aa', text: '#b45309' },
  { bg: '#a7f3d0', text: '#047857' },
];
function colorForUser(userId) {
  if (!userId) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}
function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}
function formatMonthYear(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function RemoveMember({ navigation, route }) {
  const { memberId, userId, circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [circle, setCircle] = useState(null);
  const [member, setMember] = useState(null);
  const [profile, setProfile] = useState(null);
  const [selectedReason, setSelectedReason] = useState(null);
  const [removing, setRemoving] = useState(false);

  const loadData = useCallback(async () => {
    if (!memberId) return;
    try {
      const [memberRes, circleRes] = await Promise.all([
        supabase
          .from('circle_members')
          .select('id, user_id, role, slot_number, joined_at')
          .eq('id', memberId)
          .single(),
        supabase
          .from('circles')
          .select('id, status, current_round, member_limit, name, interval_days')
          .eq('id', circleId)
          .single(),
      ]);
      if (memberRes.error) throw memberRes.error;
      if (circleRes.error) throw circleRes.error;

      setMember(memberRes.data);
      setCircle(circleRes.data);

      if (memberRes.data?.user_id) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, profile_photo_url')
          .eq('id', memberRes.data.user_id)
          .single();
        setProfile(profileData);
      }
    } catch (e) {
      console.error('[RemoveMember] load failed:', e);
      Alert.alert('Could not load member', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [memberId, circleId]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    loadData();
  }, [loadData]));

  const fullName = profile
    ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Member'
    : 'Member';
  const firstName = profile?.first_name || fullName.split(' ')[0] || 'this member';

  const circleStatus = circle?.status || 'forming';
  const removalMode =
    circleStatus === 'forming' ? 'hard'
    : circleStatus === 'completed' ? 'soft'
    : 'blocked';

  const canRemove = removalMode !== 'blocked' && selectedReason != null && !removing;

  const handleRemove = async () => {
    if (!canRemove) return;
    setRemoving(true);
    try {
      if (removalMode === 'hard') {
        // Forming stage — full delete + cascade through related tables
        const { error: payoutErr } = await supabase
          .from('payouts').delete().eq('recipient_member_id', memberId);
        if (payoutErr) throw new Error(`Couldn't clear payouts: ${payoutErr.message}`);

        const { error: contribErr } = await supabase
          .from('contributions').delete().eq('member_id', memberId);
        if (contribErr) throw new Error(`Couldn't clear contributions: ${contribErr.message}`);

        const { data: deleted, error: memberErr } = await supabase
          .from('circle_members').delete().eq('id', memberId).select();
        if (memberErr) throw memberErr;
        if (!deleted || deleted.length === 0) {
          throw new Error('Removal blocked by row-level security. Check the leaders-delete policy on circle_members.');
        }
      } else if (removalMode === 'soft') {
        // Completed — preserve history; just flip status
        const { data: updated, error: updateErr } = await supabase
          .from('circle_members')
          .update({ status: 'removed' })
          .eq('id', memberId)
          .select();
        if (updateErr) throw updateErr;
        if (!updated || updated.length === 0) {
          throw new Error('Removal blocked by row-level security. Check the leaders-update policy on circle_members.');
        }
      }

      navigation.pop(2);
    } catch (e) {
      setRemoving(false);
      const msg = e?.message || 'Please try again.';
      const details = e?.details || '';
      const hint = e?.hint || '';
      console.error('[RemoveMember] delete failed:', { message: msg, details, hint, full: e });
      Alert.alert(
        'Could not remove',
        `${msg}${details ? `\n\nDetails: ${details}` : ''}${hint ? `\n\nHint: ${hint}` : ''}`
      );
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onClose={() => navigation.goBack()} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!member || !circle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Header onClose={() => navigation.goBack()} colors={colors} styles={styles} />
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>Member not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const palette = colorForUser(member.user_id);

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Reveal index={0}>
          <Header onClose={() => navigation.goBack()} colors={colors} styles={styles} />
        </Reveal>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Reveal index={1}>
            <View style={styles.memberCard}>
              {profile?.profile_photo_url ? (
                <Image source={{ uri: profile.profile_photo_url }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
                  <Text style={[styles.avatarText, { color: palette.text }]}>
                    {getInitials(fullName)}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.memberName}>{fullName}</Text>
                <Text style={styles.memberMeta}>
                  Slot #{member.slot_number || '—'}
                  {member.joined_at ? ` · joined ${formatMonthYear(member.joined_at)}` : ''}
                </Text>
              </View>
            </View>
          </Reveal>

          {removalMode === 'blocked' && (
            <Reveal index={2}>
              <View style={styles.blockedBanner}>
                <Feather name="lock" size={16} color="#b45309" />
                <Text style={styles.blockedText}>
                  Members can't be removed during an active cycle. Wait until the cycle ends or pause the circle in settings.
                </Text>
              </View>
            </Reveal>
          )}

          {removalMode === 'soft' && (
            <Reveal index={2}>
              <View style={styles.infoBanner}>
                <Feather name="info" size={14} color={colors.blue} />
                <Text style={styles.infoBannerText}>
                  This circle is completed. {firstName} will be removed from the roster but their contribution and payout history stays intact.
                </Text>
              </View>
            </Reveal>
          )}

          {removalMode !== 'blocked' && (
            <Reveal index={3}>
              <>
                <Text style={styles.questionLabel}>
                  WHY ARE YOU REMOVING {firstName.toUpperCase()}?
                </Text>

                <View style={{ gap: 8 }}>
                  {REASONS.map((reason) => (
                    <ReasonOption
                      key={reason.key}
                      reason={reason}
                      selected={selectedReason === reason.key}
                      onPress={() => setSelectedReason(reason.key)}
                      colors={colors}
                      styles={styles}
                    />
                  ))}
                </View>

                <View style={styles.warningBanner}>
                  <Feather name="alert-triangle" size={16} color={colors.red} />
                  <Text style={styles.warningText}>
                    This action <Text style={styles.warningBold}>cannot be undone.</Text>{' '}
                    {firstName} will be notified immediately.
                  </Text>
                </View>
              </>
            </Reveal>
          )}
        </ScrollView>
      </SafeAreaView>

      <View
        style={[
          styles.ctaBar,
          { paddingBottom: Math.max(insets.bottom, 12) + 12 },
        ]}
      >
        <Pressable
          onPress={handleRemove}
          disabled={!canRemove}
          style={({ pressed }) => [
            styles.removeBtn,
            !canRemove && styles.removeBtnDisabled,
            pressed && canRemove && { opacity: 0.85 },
          ]}
        >
          <Text style={[styles.removeBtnText, !canRemove && styles.removeBtnTextDisabled]}>
            {removing
              ? 'Removing…'
              : removalMode === 'blocked'
              ? 'Removal locked'
              : `Remove ${firstName} from circle`}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={styles.cancelLink}
        >
          <Text style={styles.cancelLinkText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onClose, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onClose} hitSlop={8} style={styles.headerCloseBtn}>
        <Feather name="x" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Remove member</Text>
      <View style={{ width: 36 }} />
    </View>
  );
}

function ReasonOption({ reason, selected, onPress, colors, styles }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.reasonRow,
        selected && styles.reasonRowSelected,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
        {selected && <View style={styles.radioInner} />}
      </View>
      <Text
        style={[
          styles.reasonLabel,
          selected && styles.reasonLabelSelected,
        ]}
      >
        {reason.label}
      </Text>
    </Pressable>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 12,
  },
  headerCloseBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },

  memberCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 14 },
  memberName: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  memberMeta: {
    marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
  },

  blockedBanner: {
    marginTop: 16, padding: 12, borderRadius: 12,
    backgroundColor: 'rgba(252, 211, 77, 0.18)',
    borderWidth: colors.hairline, borderColor: 'rgba(180, 83, 9, 0.30)',
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
  },
  blockedText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink, lineHeight: 16,
  },

  infoBanner: {
    marginTop: 16, padding: 12, borderRadius: 12,
    backgroundColor: 'rgba(51, 157, 255, 0.08)',
    borderWidth: colors.hairline, borderColor: 'rgba(51, 157, 255, 0.25)',
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  infoBannerText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink, lineHeight: 16,
  },

  questionLabel: {
    marginTop: 22, marginBottom: 10,
    fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink3, letterSpacing: 0.6,
  },

  reasonRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 14, paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.borderS,
  },
  reasonRowSelected: {
    backgroundColor: colors.greenSub,
    borderColor: colors.posText,
  },
  radioOuter: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.ink3,
    alignItems: 'center', justifyContent: 'center',
  },
  radioOuterSelected: { borderColor: colors.posText },
  radioInner: {
    width: 11, height: 11, borderRadius: 5.5,
    backgroundColor: colors.posText,
  },
  reasonLabel: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink,
  },
  reasonLabelSelected: { fontFamily: fonts.bodyBold },

  warningBanner: {
    marginTop: 18, padding: 12, borderRadius: 12,
    backgroundColor: colors.redSub,
    borderWidth: colors.hairline, borderColor: colors.redB,
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
  },
  warningText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.redD, lineHeight: 16,
  },
  warningBold: { fontFamily: fonts.bodyBold },

  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  removeBtn: {
    height: 54, borderRadius: 16,
    backgroundColor: colors.red,
    alignItems: 'center', justifyContent: 'center',
  },
  removeBtnDisabled: {
    backgroundColor: colors.redSub,
  },
  removeBtnText: {
    fontFamily: fonts.bodyBold, fontSize: 16, color: '#ffffff',
  },
  removeBtnTextDisabled: { color: '#ffffff' },
  cancelLink: {
    marginTop: 12, alignItems: 'center',
  },
  cancelLinkText: {
    fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2,
  },
});
