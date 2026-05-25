import { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Share,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';

import WizardHeader from '../../components/WizardHeader';
import PrimaryButton from '../../components/PrimaryButton';
import { useNewCircle } from './NewCircleContext';
import { supabase } from '../../lib/supabase';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/fonts';

function slugify(s) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 20) || 'circle'
  );
}

// Generates 6 random base36 chars. Using Date.now() seeds the prefix so two
// rapid calls produce different codes even if Math.random() ever repeated.
function randomCode() {
  const a = Math.random().toString(36).slice(2, 6);
  const b = Date.now().toString(36).slice(-3);
  return `${a}${b}`;
}

function makeInviteCode(name) {
  return `${slugify(name)}-${randomCode()}`;
}

function expiryLabel(daysAhead = 7) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function toDateString(d) {
  const date = d instanceof Date ? d : new Date(d);
  return date.toISOString().split('T')[0];
}

export default function InviteMembersScreen({ navigation }) {
  const { draft } = useNewCircle();
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  // Synchronous mutex — read instantly, unlike useState which is async
  const creatingRef = useRef(false);

  // Track how many times handleCreate has been called (diagnostic)
  const callCountRef = useRef(0);

  // Invite code lives in state so we can regenerate on collision
  const [inviteCode, setInviteCode] = useState(() => makeInviteCode(draft.name));
  const inviteUrl = `unipurse.app/i/${inviteCode}`;

  // If the user goes back and renames the circle, regenerate the code
  useEffect(() => {
    setInviteCode(makeInviteCode(draft.name));
  }, [draft.name]);

  const handleCopy = async () => {
    await Clipboard.setStringAsync(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Join my UniPurse circle "${draft.name}": https://${inviteUrl}`,
        url: `https://${inviteUrl}`,
      });
    } catch (e) {
      Alert.alert('Could not share', 'Please try copying the link instead.');
    }
  };

  const handleCreate = async () => {
    callCountRef.current += 1;
    const callId = callCountRef.current;
    console.log(`[handleCreate] Call #${callId} fired`);

    // Synchronous mutex — second tap bails immediately
    if (creatingRef.current) {
      console.log(`[handleCreate] Call #${callId} BLOCKED (already creating)`);
      return;
    }
    creatingRef.current = true;
    setCreating(true);

    // Use a fresh code for this attempt so even race-condition double-fires use
    // different codes
    const codeForThisAttempt = makeInviteCode(draft.name);
    console.log(`[handleCreate] Call #${callId} using invite_code: ${codeForThisAttempt}`);
    setInviteCode(codeForThisAttempt); // keep display in sync

    try {
      console.log(`\n========== CREATE CIRCLE DIAGNOSTIC (call ${callId}) ==========`);

      const userResult = await supabase.auth.getUser();
      console.log('[CLIENT] getUser id:', userResult.data?.user?.id);

      const { data: serverUid } = await supabase.rpc('whoami');
      console.log('[SERVER] auth.uid():', serverUid);
      console.log('============================================================\n');

      if (userResult.error || !userResult.data?.user) {
        throw new Error('Please sign in again to create a circle.');
      }
      const authUser = userResult.data.user;

      // 1. Insert the circle
      const startDateStr = toDateString(draft.startDate);
      console.log(`[handleCreate] Call #${callId} INSERTING circle...`);
      const { data: newCircle, error: circleErr } = await supabase
        .from('circles')
        .insert({
          name: draft.name,
          contribution_amount: draft.contributionAmount,
          frequency: draft.cadence,
          start_date: startDateStr,
          next_contribution_date: startDateStr,
          member_limit: draft.maxMembers,
          invite_code: codeForThisAttempt,
          created_by: authUser.id,
        })
        .select()
        .single();

      if (circleErr) throw circleErr;
      console.log(`[handleCreate] Call #${callId} circle inserted, id: ${newCircle.id}`);

      // 2. Insert the creator as leader
      console.log(`[handleCreate] Call #${callId} INSERTING circle_member...`);
      const { error: memberErr } = await supabase
        .from('circle_members')
        .insert({
          circle_id: newCircle.id,
          user_id: authUser.id,
          role: 'leader',
          slot_number: 1,
        });

      if (memberErr) throw memberErr;
      console.log(`[handleCreate] Call #${callId} member inserted, navigating...`);

      navigation.navigate('CircleLive');
    } catch (e) {
      console.error(`[handleCreate] Call #${callId} ERROR:`, e);

      // If invite_code collision, regenerate the displayed code so any retry
      // uses something new
      if (e?.code === '23505' && e?.message?.includes('invite_code')) {
        setInviteCode(makeInviteCode(draft.name));
      }

      Alert.alert(
        'Could not create circle',
        e.message || 'Something went wrong. Please try again.'
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <WizardHeader title="New Circle" step={4} totalSteps={4} />

        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Invite your members</Text>
            <Text style={styles.subtitle}>
              <Text style={styles.subtitleBold}>{draft.maxMembers}</Text>
              {' members needed for the cycle to start'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleCreate}
            activeOpacity={0.7}
            disabled={creating}
            style={styles.skipBadge}
          >
            <Text style={styles.skipText}>SKIP</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.inviteBlock}>
          <Text style={styles.sectionLabel}>SHAREABLE INVITE</Text>

          <View style={styles.urlCard}>
            <Text style={styles.urlText} numberOfLines={1}>{inviteUrl}</Text>
            <TouchableOpacity
              onPress={handleCopy}
              activeOpacity={0.8}
              style={styles.copyBtn}
              accessibilityLabel="Copy invite link"
            >
              <Feather name={copied ? 'check' : 'copy'} size={12} color={colors.ink} />
              <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={handleShare}
            activeOpacity={0.8}
            style={styles.shareBtn}
            accessibilityLabel="Share invite"
          >
            <Feather name="upload" size={15} color={colors.ink} />
            <Text style={styles.shareText}>Share</Text>
          </TouchableOpacity>

          <Text style={styles.expiry}>
            {`Link is valid for 7 days · expires ${expiryLabel()}`}
          </Text>
        </View>

        <View style={styles.cta}>
          <PrimaryButton
            label={creating ? 'Creating circle...' : 'Create Circle'}
            onPress={handleCreate}
            disabled={creating}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },

  titleRow: {
    marginTop: 28,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.84,
  },
  subtitle: {
    marginTop: 4,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink2,
  },
  subtitleBold: { fontFamily: fonts.bodyBold, color: colors.ink },

  skipBadge: {
    height: 25,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.greenSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.greenD,
  },

  inviteBlock: { marginTop: 20 },
  sectionLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.ink2,
    letterSpacing: 1.2,
    marginBottom: 5,
  },

  urlCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 0.4,
    borderColor: colors.borderS,
    paddingHorizontal: 15,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  urlText: {
    flex: 1,
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.ink,
  },
  copyBtn: {
    marginLeft: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.green,
  },
  copyText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.ink,
  },

  shareBtn: {
    marginTop: 10,
    backgroundColor: colors.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.greenSub,
    paddingVertical: 12,
    alignItems: 'center',
  },
  shareText: {
    marginTop: 5,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink,
  },

  expiry: {
    marginTop: 10,
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.ink3,
    textAlign: 'center',
  },

  cta: { flex: 1, justifyContent: 'flex-end', paddingBottom: 24 },
});