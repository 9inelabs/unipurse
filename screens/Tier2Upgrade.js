import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Image, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';

import { supabase } from '../lib/supabase';
import { useProfile } from '../lib/useProfile';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import Reveal from '../components/Reveal';

const STEP = { NIN: 'NIN', ADDRESS: 'ADDRESS', SELFIE: 'SELFIE', REVIEW: 'REVIEW' };
const isPresent = (v) => !!(v && String(v).trim().length > 0);

function friendlyError(e) {
  const msg = (e?.message || '').toString();
  if (msg.includes('ALREADY_PENDING')) return 'Your verification is already under review.';
  if (msg.includes('ALREADY_TIER2')) return "You're already Tier 2 verified.";
  if (msg.includes('MISSING_NIN')) return 'Please enter your NIN.';
  if (msg.includes('MISSING_DOCUMENTS')) return 'Please add both your address proof and selfie.';
  if (msg.includes('NOT_AUTHENTICATED')) return 'Your session expired. Please sign in again.';
  return msg || 'Could not submit. Please try again.';
}

export default function Tier2Upgrade({ navigation }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const { profile } = useProfile();

  const ninOnFile = isPresent(profile?.nin);

  // Ordered steps — NIN collection is skipped when it's already on file.
  const steps = useMemo(() => {
    const s = [];
    if (!ninOnFile) s.push(STEP.NIN);
    s.push(STEP.ADDRESS, STEP.SELFIE, STEP.REVIEW);
    return s;
  }, [ninOnFile]);

  const [stepIdx, setStepIdx] = useState(0);
  const [nin, setNin] = useState('');
  const [addressUri, setAddressUri] = useState(null);
  const [selfieUri, setSelfieUri] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  const step = steps[stepIdx];

  /* ── pickers (reuse expo-image-picker, same as profile photo) ── */
  const pickAddress = async (fromCamera) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert(fromCamera ? 'Camera access needed' : 'Photo access needed',
        'Please allow access in your phone settings to add your document.');
      return;
    }
    const opts = { mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 };
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (!result.canceled) { setAddressUri(result.assets[0].uri); setError(null); }
  };

  const captureSelfie = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Camera access needed', 'Please allow camera access to take your selfie.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      cameraType: ImagePicker.CameraType.front,
      allowsEditing: true, aspect: [1, 1], quality: 0.7,
    });
    if (!result.canceled) { setSelfieUri(result.assets[0].uri); setError(null); }
  };

  /* ── upload one file to the PRIVATE kyc-documents bucket; return the PATH ── */
  const uploadToKyc = async (uid, uri, prefix) => {
    // Read the picked file FROM DISK as base64. We never hand a blob or a
    // file:// URI to .upload() — that's the Expo+Supabase bug that writes 0 bytes.
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (!base64) throw new Error('Selected file is empty — please pick the image again.');

    // Decode base64 → ArrayBuffer (the real bytes Supabase Storage accepts).
    const bytes = decode(base64);
    if (!bytes || bytes.byteLength === 0) {
      throw new Error('Could not read the image data — please try again.');
    }

    // Stable path per user → a resubmit OVERWRITES instead of orphaning files.
    // MUST start with `${uid}/` — the bucket policy rejects anything else.
    const path = `${uid}/${prefix}.jpg`;

    const { error: upErr } = await supabase.storage
      .from('kyc-documents')
      .upload(path, bytes, {
        contentType: 'image/jpeg', // explicit — avoids application/octet-stream
        upsert: true,              // overwrite on resubmit
      });
    if (upErr) throw upErr;

    return path; // store the object KEY (private bucket) — never a public URL
  };

  /* ── submit ── */
  const handleSubmit = async () => {
    if (submitting) return;
    if (!ninOnFile && nin.length !== 11) { setError('Please enter your 11-digit NIN.'); return; }
    if (!addressUri || !selfieUri) { setError('Please add both your address proof and selfie.'); return; }

    setSubmitting(true); setError(null);
    try {
      const { data: ures } = await supabase.auth.getUser();
      const uid = ures?.user?.id;
      if (!uid) throw new Error('NOT_AUTHENTICATED');

      const addrPath = await uploadToKyc(uid, addressUri, 'address-proof');
      const selfiePath = await uploadToKyc(uid, selfieUri, 'selfie');

      // NIN: null when already on file, the entered value when newly collected.
      const { error: rpcErr } = await supabase.rpc('submit_tier2_kyc', {
        p_address_proof_url: addrPath,
        p_selfie_url: selfiePath,
        p_nin: ninOnFile ? null : nin.trim(),
      });
      if (rpcErr) throw rpcErr;

      setDone(true); // staff approval grants Tier 2 — we only move to "submitted"
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    setError(null);
    if (step === STEP.NIN && nin.length !== 11) { setError('Enter your 11-digit NIN.'); return; }
    if (step === STEP.ADDRESS && !addressUri) { setError('Add your address proof to continue.'); return; }
    if (step === STEP.SELFIE && !selfieUri) { setError('Capture a selfie to continue.'); return; }
    if (step === STEP.REVIEW) { handleSubmit(); return; }
    setStepIdx((i) => Math.min(i + 1, steps.length - 1));
  };

  const handleBack = () => {
    setError(null);
    if (stepIdx === 0) { navigation.goBack(); return; }
    setStepIdx((i) => i - 1);
  };

  /* ── success state ── */
  if (done) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.successWrap}>
          <View style={styles.successIcon}>
            <Feather name="clock" size={34} color={colors.onGreen} />
          </View>
          <Text style={styles.successTitle}>Submitted for review</Text>
          <Text style={styles.successSub}>
            We’ll review your details within 30 minutes. You’ll get a notification once
            your Tier 2 upgrade is approved.
          </Text>
          <PrimaryButton label="Done" onPress={() => navigation.goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  const ctaLabel =
    submitting ? 'Submitting…' : step === STEP.REVIEW ? 'Submit for review' : 'Continue';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={handleBack} hitSlop={8} style={styles.backBtn} disabled={submitting}>
          <Feather name="chevron-left" size={20} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Upgrade to Tier 2</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* progress dots */}
      <View style={styles.dotsRow}>
        {steps.map((s, i) => (
          <View key={s} style={[styles.dot, i <= stepIdx && styles.dotActive]} />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* benefit banner */}
        <Reveal index={0}>
          <View style={styles.benefitCard}>
            <Feather name="zap" size={14} color={colors.posText} />
            <Text style={styles.benefitText}>
              Tier 2 lifts the ₦100,000/month cap — contribute and receive payouts with no
              monthly limit.
            </Text>
          </View>
        </Reveal>

        {step === STEP.NIN && (
          <Reveal index={1}>
            <Text style={styles.stepTitle}>Enter your NIN</Text>
            <Text style={styles.stepSub}>Your 11-digit National Identification Number.</Text>
            <TextInput
              value={nin}
              onChangeText={(t) => { setNin(t.replace(/[^0-9]/g, '').slice(0, 11)); if (error) setError(null); }}
              keyboardType="number-pad"
              maxLength={11}
              placeholder="000 000 000 00"
              placeholderTextColor={colors.ink3}
              style={styles.ninInput}
            />
            <Text style={styles.counter}>{nin.length}/11</Text>
          </Reveal>
        )}

        {step === STEP.ADDRESS && (
          <Reveal index={1}>
            <Text style={styles.stepTitle}>Address proof</Text>
            <Text style={styles.stepSub}>
              A utility bill or bank statement showing your address. A clear photo is fine.
            </Text>
            {addressUri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: addressUri }} style={styles.previewDoc} resizeMode="cover" />
                <Pressable onPress={() => setAddressUri(null)} style={styles.previewClear}>
                  <Feather name="x" size={14} color={colors.ink} />
                </Pressable>
              </View>
            ) : null}
            <Pressable style={styles.optionCard} onPress={() => pickAddress(true)}>
              <View style={styles.optionIcon}><Feather name="camera" size={20} color={colors.ink} /></View>
              <Text style={styles.optionText}>Take a photo</Text>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>
            <Pressable style={[styles.optionCard, { marginTop: 10 }]} onPress={() => pickAddress(false)}>
              <View style={styles.optionIcon}><Feather name="image" size={20} color={colors.ink} /></View>
              <Text style={styles.optionText}>Choose from gallery</Text>
              <Feather name="chevron-right" size={18} color={colors.ink3} />
            </Pressable>
          </Reveal>
        )}

        {step === STEP.SELFIE && (
          <Reveal index={1}>
            <Text style={styles.stepTitle}>Take a selfie</Text>
            <Text style={styles.stepSub}>
              Look straight at the front camera in good lighting. This confirms it’s really you.
            </Text>
            {selfieUri ? (
              <View style={styles.selfieWrap}>
                <Image source={{ uri: selfieUri }} style={styles.selfieImg} />
                <Pressable onPress={() => setSelfieUri(null)} style={styles.previewClear}>
                  <Feather name="x" size={14} color={colors.ink} />
                </Pressable>
              </View>
            ) : (
              <Pressable style={styles.optionCard} onPress={captureSelfie}>
                <View style={styles.optionIcon}><Feather name="user" size={20} color={colors.ink} /></View>
                <Text style={styles.optionText}>Open front camera</Text>
                <Feather name="chevron-right" size={18} color={colors.ink3} />
              </Pressable>
            )}
            {selfieUri ? (
              <Pressable onPress={captureSelfie} style={styles.retakeRow}>
                <Feather name="refresh-cw" size={13} color={colors.posText} />
                <Text style={styles.retakeText}>Retake</Text>
              </Pressable>
            ) : null}
          </Reveal>
        )}

        {step === STEP.REVIEW && (
          <Reveal index={1}>
            <Text style={styles.stepTitle}>Review &amp; submit</Text>
            <Text style={styles.stepSub}>Check everything looks right before sending for review.</Text>
            <ReviewRow label="NIN" value={ninOnFile ? 'On file' : `••• ••• ${nin.slice(-2)}`} colors={colors} styles={styles} done />
            <ReviewRow label="Address proof" value={addressUri ? 'Added' : 'Missing'} colors={colors} styles={styles} done={!!addressUri} />
            <ReviewRow label="Selfie" value={selfieUri ? 'Added' : 'Missing'} colors={colors} styles={styles} done={!!selfieUri} />
          </Reveal>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label={ctaLabel}
          onPress={handleNext}
          disabled={
            submitting ||
            (step === STEP.NIN && nin.length !== 11) ||
            (step === STEP.ADDRESS && !addressUri) ||
            (step === STEP.SELFIE && !selfieUri)
          }
        />
      </View>
    </SafeAreaView>
  );
}

