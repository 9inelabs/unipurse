// lib/useDashboard.js
//
// Aggregates dashboard data:
//   • contributedThisMonth, active/leading/member counts
//   • upcomingAmount/Date/Days/CircleName/Round (next contribution I owe)
//   • nextPayoutAmount/Date/Days (next time I receive money)
//   • a 3-card "My Circles" list (1 due + 2 most recent activity)
//   • recent activity feed (my last 5 paid contributions)

import { useState, useCallback, useEffect } from 'react';
import { supabase } from './supabase';

/* ─── helpers ─── */

function firstOfMonthIso() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function daysBetween(targetIso) {
  if (!targetIso) return null;
  const target = new Date(targetIso);
  const now = new Date();
  target.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / (1000 * 60 * 60 * 24));
}

function cadenceDays(cadence) {
  switch (cadence) {
    case 'daily':    return 1;
    case 'weekly':   return 7;
    case 'biweekly': return 14;
    case 'monthly':  return 30;
    default:         return 7;
  }
}

function addDays(iso, days) {
  const d = iso ? new Date(iso) : new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Reminder lead in days for a circle. Reads whichever column exists,
// falling back to 2 days if none is set.
function reminderLeadDays(circle) {
  const v =
    circle.reminder_days ??
    circle.reminder_days_before ??
    circle.reminder_lead_days ??
    circle.reminder_offset_days ??
    null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 2;
}

function getInitials(firstName, lastName) {
  const a = (firstName?.[0] || '').toUpperCase();
  const b = (lastName?.[0] || '').toUpperCase();
  return (a + b) || '?';
}

const AVATAR_COLOURS = ['#fcd9b6', '#bfe0ff', '#d9f6c9', '#fce0b6', '#e0c8f0', '#f8c8c8'];
function avatarColourFor(userId) {
  if (!userId) return AVATAR_COLOURS[0];
  let sum = 0;
  for (let i = 0; i < userId.length; i++) sum += userId.charCodeAt(i);
  return AVATAR_COLOURS[sum % AVATAR_COLOURS.length];
}

/* ─── hook ─── */

export function useDashboard() {
  const [circles, setCircles] = useState([]);
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) {
        setCircles([]); setStats(null); setActivity([]);
        return;
      }

      // 1. Circles + members
      //    select('*') so any reminder-lead column comes through without
      //    needing to know its exact name up front.
      const { data: circleRows, error: cErr } = await supabase
        .from('circles')
        .select(`
          *,
          circle_members ( id, user_id, role, slot_number )
        `)
        .is('archived_at', null)
        .order('updated_at', { ascending: false });
      if (cErr) throw cErr;

      const circleList = circleRows || [];

      // 2. Profiles for avatar initials
      const allUserIds = [...new Set(
        circleList.flatMap((c) => (c.circle_members || []).map((m) => m.user_id))
      )];
      const profilesById = new Map();
      if (allUserIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, first_name, last_name')
          .in('id', allUserIds);
        (profileRows || []).forEach((p) => profilesById.set(p.id, p));
      }

      // 3. Maps: membership-id → user-id, and my membership ids per circle
      const memberIdToUserId = new Map();
      const myMembershipIds = [];
      const myMembershipByCircle = new Map();
      circleList.forEach((c) => {
        (c.circle_members || []).forEach((m) => {
          memberIdToUserId.set(m.id, m.user_id);
          if (m.user_id === userId) {
            myMembershipIds.push(m.id);
            myMembershipByCircle.set(c.id, m.id);
          }
        });
      });

      // 4. My paid contributions this month → contributedThisMonth
      let contributedThisMonth = 0;
      if (myMembershipIds.length > 0) {
        const { data: myThisMonth } = await supabase
          .from('contributions')
          .select('amount, paid_at')
          .in('member_id', myMembershipIds)
          .eq('status', 'paid')
          .gte('paid_at', firstOfMonthIso());
        contributedThisMonth = (myThisMonth || []).reduce(
          (s, r) => s + Number(r.amount || 0), 0
        );
      }

      // 5. Paid contributions for each circle's CURRENT round
      const currentRoundByCircle = new Map(
        circleList.map((c) => [c.id, c.current_round || 1])
      );
      const paidByCircle = new Map();         // circle_id → count of paid
      const latestPaidAtByCircle = new Map(); // circle_id → latest paid_at ms
      const myPaidCurrentRound = new Set();   // circle_ids where I've paid this round

      const circleIds = circleList.map((c) => c.id);
      if (circleIds.length > 0) {
        const { data: contribs } = await supabase
          .from('contributions')
          .select('circle_id, member_id, round_number, status, paid_at')
          .in('circle_id', circleIds)
          .eq('status', 'paid');

        (contribs || []).forEach((row) => {
          const cr = currentRoundByCircle.get(row.circle_id);
          if (row.round_number === cr) {
            paidByCircle.set(
              row.circle_id,
              (paidByCircle.get(row.circle_id) || 0) + 1
            );
            if (
              row.member_id &&
              myMembershipByCircle.get(row.circle_id) === row.member_id
            ) {
              myPaidCurrentRound.add(row.circle_id);
            }
          }
          const ts = row.paid_at ? new Date(row.paid_at).getTime() : 0;
          if (ts > (latestPaidAtByCircle.get(row.circle_id) || 0)) {
            latestPaidAtByCircle.set(row.circle_id, ts);
          }
        });
      }

      // 6. Recent activity = my last 5 paid contributions
      let recentActivity = [];
      if (myMembershipIds.length > 0) {
        const { data: recent } = await supabase
          .from('contributions')
          .select('id, amount, paid_at, circle_id, round_number')
          .in('member_id', myMembershipIds)
          .eq('status', 'paid')
          .order('paid_at', { ascending: false })
          .limit(5);
        const circlesById = new Map(circleList.map((c) => [c.id, c]));
        recentActivity = (recent || []).map((r) => ({
          id: r.id,
          type: 'contribution',
          title: `Paid into ${circlesById.get(r.circle_id)?.name || 'circle'}`,
          subtitle: `Round ${r.round_number}`,
          amount: Number(r.amount || 0),
          sign: 'negative',
          status: 'PAID',
        }));
      }

      // 7. Shape circles
      const allMapped = circleList.map((c) => {
        const members = c.circle_members || [];
        const me = members.find((m) => m.user_id === userId);
        const paidCount = paidByCircle.get(c.id) || 0;
        const memberLimit = c.member_limit || members.length;

        const memberAvatars = members.slice(0, 3).map((m) => {
          const p = profilesById.get(m.user_id);
          return {
            initials: getInitials(p?.first_name, p?.last_name),
            color: avatarColourFor(m.user_id),
          };
        });

        return {
          id: c.id,
          name: c.name,
          contribution_amount: c.contribution_amount,
          member_limit: memberLimit,
          current_round: c.current_round || 1,
          status: c.status,
          next_contribution_date: c.next_contribution_date,
          updated_at: c.updated_at || c.created_at,
          myRole: me?.role || 'member',
          mySlot: me?.slot_number || null,
          members: memberAvatars,
          extraMembers: Math.max(0, members.length - 3),
          progressCurrent: Number(c.contribution_amount || 0) * paidCount,
          progressTotal: Number(c.contribution_amount || 0) * memberLimit,
          isDue: false, // set below
        };
      });

      // 8. Upcoming payment (next contribution I owe)
      //    Active circle where I haven't paid current round.
      //    GATED: only counts as "upcoming" once within the circle's
      //    reminder-lead window (or already overdue).
      const myUpcomingCandidates = circleList
        .filter((c) => c.status === 'active' && !myPaidCurrentRound.has(c.id))
        .filter((c) => myMembershipByCircle.has(c.id))
        .map((c) => ({
          circle: c,
          days: daysBetween(c.next_contribution_date),
          lead: reminderLeadDays(c),
        }))
        .filter((u) => u.days !== null)
        .filter((u) => u.days <= u.lead) // within reminder window or overdue
        .sort((a, b) => a.days - b.days);
      const nextUp = myUpcomingCandidates[0];

      const upcomingAmount = nextUp ? Number(nextUp.circle.contribution_amount) : 0;
      const upcomingDate = nextUp?.circle.next_contribution_date || null;
      const upcomingDaysLeft = nextUp ? Math.max(0, nextUp.days) : 0;
      const upcomingCircleName = nextUp?.circle.name || '';
      const upcomingRound = nextUp?.circle.current_round || 0;
      const upcomingCircleId = nextUp?.circle.id || null;

      // 9. Next payout (when I receive money)
      const payoutCandidates = circleList
        .filter((c) => c.status === 'active')
        .map((c) => {
          const me = (c.circle_members || []).find((m) => m.user_id === userId);
          if (!me?.slot_number) return null;
          const cr = c.current_round || 1;
          const roundsAway = me.slot_number - cr;
          if (roundsAway < 0) return null;

          const baseDate = c.next_contribution_date;
          const payoutDateIso = roundsAway === 0
            ? baseDate
            : addDays(baseDate, roundsAway * cadenceDays(c.frequency));
          const daysLeft = daysBetween(payoutDateIso);
          const amount = Math.round(
            Number(c.contribution_amount || 0) * (c.member_limit || 0) * 0.98
          );
          return {
            amount,
            date: payoutDateIso,
            daysLeft: daysLeft != null ? Math.max(0, daysLeft) : 0,
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.daysLeft - b.daysLeft);
      const nextP = payoutCandidates[0];

      const nextPayoutAmount = nextP?.amount || 0;
      const nextPayoutDate = nextP?.date || null;
      const nextPayoutDaysLeft = nextP?.daysLeft || 0;

      // 9b. Unread notification count (for the bell badge)
      let unreadCount = 0;
      try {
        const { data: unread } = await supabase.rpc('unread_notification_count');
        unreadCount = Number(unread) || 0;
      } catch (e) {
        console.error('[useDashboard] unread count failed:', e);
      }

      // 9c. Unread chat count (for the chat icon badge) — number of circles
      //     with messages newer than my last read.
      let chatUnreadCount = 0;
      try {
        const { data: chatUnread } = await supabase.rpc('unread_chat_circle_count');
        chatUnreadCount = Number(chatUnread) || 0;
      } catch (e) {
        console.error('[useDashboard] chat unread count failed:', e);
      }

      // 9d. My trust score (recalculated server-side from payment history)
      let trustScore = 0;
      try {
        const { data: myProfile } = await supabase
          .from('profiles').select('trust_score').eq('id', userId).single();
        trustScore = Number(myProfile?.trust_score) || 0;
      } catch (e) {
        console.error('[useDashboard] trust score fetch failed:', e);
      }

      // 10. Pick the 3 circles for the dashboard.
      const activityTs = (id) => {
        const c = allMapped.find((x) => x.id === id);
        const updated = c?.updated_at ? new Date(c.updated_at).getTime() : 0;
        return Math.max(updated, latestPaidAtByCircle.get(id) || 0);
      };

      const dueId = upcomingCircleId;
      const recentIds = allMapped
        .map((c) => c.id)
        .filter((id) => id !== dueId)
        .sort((a, b) => activityTs(b) - activityTs(a))
        .slice(0, dueId ? 2 : 3);

      const dashboardIds = [dueId, ...recentIds].filter(Boolean);
      const dashboardCircles = dashboardIds
        .map((id) => {
          const c = allMapped.find((x) => x.id === id);
          if (!c) return null;
          return { ...c, isDue: id === dueId };
        })
        .filter(Boolean);

      // 11. Top-line counts use the FULL list
      const activeCount = allMapped.filter((c) => c.status === 'active').length;
      const leading = allMapped.filter((c) => c.myRole === 'leader').length;
      const memberOnly = allMapped.filter((c) => c.myRole !== 'leader').length;

      const newStats = {
        contributedThisMonth,
        activeCircles: activeCount,
        leadingCount: leading,
        memberCount: memberOnly,
        totalCircles: allMapped.length,

        nextPayoutAmount,
        nextPayoutDate,
        nextPayoutDaysLeft,
        upcomingAmount,
        upcomingDate,
        upcomingDaysLeft,
        upcomingCircleName,
        upcomingRound,
        upcomingCircleId,

        onTimeRate: 100,
        trustScore,
        vsLastMonth: 0,
        protectionPool: 0,
        protectionBackedBy: 'UniPurse Protection',
        notificationCount: unreadCount,
        chatUnreadCount,
      };

      setCircles(dashboardCircles);
      setStats(newStats);
      setActivity(recentActivity);
    } catch (e) {
      console.error('[useDashboard] refresh failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // ── Live badge counts (bell + chat) via Realtime ──────────────────────────
  // Re-fetch just the two counts when a notification or chat message lands,
  // and patch them into stats without re-running the whole aggregation.
  const refreshBadges = useCallback(async () => {
    try {
      let unread = 0, chat = 0;
      const r1 = await supabase.rpc('unread_notification_count');
      unread = Number(r1?.data) || 0;
      const r2 = await supabase.rpc('unread_chat_circle_count');
      chat = Number(r2?.data) || 0;
      setStats(prev => (prev ? { ...prev, notificationCount: unread, chatUnreadCount: chat } : prev));
    } catch (e) {
      console.error('[useDashboard] badge refresh failed:', e);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let channel = null;

    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid || !active) return;

      channel = supabase
        .channel('dashboard_badges')
        // new notifications for me
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
          () => refreshBadges()
        )
        // notifications marked read (so the badge can also tick DOWN live)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
          () => refreshBadges()
        )
        // any new chat message (chat count recomputed; RPC already excludes my own)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'circle_messages' },
          () => refreshBadges()
        )
        .subscribe();
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [refreshBadges]);

  return { circles, stats, activity, loading, refresh };
}