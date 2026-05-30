import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, Image, ScrollView, StyleSheet, Pressable, TextInput,
  ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { useProfile } from '../lib/useProfile';
import { useToast } from '../components/Toast';
import AvatarActionSheet from '../components/AvatarActionSheet';
import SelectSheet from '../components/SelectSheet';

/* ─────────────────────────── constants ─────────────────────────── */

const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];

const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue',
  'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu',
  'FCT - Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina',
  'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo',
  'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
].map((s) => ({ value: s, label: s }));

/* ─────────────────────────── helpers ─────────────────────────── */

function maskPhone(phone) {
  if (!phone) return '';
  const national = phone.replace(/^\+234/, '');
  if (national.length < 10) return phone;
  return `+234 ${national.slice(0, 3)} ••• ${national.slice(6)}`;
}

function maskMiddle(value, visibleEnd = 4) {
  if (!value) return '';
  const s = String(value);
  if (s.length <= visibleEnd) return s;
  return `${'•'.repeat(Math.max(0, s.length - visibleEnd))} ${s.slice(-visibleEnd)}`.replace(/(\S{4})/g, '$1 ').trim();
}

function getInitials(firstName, lastName) {
  const a = (firstName?.[0] || '').toUpperCase();
  const b = (lastName?.[0] || '').toUpperCase();
  return (a + b) || '?';
}

