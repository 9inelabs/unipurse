import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Image,
  Alert,
  Share,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';

import { supabase } from '../lib/supabase';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import Reveal from '../components/Reveal';
import { useToast } from '../components/Toast';

const TABS = [
  { key: 'phone', label: 'By Phone' },
  { key: 'link', label: 'Share Link' },
  { key: 'qr', label: 'QR Code' },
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

// Normalize phone for searching: strip non-digits, drop leading 0,
// drop 234 country code. Yields the "core" digits of the number.
function normalizePhone(value) {
  if (!value) return '';
  let digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length > 1) {
    digits = digits.slice(1);
  } else if (digits.startsWith('234') && digits.length > 3) {
    digits = digits.slice(3);
  }
  return digits;
}

// Mask phone like "+234 803 ••• 4821" for displaying existing profiles
function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return phone;
  const last4 = digits.slice(-4);
  if (digits.startsWith('234') && digits.length >= 11) {
    const middle = digits.slice(3, digits.length - 4);
    return `+234 ${middle.slice(0, 3)} ••• ${last4}`;
  }
  return `+${digits.slice(0, digits.length - 7)} ••• ${last4}`;
}

// Format what the user typed into a clean international display
// (e.g. "0703322..." or "703322..." → "+234 703 322 ...")
function formatPhoneAsTyped(value) {
  if (!value) return value;
  let digits = String(value).replace(/\D/g, '');
  if (!digits) return value;

  // Coerce local Nigerian / bare 10-digit input to international
  if (digits.startsWith('0')) {
    digits = '234' + digits.slice(1);
  } else if (!digits.startsWith('234') && digits.length === 10) {
    digits = '234' + digits;
  }

  if (digits.startsWith('234')) {
    const rest = digits.slice(3);
    if (!rest) return '+234';
    if (rest.length <= 3) return `+234 ${rest}`;
    if (rest.length <= 6) return `+234 ${rest.slice(0, 3)} ${rest.slice(3)}`;
    return `+234 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6, 10)}`;
  }
  return `+${digits}`;
}

