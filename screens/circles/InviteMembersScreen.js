import { useEffect, useMemo, useRef, useState } from 'react';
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
import Reveal from '../../components/Reveal';
import { useNewCircle } from './NewCircleContext';
import { supabase } from '../../lib/supabase';
import { deriveCircleSchedule } from '../../lib/CircleDates';
import { useTheme } from '../../theme/ThemeProvider';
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
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { draft } = useNewCircle();
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  // Synchronous mutex prevents double-tap from firing two inserts
  const creatingRef = useRef(false);

  const [inviteCode, setInviteCode] = useState(() => makeInviteCode(draft.name));
  const inviteUrl = `unipurse.app/i/${inviteCode}`;

  // Regenerate the displayed code if the user goes back and renames the circle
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
    // Data-layer mirror of the wizard's custom-interval gate.
    const isCustom = String(draft.cadence || '').toLowerCase() === 'custom';
    const n = Number(draft.interval_days);
    if (isCustom && !(Number.isInteger(n) && n >= 1 && n <= 90)) {
      Alert.alert('Could not create circle', 'Please enter a valid interval between 1 and 90 days.');
      return;
    }

    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);

    // Fresh code per attempt so a rare collision can't repeat
    const codeForThisAttempt = makeInviteCode(draft.name);
    setInviteCode(codeForThisAttempt);

    try {
      const userResult = await supabase.auth.getUser();
      if (userResult.error || !userResult.data?.user) {
        throw new Error('Please sign in again to create a circle.');
      }
      const authUser = userResult.data.user;

      // Compute the real schedule from the chosen payout day + reminder offset.
      //   next_contribution_date → first payout weekday on/after start
      //   payout_day             → day name (e.g. "Sunday")
      //   reminder_days          → days before payout the amber card appears
      const startDateStr = toDateString(draft.startDate);

      // Round length in days. Prefer an explicit numeric draft.interval_days
      // (set by the custom interval picker once that exists); otherwise map the
      // legacy cadence keyword. interval_days is NOT NULL in the DB.
      const intervalDaysValue =
        (Number.isFinite(Number(draft.interval_days)) && Number(draft.interval_days) > 0)
          ? Number(draft.interval_days)
          : (() => {
              switch (String(draft.cadence || 'weekly').toLowerCase()) {
                case 'daily':      case 'day':         return 1;
                case 'biweekly':   case 'fortnightly': return 14;
                case 'monthly':    case 'month':       return 30;
                case 'weekly':     case 'week':
                default:                               return 7;
              }
            })();

      const schedule = deriveCircleSchedule(draft, intervalDaysValue);

      // Insert the circle. The `on_circle_created` DB trigger automatically
      // adds the creator to circle_members as leader — do NOT insert manually.
      const { data: newCircle, error: circleErr } = await supabase
        .from('circles')
        .insert({
          name: draft.name,
          contribution_amount: draft.contributionAmount,
          frequency: draft.cadence,
          interval_days: intervalDaysValue,
          auto_disburse: !!draft.auto_disburse,
          start_date: startDateStr,
          member_limit: draft.maxMembers,
          invite_code: codeForThisAttempt,
          created_by: authUser.id,
          avatar_url: draft.avatarUrl || null,
          ...schedule, // next_contribution_date, payout_day, reminder_days
        })
        .select()
        .single();

      if (circleErr) throw circleErr;

      navigation.navigate('CircleLive');
    } catch (e) {
      console.error('[CREATE CIRCLE] Full error:', JSON.stringify(e, null, 2));
      // If invite_code collision, regenerate so any retry uses a new code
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
        <WizardHeader title="New Circle" step={3} totalSteps={3} />

        <Reveal index={0}>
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
        </Reveal>

        <Reveal index={1}>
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
                <Feather name={copied ? 'check' : 'copy'} size={12} color={colors.onGreen} />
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
        </Reveal>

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

const makeStyles = (colors) => StyleSheet.create({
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
    borderWidth: colors.hairline,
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
    color: colors.onGreen,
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