function formatDob(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function genderLabel(value) {
  const opt = GENDER_OPTIONS.find((o) => o.value === value);
  return opt?.label || '';
}

/* ─────────────────────────── screen ─────────────────────────── */

export default function EditProfile({ navigation }) {
  const { profile, isLoading, refresh } = useProfile();
  const { show: showToast } = useToast();

  // Local form state — separate from the hook so we can compare for dirty state.
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [genderSheetVisible, setGenderSheetVisible] = useState(false);
  const [stateSheetVisible, setStateSheetVisible] = useState(false);

  // Seed form state from the profile once it loads.
  useEffect(() => {
    if (profile && !form) {
      setForm({
        middle_name: profile.middle_name || '',
        gender: profile.gender || '',
        home_address: profile.home_address || '',
        state: profile.state || '',
      });
    }
  }, [profile, form]);

  // Compute dirty state — disable Save when nothing has changed.
  const isDirty = useMemo(() => {
    if (!profile || !form) return false;
    return (
      (form.middle_name || '') !== (profile.middle_name || '') ||
      (form.gender || '') !== (profile.gender || '') ||
      (form.home_address || '') !== (profile.home_address || '') ||
      (form.state || '') !== (profile.state || '')
    );
  }, [profile, form]);

  /* ── Avatar upload (shared logic with Profile.js) ───────────── */
  const uploadAvatar = useCallback(async (base64Data) => {
    setAvatarBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) throw new Error('Not signed in');

      const path = `${uid}/avatar-${Date.now()}.jpg`;
      const bytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));

      const { error: uploadErr } = await supabase
        .storage.from('profile-photos')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase
        .storage.from('profile-photos').getPublicUrl(path);

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({ profile_photo_url: urlData?.publicUrl })
        .eq('id', uid);
      if (updateErr) throw updateErr;

      await refresh();
      showToast({ title: 'Photo updated' });
    } catch (e) {
      console.error('[EditProfile] avatar upload failed:', e);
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
      allowsEditing: true, aspect: [1, 1], quality: 0.85, base64: true,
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
      allowsEditing: true, aspect: [1, 1], quality: 0.85, base64: true,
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
        .from('profiles').update({ profile_photo_url: null }).eq('id', uid);
      if (error) throw error;
      await refresh();
      showToast({ title: 'Photo removed' });
    } catch (e) {
      showToast({ title: 'Could not remove', body: e.message || 'Please try again.' });
    } finally {
      setAvatarBusy(false);
    }
  }, [refresh, showToast]);

  /* ── Save handler ───────────────────────────────────────────── */
  const handleSave = useCallback(async () => {
    if (!form || !isDirty || saving) return;

    // Validate middle name length only — first/last are locked.
    if ((form.middle_name || '').length > 50) {
      showToast({ title: 'Too long', body: 'Middle name must be 50 characters or less.' });
      return;
    }

    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) throw new Error('Not signed in');

      const { error } = await supabase
        .from('profiles')
        .update({
          middle_name: form.middle_name.trim() || null,
          gender: form.gender || null,
          home_address: form.home_address.trim() || null,
          state: form.state || null,
        })
        .eq('id', uid);
      if (error) throw error;

      await refresh();
      showToast({ title: 'Profile saved' });
      navigation.goBack();
    } catch (e) {
      console.error('[EditProfile] save failed:', e);
      showToast({ title: 'Could not save', body: e.message || 'Please try again.' });
    } finally {
      setSaving(false);
    }
  }, [form, isDirty, saving, refresh, showToast, navigation]);

  /* ── Locked field tap ───────────────────────────────────────── */
  const handleLockedTap = useCallback(() => {
    showToast({ title: 'Locked', body: 'Contact support to change.' });
  }, [showToast]);

  /* ── Loading guard ──────────────────────────────────────────── */
  if (isLoading || !profile || !form) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.green} />
        </View>
      </SafeAreaView>
    );
  }

  const initials = getInitials(profile.first_name, profile.last_name);
  const hasPhoto = !!profile.profile_photo_url;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backBtn}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Edit profile</Text>
        <Pressable
          onPress={handleSave}
          hitSlop={8}
          disabled={!isDirty || saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.green} />
          ) : (
            <Text style={[
              styles.saveLink,
              (!isDirty) && { color: colors.ink3 },
            ]}>
              Save
            </Text>
          )}
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Avatar + Change photo */}
          <View style={styles.avatarBlock}>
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
                <Feather name="edit-2" size={11} color={colors.ink} />
              </Pressable>
            </View>
            <Pressable onPress={() => setSheetVisible(true)} hitSlop={6}>
              <Text style={styles.changePhotoText}>Change photo</Text>
            </Pressable>
          </View>

          {/* Name section — locked because it's derived from the user's BVN
              at sign-up. Editing here would let users mismatch from their
              bank record, which breaks identity verification. */}
          <Text style={styles.lockedHeader}>FROM YOUR BVN — CONTACT SUPPORT TO CORRECT</Text>

          <FormField label="First name">
            <LockedField
              value={profile.first_name || '—'}
              onPress={handleLockedTap}
            />
          </FormField>

          <FormField label="Last name">
            <LockedField
              value={profile.last_name || '—'}
              onPress={handleLockedTap}
            />
          </FormField>

          {/* Middle name — editable. BVN doesn't always include it; the user
              can fill it in if they want. */}
          <FormField label="Middle name">
            <TextInput
              value={form.middle_name}
              onChangeText={(v) => setForm({ ...form, middle_name: v })}
              placeholder="Middle name (optional)"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              maxLength={50}
              autoCapitalize="words"
            />
          </FormField>

          {/* Gender — sheet picker */}
          <FormField label="Gender">
            <Pressable
              onPress={() => setGenderSheetVisible(true)}
              style={({ pressed }) => [styles.input, styles.selectInput, pressed && { opacity: 0.85 }]}
            >
              <Text style={[
                styles.selectText,
                !form.gender && { color: colors.ink3 },
              ]}>
                {genderLabel(form.gender) || 'Select gender'}
              </Text>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>
          </FormField>

          {/* Home address */}
          <FormField label="Home address">
            <TextInput
              value={form.home_address}
              onChangeText={(v) => setForm({ ...form, home_address: v })}
              placeholder="Street, area"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              maxLength={200}
              autoCapitalize="sentences"
            />
          </FormField>

          {/* State — sheet picker */}
          <FormField label="State">
            <Pressable
              onPress={() => setStateSheetVisible(true)}
              style={({ pressed }) => [styles.input, styles.selectInput, pressed && { opacity: 0.85 }]}
            >
              <Text style={[
                styles.selectText,
                !form.state && { color: colors.ink3 },
              ]}>
                {form.state || 'Select state'}
              </Text>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>
          </FormField>

          {/* Bottom locked section — government identity fields */}
          <Text style={styles.lockedHeader}>VERIFIED IDENTITY — LOCKED</Text>

          {/* Date of birth */}
          <FormField label="Date of birth">
            <LockedField
              value={formatDob(profile.date_of_birth) || '—'}
              onPress={handleLockedTap}
              hint="Cannot be changed after KYC verification."
            />
          </FormField>

          {/* Phone number */}
          <FormField label="Phone number">
            <LockedField
              value={maskPhone(profile.phone)}
              onPress={handleLockedTap}
            />
          </FormField>

          {/* BVN */}
          <FormField label="BVN">
            <LockedField
              value={maskMiddle(profile.bvn) || '—'}
              onPress={handleLockedTap}
            />
          </FormField>

          {/* NIN */}
          <FormField label="NIN">
            <LockedField
              value={maskMiddle(profile.nin) || '—'}
              onPress={handleLockedTap}
            />
          </FormField>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sheets */}
      <AvatarActionSheet
        visible={sheetVisible}
        hasPhoto={hasPhoto}
        onTakePhoto={handleTakePhoto}
        onPickFromLibrary={handlePickFromLibrary}
        onRemovePhoto={handleRemovePhoto}
        onDismiss={() => setSheetVisible(false)}
      />
      <SelectSheet
        visible={genderSheetVisible}
        title="Gender"
        options={GENDER_OPTIONS}
        selectedValue={form.gender}
        onSelect={(value) => setForm({ ...form, gender: value })}
        onDismiss={() => setGenderSheetVisible(false)}
      />
      <SelectSheet
        visible={stateSheetVisible}
        title="State"
        options={NIGERIAN_STATES}
        selectedValue={form.state}
        onSelect={(value) => setForm({ ...form, state: value })}
        onDismiss={() => setStateSheetVisible(false)}
      />
    </SafeAreaView>
  );
}