function relativeTime(iso) {
  if (!iso) return '';
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = Math.max(0, now - then);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days === 0 && hours === 0 && minutes < 60) return 'Invited just now';
  if (days === 0) return `Invited ${hours} hour${hours === 1 ? '' : 's'} ago`;
  if (days === 1) return 'Invited yesterday';
  if (days < 30) return `Invited ${days} days ago`;
  return `Invited ${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/* ───────────────────────────── screen ───────────────────────────── */

export default function AddMember({ navigation, route }) {
  const { circleId } = route.params || {};
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [activeTab, setActiveTab] = useState('phone');
  const [query, setQuery] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [existingMemberIds, setExistingMemberIds] = useState(new Set());
  const [pendingInvites, setPendingInvites] = useState([]);
  const [viewerId, setViewerId] = useState(null);
  const [inviteCode, setInviteCode] = useState(null);

  const debounceRef = useRef(null);

  const loadCircleContext = useCallback(async () => {
    if (!circleId) return;
    try {
      const { data: userData } = await supabase.auth.getUser();
      setViewerId(userData?.user?.id || null);

      const { data: members } = await supabase
        .from('circle_members')
        .select('user_id, status')
        .eq('circle_id', circleId);
      const activeMembers = (members || []).filter((m) => m.status !== 'removed');
      setExistingMemberIds(new Set(activeMembers.map((m) => m.user_id)));

      try {
        const { data: circleRow, error: circleErr } = await supabase
          .from('circles')
          .select('invite_code')
          .eq('id', circleId)
          .single();
        if (circleErr) throw circleErr;
        setInviteCode(circleRow?.invite_code || null);
      } catch (e) {
        console.error('[AddMember] invite code load failed:', e);
        setInviteCode(null);
      }

      try {
        const { data: invites, error } = await supabase
          .from('circle_invites')
          .select('*')
          .eq('circle_id', circleId)
          .eq('status', 'pending')
          .order('created_at', { ascending: false });
        if (error) throw error;

        const inviteUserIds = (invites || [])
          .filter((i) => i.invited_user_id)
          .map((i) => i.invited_user_id);
        let profilesById = new Map();
        if (inviteUserIds.length > 0) {
          const { data: profiles } = await supabase
            .from('profiles')
            .select('id, first_name, last_name, profile_photo_url')
            .in('id', inviteUserIds);
          (profiles || []).forEach((p) => profilesById.set(p.id, p));
        }
        setPendingInvites(
          (invites || []).map((i) => ({
            ...i,
            profile: profilesById.get(i.invited_user_id) || null,
          }))
        );
      } catch (e) {
        setPendingInvites([]);
      }
    } catch (e) {
      console.error('[AddMember] context load failed:', e);
    }
  }, [circleId]);

  useFocusEffect(useCallback(() => {
    loadCircleContext();
  }, [loadCircleContext]));

  const performSearch = useCallback(async (q) => {
    const normalized = normalizePhone(q);
    if (normalized.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    try {
      // Exact-match lookup via a SECURITY DEFINER RPC instead of a broad ilike
      // scan across all profiles. Returns only {id, first_name, last_name,
      // profile_photo_url} — no phone number leaves the server.
      const { data, error } = await supabase
        .rpc('find_user_by_phone', { p_phone: normalized });
      if (error) throw error;
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      setResults(rows.filter((r) => r.id !== viewerId));
    } catch (e) {
      console.error('[AddMember] search failed:', e);
      setResults([]);
    } finally {
      setSearching(false);
    }
  }, [viewerId]);

  const handleQueryChange = (text) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => performSearch(text), 300);
  };

  const handleInvite = async (profile) => {
    if (!circleId || !viewerId) return;
    try {
      const { error } = await supabase.from('circle_invites').insert({
        circle_id: circleId,
        invited_by: viewerId,
        invited_user_id: profile.id,
        // Search is now an exact phone match, so the typed (normalized) number
        // is this user's number. The RPC no longer returns phone_number.
        invited_phone: normalizePhone(query) || null,
        status: 'pending',
      });
      if (error) throw error;

      const firstName = profile.first_name || 'They';
      Alert.alert('Invitation sent', `${firstName}'ll get a notification to join.`);
      loadCircleContext();
    } catch (e) {
      const msg = e?.message || '';
      if (e?.code === '42P01' || msg.toLowerCase().includes('does not exist')) {
        Alert.alert(
          'Invites table missing',
          'The circle_invites table doesn\'t exist yet. Run the migration from the chat to enable persistent invites.'
        );
      } else {
        Alert.alert('Could not send invite', msg || 'Please try again.');
      }
    }
  };

  const handleSMSInvite = (phone) => {
    Alert.alert(
      'SMS invite',
      `An SMS would be sent to ${formatPhoneAsTyped(phone)}. SMS sending will wire up when the provider is connected.`
    );
  };

  const inviteUrl = inviteCode ? `unipurse.app/i/${inviteCode}` : null;

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try {
      await Clipboard.setStringAsync(inviteUrl);
      showToast({ title: 'Link copied', body: 'Share it with anyone you want to invite.' });
    } catch (e) {
      console.error('[AddMember] copy link failed:', e);
    }
  };

  const handleShareLink = async () => {
    if (!inviteUrl) return;
    try {
      await Share.share({ message: inviteUrl });
    } catch (e) {
      console.error('[AddMember] share link failed:', e);
    }
  };

  /* derived */
  const normalizedQuery = normalizePhone(query);
  const isCompletePhone = normalizedQuery.length >= 10;
  // The RPC only returns exact phone matches, so any result IS the exact match.
  const exactMatchExists = results.length > 0;
  const showSMSRow = isCompletePhone && !exactMatchExists && !searching;
  const showResultsSection = query.length >= 1;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Reveal index={0}>
          <Header onBack={() => navigation.goBack()} colors={colors} styles={styles} />
        </Reveal>

        <Reveal index={1}>
          <View style={styles.tabBar}>
            {TABS.map((tab) => (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tab, activeTab === tab.key && styles.tabActive]}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === tab.key && styles.tabTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Reveal>

        {activeTab === 'phone' ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Reveal index={2}>
              <View
                style={[
                  styles.searchInputWrap,
                  inputFocused && styles.searchInputWrapFocused,
                ]}
              >
                <Feather name="search" size={16} color={colors.ink3} />
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={handleQueryChange}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  placeholder="0803 or +234 803"
                  placeholderTextColor={colors.ink3}
                  keyboardType="phone-pad"
                  autoCorrect={false}
                />
                {query.length > 0 && (
                  <Pressable onPress={() => handleQueryChange('')} hitSlop={8}>
                    <Feather name="x-circle" size={16} color={colors.ink3} />
                  </Pressable>
                )}
              </View>
            </Reveal>

            {showResultsSection && (
              <Reveal index={3}>
                <>
                  <Text style={styles.sectionLabel}>RESULTS</Text>
                  {searching && results.length === 0 ? (
                    <View style={styles.helperRow}>
                      <Text style={styles.helperText}>Searching…</Text>
                    </View>
                  ) : results.length === 0 && !showSMSRow ? (
                    <View style={styles.helperRow}>
                      <Text style={styles.helperText}>
                        {normalizedQuery.length < 3
                          ? 'Type at least 3 digits to search'
                          : 'No matching members yet'}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {results.map((profile) => {
                        const status = existingMemberIds.has(profile.id)
                          ? 'member'
                          : pendingInvites.some(
                              (i) => i.invited_user_id === profile.id
                            )
                          ? 'pending'
                          : 'eligible';
                        return (
                          <ResultRow
                            key={profile.id}
                            profile={profile}
                            status={status}
                            onInvite={() => handleInvite(profile)}
                            colors={colors}
                            styles={styles}
                          />
                        );
                      })}
                      {showSMSRow && (
                        <SMSInviteRow
                          phone={formatPhoneAsTyped(query)}
                          onInvite={() => handleSMSInvite(query)}
                          colors={colors}
                          styles={styles}
                        />
                      )}
                    </View>
                  )}
                </>
              </Reveal>
            )}

            {pendingInvites.length > 0 && (
              <Reveal index={4}>
                <>
                  <View style={[styles.pendingHeaderRow, { marginTop: 22 }]}>
                    <Text style={styles.pendingTitle}>Pending invites</Text>
                    <Text style={styles.pendingCount}>{pendingInvites.length}</Text>
                  </View>
                  <View style={{ gap: 8 }}>
                    {pendingInvites.map((invite) => (
                      <PendingInviteRow key={invite.id} invite={invite} colors={colors} styles={styles} />
                    ))}
                  </View>
                </>
              </Reveal>
            )}
          </ScrollView>
        ) : (
          <Reveal index={2} style={{ flex: 1 }}>
            {activeTab === 'link' ? (
              <View style={styles.comingSoonWrap}>
                {inviteUrl ? (
                  <>
                    <View style={styles.comingSoonIcon}>
                      <Feather name="share-2" size={30} color={colors.posText} />
                    </View>
                    <Text style={styles.comingSoonTitle}>Share invite link</Text>
                    <Text style={styles.comingSoonBody}>
                      Anyone with this link can tap and join this circle.
                    </Text>
                    <View style={styles.inviteLinkBox}>
                      <Text style={styles.inviteLinkText} numberOfLines={1}>
                        {inviteUrl}
                      </Text>
                    </View>
                    <LinkActionRow onCopy={handleCopyLink} onShare={handleShareLink} colors={colors} styles={styles} />
                  </>
                ) : (
                  <Text style={styles.comingSoonBody}>Preparing your invite link…</Text>
                )}
              </View>
            ) : (
              <View style={styles.comingSoonWrap}>
                {inviteUrl ? (
                  <>
                    <View style={styles.qrWrap}>
                      {/* Always black-on-white regardless of app theme — inverted
                          (light-on-dark) QR codes aren't reliably readable by every
                          scanner app, and this is scanned by OTHER people's phones. */}
                      <QRCode value={inviteUrl} size={200} backgroundColor="#ffffff" color="#000000" />
                    </View>
                    <Text style={styles.qrUrlText} numberOfLines={1}>{inviteUrl}</Text>
                    <LinkActionRow onCopy={handleCopyLink} onShare={handleShareLink} colors={colors} styles={styles} />
                  </>
                ) : (
                  <Text style={styles.comingSoonBody}>Preparing your invite link…</Text>
                )}
              </View>
            )}
          </Reveal>
        )}
      </SafeAreaView>

      <View
        style={[
          styles.ctaBar,
          { paddingBottom: Math.max(insets.bottom, 12) + 12 },
        ]}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.ctaButton,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ctaButtonText}>Done</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ───────────────────────────── sub-components ───────────────────────────── */

