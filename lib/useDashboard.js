import { useState, useCallback } from 'react';
import { supabase } from './supabase';
import { useProfile } from './useProfile';

// Avatar palette — repeats deterministically based on user id
const AVATAR_COLORS = ['#ffb423', '#3b82f6', '#7af1ba', '#ef4444', '#6769eb', '#bacbc3'];

function getInitials(firstName, lastName) {
  const a = (firstName?.[0] || '').toUpperCase();
  const b = (lastName?.[0] || '').toUpperCase();
  return (a + b) || '?';
}

function avatarColorFromId(id) {
  if (!id) return AVATAR_COLORS[0];
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function daysBetween(today, target) {
  if (!target) return null;
  const ms = new Date(target).getTime() - today.getTime();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

function formatShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Loads everything the Dashboard needs:
 *  - circles the current user is in (with member avatars and round progress)
 *  - aggregated stats (counts, monthly contributed, next payout, upcoming alert)
 *  - a recent activity feed merged from contributions + payouts
 *
 * Uses supabase.auth.getUser() directly for the user id (rather than profile.id)
 * so the queries match what RLS policies check against, regardless of how the
 * profiles table is keyed.
 */
export function useDashboard() {
  const { profile } = useProfile();
  const [circles, setCircles] = useState([]);
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    // Always use the auth user id — that's what RLS policies match against,
    // and on this account it doesn't equal profile.id.
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) {
      setLoading(false);
      return;
    }
    const userId = authUser.id;

    setLoading(true);
    setError(null);

    try {
      // 1. User's active memberships (with each circle's data joined in)
      const { data: memberships, error: memErr } = await supabase
        .from('circle_members')
        .select(`
          id, role, slot_number, status,
          circles!inner (
            id, name, contribution_amount, frequency,
            start_date, next_contribution_date, current_round,
            member_limit, status, created_by
          )
        `)
        .eq('user_id', userId)
        .eq('status', 'active');

      if (memErr) throw memErr;

      const myCircles = (memberships || []).map((m) => ({
        ...m.circles,
        membershipId: m.id,
        myRole: m.role,
        mySlot: m.slot_number,
      }));

      // Empty state — no circles, nothing more to query
      if (myCircles.length === 0) {
        setCircles([]);
        setActivity([]);
        setStats({
          activeCircles: 0,
          leadingCount: 0,
          memberCount: 0,
          contributedThisMonth: 0,
          vsLastMonth: 0,
          nextPayoutAmount: 0,
          nextPayoutDate: null,
          nextPayoutDaysLeft: null,
          upcomingCircleName: null,
          upcomingRound: null,
          upcomingAmount: 0,
          upcomingDate: null,
          upcomingDaysLeft: null,
          onTimeRate: 100,
          trustScore: profile?.trust_score ?? 50,
          notificationCount: 0,
          protectionPool: 0,
          protectionBackedBy: 'UCR',
        });
        setLoading(false);
        return;
      }

      const circleIds = myCircles.map((c) => c.id);
      const membershipIds = memberships.map((m) => m.id);

      // 2. All active members of those circles (for avatar stacks)
      const { data: allMembers } = await supabase
        .from('circle_members')
        .select(`
          circle_id, user_id, role,
          profiles!inner (first_name, last_name)
        `)
        .in('circle_id', circleIds)
        .eq('status', 'active');

      const membersByCircle = {};
      (allMembers || []).forEach((m) => {
        if (!membersByCircle[m.circle_id]) membersByCircle[m.circle_id] = [];
        membersByCircle[m.circle_id].push({
          userId: m.user_id,
          initials: getInitials(m.profiles?.first_name, m.profiles?.last_name),
          color: avatarColorFromId(m.user_id),
        });
      });

      // 3. Sum of contributions PAID this month
      const today = new Date();
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      const { data: monthContribs } = await supabase
        .from('contributions')
        .select('amount')
        .in('member_id', membershipIds)
        .eq('status', 'paid')
        .gte('paid_at', monthStart.toISOString());
      const contributedThisMonth = (monthContribs || []).reduce(
        (s, c) => s + Number(c.amount),
        0
      );

      // 4. Next upcoming PENDING contribution
      const todayStr = today.toISOString().split('T')[0];
      const { data: upcomingContribs } = await supabase
        .from('contributions')
        .select(`
          amount, due_date, round_number,
          circles!inner (name)
        `)
        .in('member_id', membershipIds)
        .eq('status', 'pending')
        .gte('due_date', todayStr)
        .order('due_date', { ascending: true })
        .limit(1);
      const upcoming = upcomingContribs?.[0];

      // 5. Next pending payout
      const { data: nextPayouts } = await supabase
        .from('payouts')
        .select('amount, scheduled_date')
        .in('recipient_member_id', membershipIds)
        .eq('status', 'pending')
        .order('scheduled_date', { ascending: true })
        .limit(1);
      const nextPayout = nextPayouts?.[0];

      // 6. Per-circle current-round collection progress
      const enrichedCircles = await Promise.all(
        myCircles.map(async (c) => {
          const allCircleMembers = membersByCircle[c.id] || [];
          const round = c.current_round || 1;
          const { data: roundContribs } = await supabase
            .from('contributions')
            .select('amount, status')
            .eq('circle_id', c.id)
            .eq('round_number', round);
          const paidSum = (roundContribs || [])
            .filter((rc) => rc.status === 'paid')
            .reduce((s, rc) => s + Number(rc.amount), 0);
          const totalSum = Number(c.contribution_amount) * c.member_limit;

          return {
            ...c,
            members: allCircleMembers.slice(0, 4),
            extraMembers: Math.max(0, allCircleMembers.length - 4),
            totalMembers: allCircleMembers.length,
            progressCurrent: paidSum,
            progressTotal: totalSum,
          };
        })
      );

      // 7. Recent activity — merged contributions + payouts
      const { data: recentContribs } = await supabase
        .from('contributions')
        .select(`
          id, amount, paid_at, round_number,
          circles!inner (name)
        `)
        .in('member_id', membershipIds)
        .not('paid_at', 'is', null)
        .order('paid_at', { ascending: false })
        .limit(5);

      const { data: recentPayouts } = await supabase
        .from('payouts')
        .select(`
          id, amount, paid_at, round_number,
          circles!inner (name)
        `)
        .in('recipient_member_id', membershipIds)
        .not('paid_at', 'is', null)
        .order('paid_at', { ascending: false })
        .limit(5);

      const recentActivity = [
        ...(recentContribs || []).map((c) => ({
          id: `c-${c.id}`,
          type: 'contribution',
          title: `Contribution · ${c.circles?.name || ''}`,
          subtitle: `${formatShortDate(c.paid_at)} · Round ${c.round_number}`,
          amount: Number(c.amount),
          sign: 'negative',
          status: 'SETTLED',
          paidAt: c.paid_at,
        })),
        ...(recentPayouts || []).map((p) => ({
          id: `p-${p.id}`,
          type: 'payout',
          title: `Payout received · ${p.circles?.name || ''}`,
          subtitle: `${formatShortDate(p.paid_at)} · Round ${p.round_number}`,
          amount: Number(p.amount),
          sign: 'positive',
          status: 'SETTLED',
          paidAt: p.paid_at,
        })),
      ]
        .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime())
        .slice(0, 5);

      // Final stats aggregation
      const leadingCount = myCircles.filter((c) => c.myRole === 'leader').length;
      const memberCount = myCircles.filter((c) => c.myRole === 'member').length;
      const protectionPool = Math.round(
        enrichedCircles.reduce(
          (s, c) => s + Number(c.contribution_amount) * c.member_limit * 0.1,
          0
        )
      );

      setCircles(enrichedCircles);
      setActivity(recentActivity);
      setStats({
        activeCircles: myCircles.length,
        leadingCount,
        memberCount,
        contributedThisMonth,
        vsLastMonth: 0,
        nextPayoutAmount: nextPayout ? Number(nextPayout.amount) : 0,
        nextPayoutDate: nextPayout?.scheduled_date || null,
        nextPayoutDaysLeft: daysBetween(today, nextPayout?.scheduled_date),
        upcomingCircleName: upcoming?.circles?.name || null,
        upcomingRound: upcoming?.round_number || null,
        upcomingAmount: upcoming ? Number(upcoming.amount) : 0,
        upcomingDate: upcoming?.due_date || null,
        upcomingDaysLeft: daysBetween(today, upcoming?.due_date),
        onTimeRate: 100,
        trustScore: profile?.trust_score ?? 50,
        notificationCount: 0,
        protectionPool,
        protectionBackedBy: 'UCR',
      });
    } catch (e) {
      console.error('useDashboard error:', e);
      setError(e.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [profile?.trust_score]);

  return { circles, stats, activity, loading, error, refresh: fetchData };
}