/* ─────────────────────────── sub-components ─────────────────────────── */

function FormField({ label, children, hint }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

function LockedField({ value, onPress, hint }) {
  return (
    <>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.input, styles.lockedInput,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.lockedText}>{value}</Text>
        <Feather name="lock" size={14} color={colors.ink3} />
      </Pressable>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </>
  );
}

/* ─────────────────────────── styles ─────────────────────────── */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  /* Header */
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: '#ededed',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },
  saveLink: {
    fontFamily: fonts.bodyBold, fontSize: 15,
    color: '#3aa82a', letterSpacing: -0.2,
  },

  scrollContent: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },

  /* Avatar block */
  avatarBlock: { alignItems: 'center', marginBottom: 18 },
  avatarWrap: { width: 88, height: 88, marginBottom: 8 },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.heading, fontSize: 28, color: colors.ink },
  avatarBusyOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 44, backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute', bottom: 0, right: 0,
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.green,
    borderWidth: 3, borderColor: colors.bg,
    alignItems: 'center', justifyContent: 'center',
  },
  changePhotoText: {
    fontFamily: fonts.bodyBold, fontSize: 13,
    color: '#3aa82a', letterSpacing: -0.2,
  },

  /* Field */
  field: { marginBottom: 14 },
  fieldLabel: {
    fontFamily: fonts.bodyMedium, fontSize: 12,
    color: colors.ink2, marginBottom: 6, letterSpacing: -0.1,
  },
  fieldHint: {
    marginTop: 6, fontFamily: fonts.bodyMedium, fontSize: 11,
    color: colors.ink3, letterSpacing: -0.1,
  },

  /* Input */
  input: {
    height: 50,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.ink,
    letterSpacing: -0.2,
    borderWidth: 0.5,
    borderColor: '#ededed',
  },
  selectInput: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  selectText: {
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, letterSpacing: -0.2,
  },

  /* Locked */
  lockedHeader: {
    marginTop: 8, marginBottom: 10,
    fontFamily: fonts.bodyBold, fontSize: 10.5,
    color: colors.ink3, letterSpacing: 0.8,
  },
  lockedInput: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#f1f1ee',
    borderColor: '#e2e2dc',
  },
  lockedText: {
    flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15,
    color: colors.ink3, letterSpacing: -0.2,
  },
});