function ReviewRow({ label, value, done, colors, styles }) {
  return (
    <View style={styles.reviewRow}>
      <View style={[styles.checkDot, done && styles.checkDotDone]}>
        {done && <Feather name="check" size={10} color="#fff" />}
      </View>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors, isDark) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },

  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingBottom: 18 },
  dot: { width: 24, height: 4, borderRadius: 2, backgroundColor: colors.border },
  dotActive: { backgroundColor: colors.green },

  scroll: { paddingHorizontal: 20, paddingBottom: 24 },

  benefitCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.greenSub, borderRadius: 12, padding: 12, marginBottom: 20,
  },
  benefitText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2, lineHeight: 17 },

  stepTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, letterSpacing: -0.6, marginBottom: 6 },
  stepSub: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink3, lineHeight: 19, marginBottom: 20 },

  ninInput: {
    height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface, paddingHorizontal: 16,
    fontFamily: fonts.monoMedium, fontSize: 20, color: colors.ink, letterSpacing: 2,
  },
  counter: { marginTop: 8, alignSelf: 'flex-end', fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },

  optionCard: {
    backgroundColor: colors.surface, borderRadius: 14, borderWidth: colors.hairline, borderColor: colors.border,
    padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  optionIcon: { width: 42, height: 42, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },

  previewWrap: { marginBottom: 14, borderRadius: 14, overflow: 'hidden', position: 'relative' },
  previewDoc: { width: '100%', height: 180, borderRadius: 14, backgroundColor: colors.surface },
  selfieWrap: { alignSelf: 'center', marginBottom: 14, position: 'relative' },
  selfieImg: { width: 160, height: 160, borderRadius: 80, backgroundColor: colors.surface },
  previewClear: {
    position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center',
    borderWidth: colors.hairline, borderColor: colors.border,
  },
  retakeRow: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, paddingVertical: 8 },
  retakeText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.posText },

  reviewRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 8,
  },
  checkDot: {
    width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center',
  },
  checkDotDone: { backgroundColor: colors.posText, borderColor: colors.posText },
  reviewLabel: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  reviewValue: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3 },

  error: { marginTop: 14, fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.red, textAlign: 'center' },

  footer: {
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16,
    borderTopWidth: colors.hairline, borderTopColor: colors.border, backgroundColor: colors.bg,
  },

  successWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 8 },
  successIcon: {
    width: 92, height: 92, borderRadius: 46, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
  },
  successTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, letterSpacing: -0.6 },
  successSub: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
});