function Header({ onBack, colors, styles }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBackBtn}>
        <Feather name="chevron-left" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.headerTitle}>Add member</Text>
      <View style={{ width: 36 }} />
    </View>
  );
}

function ResultRow({ profile, status, onInvite, colors, styles }) {
  const fullName =
    `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Member';
  const palette = colorForUser(profile.id);

  return (
    <View style={styles.resultCard}>
      {profile.profile_photo_url ? (
        <Image source={{ uri: profile.profile_photo_url }} style={styles.avatarImg} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: palette.bg }]}>
          <Text style={[styles.avatarText, { color: palette.text }]}>
            {getInitials(fullName)}
          </Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.resultName} numberOfLines={1}>{fullName}</Text>
        <Text style={styles.resultMeta} numberOfLines={1}>
          on UniPurse
        </Text>
      </View>
      {status === 'eligible' && (
        <Pressable
          onPress={onInvite}
          style={({ pressed }) => [
            styles.inviteBtn,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.inviteBtnText}>Invite</Text>
        </Pressable>
      )}
      {status === 'member' && (
        <View style={styles.statusPillAdded}>
          <Text style={styles.statusPillAddedText}>Added</Text>
        </View>
      )}
      {status === 'pending' && (
        <View style={styles.statusPillPending}>
          <Text style={styles.statusPillPendingText}>Invited</Text>
        </View>
      )}
    </View>
  );
}

function SMSInviteRow({ phone, onInvite, colors, styles }) {
  return (
    <View style={styles.resultCard}>
      <View style={[styles.avatar, { backgroundColor: colors.elev }]}>
        <Text style={[styles.avatarText, { color: colors.ink3 }]}>?</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.resultName} numberOfLines={1}>{phone}</Text>
        <Text style={styles.resultMeta}>Not on UniPurse yet</Text>
      </View>
      <Pressable
        onPress={onInvite}
        style={({ pressed }) => [
          styles.smsBtn,
          pressed && { opacity: 0.7 },
        ]}
      >
        <Text style={styles.smsBtnText}>SMS invite</Text>
      </Pressable>
    </View>
  );
}

function PendingInviteRow({ invite, colors, styles }) {
  const profile = invite.profile;
  const fullName = profile
    ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Member'
    : invite.invited_phone || 'Pending';
  const palette = colorForUser(invite.invited_user_id || invite.invited_phone || invite.id);

  return (
    <View style={styles.resultCard}>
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
        <Text style={styles.resultName} numberOfLines={1}>{fullName}</Text>
        <Text style={styles.resultMeta} numberOfLines={1}>
          {relativeTime(invite.created_at)}
        </Text>
      </View>
      <View style={styles.awaitingPill}>
        <Text style={styles.awaitingPillText}>AWAITING</Text>
      </View>
    </View>
  );
}

function LinkActionRow({ onCopy, onShare, colors, styles }) {
  return (
    <View style={styles.linkActionRow}>
      <Pressable
        onPress={onCopy}
        style={({ pressed }) => [styles.linkActionBtn, pressed && { opacity: 0.85 }]}
      >
        <Feather name="copy" size={14} color={colors.ink} />
        <Text style={styles.linkActionBtnText}>Copy link</Text>
      </Pressable>
      <Pressable
        onPress={onShare}
        style={({ pressed }) => [styles.linkActionBtnPrimary, pressed && { opacity: 0.85 }]}
      >
        <Feather name="share-2" size={14} color={colors.onGreen} />
        <Text style={styles.linkActionBtnPrimaryText}>Share</Text>
      </Pressable>
    </View>
  );
}

/* ───────────────────────────── styles ───────────────────────────── */

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safeArea: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 12,
  },
  headerBackBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink },

  tabBar: {
    marginHorizontal: 20, marginBottom: 14,
    flexDirection: 'row',
    backgroundColor: colors.elev,
    borderRadius: 12, padding: 4, gap: 4,
  },
  tab: {
    flex: 1, paddingVertical: 9,
    alignItems: 'center', justifyContent: 'center',
    borderRadius: 9,
  },
  tabActive: { backgroundColor: colors.surface },
  tabText: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2,
  },
  tabTextActive: { fontFamily: fonts.bodyBold, color: colors.ink },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 110 },

  searchInputWrap: {
    height: 50, paddingHorizontal: 14, gap: 10,
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.borderS,
  },
  searchInputWrapFocused: {
    borderColor: '#1fbf75',
    borderWidth: 1.5,
  },
  searchInput: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink,
    paddingVertical: 0,
  },

  sectionLabel: {
    marginTop: 20, marginBottom: 10,
    fontFamily: fonts.bodyBold, fontSize: 11,
    color: colors.ink3, letterSpacing: 0.6,
  },

  helperRow: {
    paddingVertical: 14, paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS, borderStyle: 'dashed',
    alignItems: 'center',
  },
  helperText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },

  resultCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  avatar: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  resultName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  resultMeta: {
    marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11.5, color: colors.ink2,
  },

  inviteBtn: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 10, backgroundColor: colors.green,
  },
  inviteBtnText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.onGreen },

  smsBtn: {
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  smsBtnText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink },

  statusPillAdded: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
    backgroundColor: colors.elev,
  },
  statusPillAddedText: {
    fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink3,
  },
  statusPillPending: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
    backgroundColor: colors.amberSub,
  },
  statusPillPendingText: {
    fontFamily: fonts.bodyBold, fontSize: 11, color: colors.amberD,
  },

  pendingHeaderRow: {
    flexDirection: 'row', alignItems: 'baseline',
    justifyContent: 'space-between', marginBottom: 10,
  },
  pendingTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  pendingCount: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.posText },

  awaitingPill: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
    backgroundColor: colors.amberSub,
  },
  awaitingPillText: {
    fontFamily: fonts.bodyBold, fontSize: 10, color: colors.amberD, letterSpacing: 0.5,
  },

  comingSoonWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32,
  },
  comingSoonIcon: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
  },
  comingSoonTitle: {
    fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink,
    marginBottom: 8, textAlign: 'center',
  },
  comingSoonBody: {
    fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2,
    textAlign: 'center', lineHeight: 18,
  },

  inviteLinkBox: {
    width: '100%', marginTop: 4, marginBottom: 20,
    paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  inviteLinkText: {
    fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, textAlign: 'center',
  },

  qrWrap: {
    padding: 16, borderRadius: 16, marginBottom: 14,
    // Fixed white card (not theme-driven) so it reads as one clean surface
    // around the always-white QR code, in both light and dark mode.
    backgroundColor: '#ffffff',
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  qrUrlText: {
    marginBottom: 20, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2,
    textAlign: 'center',
  },

  linkActionRow: {
    flexDirection: 'row', gap: 10,
  },
  linkActionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
  },
  linkActionBtnText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  linkActionBtnPrimary: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 12, backgroundColor: colors.green,
  },
  linkActionBtnPrimaryText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.onGreen },

  ctaBar: {
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: colors.hairline, borderTopColor: colors.borderS,
  },
  ctaButton: {
    height: 54, borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaButtonText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
});
