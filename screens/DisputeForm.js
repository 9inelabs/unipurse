import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, TextInput, Image, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';

import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import BackButton from '../components/BackButton';
import PrimaryButton from '../components/PrimaryButton';
import SelectSheet from '../components/SelectSheet';
import { useToast } from '../components/Toast';
import { DISPUTE_CATEGORIES, categoryLabel } from '../lib/disputes';
import Reveal from '../components/Reveal';

const BUCKET = 'support-attachments';
const MAX_EVIDENCE = 4;
const NONE = '__none__';

function friendlyError(e) {
  const msg = (e?.message || '').toString();
  if (msg.includes('NOT_AUTHENTICATED')) return 'Your session expired. Please sign in again.';
  if (msg.includes('MISSING_CATEGORY')) return 'Please choose a category.';
  if (msg.includes('MISSING_DESCRIPTION')) return 'Please describe the issue.';
  if (msg.includes('ALREADY')) return 'You already have an open ticket for this.';
  return msg || 'Could not submit. Please try again.';
}

export default function DisputeForm({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { show: showToast } = useToast();

  const [category, setCategory] = useState(null);
  const [circleId, setCircleId] = useState(null);
  const [circleOptions, setCircleOptions] = useState([{ value: NONE, label: 'None (general issue)' }]);
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState([]); // [{ uri, base64 }]
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const [catSheet, setCatSheet] = useState(false);
  const [circleSheet, setCircleSheet] = useState(false);

  // Load the user's circles for the optional picker.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: ures } = await supabase.auth.getUser();
        const uid = ures?.user?.id;
        if (!uid) return;
        const { data: mem } = await supabase.from('circle_members').select('circle_id').eq('user_id', uid);
        const ids = [...new Set((mem || []).map((m) => m.circle_id))];
        if (ids.length === 0) return;
        const { data: circles } = await supabase
          .from('circles').select('id, name, interval_days').in('id', ids).is('archived_at', null);
        if (cancelled) return;
        setCircleOptions([
          { value: NONE, label: 'None (general issue)' },
          ...(circles || []).map((c) => ({ value: c.id, label: c.name })),
        ]);
      } catch { /* picker just stays at "None" */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const addEvidence = useCallback(async () => {
    if (evidence.length >= MAX_EVIDENCE) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Photo access needed', 'Enable photo library access to attach evidence.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: MAX_EVIDENCE - evidence.length,
        quality: 0.7,
        base64: true,
      });
      if (res.canceled) return;
      const picked = (res.assets || []).filter((a) => a.base64).map((a) => ({ uri: a.uri, base64: a.base64 }));
      setEvidence((prev) => [...prev, ...picked].slice(0, MAX_EVIDENCE));
    } catch (e) {
      Alert.alert('Could not attach', e.message || 'Please try again.');
    }
  }, [evidence.length]);

  const removeEvidence = (i) => setEvidence((prev) => prev.filter((_, idx) => idx !== i));

  const canSubmit = !!category && description.trim().length > 0 && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data: ures } = await supabase.auth.getUser();
      const uid = ures?.user?.id;
      if (!uid) throw new Error('NOT_AUTHENTICATED');

      // Upload evidence to the private support-attachments bucket under {uid}/.
      const evidencePaths = [];
      for (const a of evidence) {
        const bytes = decode(a.base64);
        const path = `${uid}/dispute-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: upErr } = await supabase.storage
          .from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
        if (upErr) throw upErr;
        evidencePaths.push(path);
      }

      const { data, error: rpcErr } = await supabase.rpc('submit_dispute', {
        p_category: categoryLabel(category),
        p_circle_id: circleId,
        p_description: description.trim(),
        p_evidence_urls: evidencePaths,
      });
      if (rpcErr) throw rpcErr;

      // RPC may return a reference string, a row, or an array of one row.
      const row = Array.isArray(data) ? data[0] : data;
      const reference = typeof row === 'string' ? row : (row?.reference || row?.ref || null);
      const disputeId = typeof row === 'object' ? (row?.id || row?.dispute_id || null) : null;

      navigation.replace('TicketConfirmation', { reference, disputeId });
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Reveal index={0}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.headerTitle}>Report a problem</Text>
          <View style={{ width: 39 }} />
        </View>
      </Reveal>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Reveal index={1}>
          <Text style={styles.intro}>
            Tell us what went wrong and we'll open a ticket. The more detail you add, the faster we can help.
          </Text>
        </Reveal>

        {/* Category */}
        <Reveal index={2}>
          <Text style={styles.label}>Category</Text>
          <Pressable style={styles.selectField} onPress={() => setCatSheet(true)}>
            <Text style={[styles.selectValue, !category && styles.selectPlaceholder]}>
              {category ? categoryLabel(category) : 'Choose a category'}
            </Text>
            <Feather name="chevron-down" size={18} color={colors.ink3} />
          </Pressable>
        </Reveal>

        {/* Optional circle */}
        <Reveal index={3}>
          <Text style={styles.label}>Related circle <Text style={styles.optional}>(optional)</Text></Text>
          <Pressable style={styles.selectField} onPress={() => setCircleSheet(true)}>
            <Text style={[styles.selectValue, !circleId && styles.selectPlaceholder]}>
              {circleId ? (circleOptions.find((o) => o.value === circleId)?.label || 'Circle') : 'None (general issue)'}
            </Text>
            <Feather name="chevron-down" size={18} color={colors.ink3} />
          </Pressable>
        </Reveal>

        {/* Description */}
        <Reveal index={4}>
          <Text style={styles.label}>Describe the issue</Text>
          <TextInput
            style={styles.textArea}
            value={description}
            onChangeText={(t) => { setDescription(t); if (error) setError(null); }}
            placeholder="e.g. My payout from Family Savings hasn't arrived…"
            placeholderTextColor={colors.ink3}
            multiline
            textAlignVertical="top"
          />
        </Reveal>

        {/* Evidence */}
        <Reveal index={5}>
          <Text style={styles.label}>Attach evidence <Text style={styles.optional}>(optional)</Text></Text>
          <View style={styles.evidenceRow}>
            {evidence.map((a, i) => (
              <View key={i} style={styles.thumbWrap}>
                <Image source={{ uri: a.uri }} style={styles.thumb} />
                <Pressable style={styles.thumbRemove} onPress={() => removeEvidence(i)} hitSlop={6}>
                  <Feather name="x" size={12} color="#fff" />
                </Pressable>
              </View>
            ))}
            {evidence.length < MAX_EVIDENCE && (
              <Pressable style={styles.addTile} onPress={addEvidence}>
                <Feather name="plus" size={20} color={colors.ink3} />
                <Text style={styles.addTileText}>Add</Text>
              </Pressable>
            )}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Reveal>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton label={submitting ? 'Submitting…' : 'Submit dispute'} onPress={submit} disabled={!canSubmit} />
      </View>

      <SelectSheet
        visible={catSheet}
        title="Category"
        options={DISPUTE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
        selectedValue={category}
        onSelect={(v) => { setCategory(v); if (error) setError(null); }}
        onDismiss={() => setCatSheet(false)}
      />
      <SelectSheet
        visible={circleSheet}
        title="Related circle"
        options={circleOptions}
        selectedValue={circleId ?? NONE}
        onSelect={(v) => setCircleId(v === NONE ? null : v)}
        onDismiss={() => setCircleSheet(false)}
      />

      {submitting && (
        <View style={styles.submitOverlay} pointerEvents="none">
          <ActivityIndicator color={colors.green} />
        </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  headerTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.4 },

  scroll: { paddingHorizontal: 20, paddingBottom: 24 },
  intro: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink2, lineHeight: 19, marginBottom: 18 },

  label: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink, marginBottom: 8, marginTop: 4 },
  optional: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3 },

  selectField: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    height: 52, borderRadius: 14, paddingHorizontal: 14, marginBottom: 16,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
  },
  selectValue: { fontFamily: fonts.bodySemiBold, fontSize: 14.5, color: colors.ink },
  selectPlaceholder: { fontFamily: fonts.bodyMedium, color: colors.ink3 },

  textArea: {
    minHeight: 120, borderRadius: 14, padding: 14, marginBottom: 16,
    backgroundColor: colors.surface, borderWidth: colors.hairline, borderColor: colors.border,
    fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink, lineHeight: 20,
  },

  evidenceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  thumbWrap: { width: 72, height: 72, borderRadius: 12, overflow: 'visible' },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.surface },
  thumbRemove: {
    position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center',
  },
  addTile: {
    width: 72, height: 72, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 3,
    borderWidth: 1.5, borderColor: colors.borderS, borderStyle: 'dashed', backgroundColor: colors.surface,
  },
  addTileText: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.ink3 },

  error: { marginTop: 12, fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.red, textAlign: 'center' },

  footer: {
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16,
    borderTopWidth: colors.hairline, borderTopColor: colors.border, backgroundColor: colors.bg,
  },
  submitOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
