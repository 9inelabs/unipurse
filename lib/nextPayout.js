// lib/nextPayout.js
//
// The user's SOONEST upcoming payout that hasn't been received yet, across all
// their ACTIVE circles. Each member is the payout recipient in exactly one round
// of the current cycle — their `slot_number`. A payout counts as "received" once
// a `payouts` row exists for that membership at that round with status 'paid' or
// 'disbursed'. Once received (or once the round has passed), that circle drops
// out and the next soonest payout surfaces. When a circle restarts, disburse_round
// wipes its payouts and resets current_round, so the payout reappears as upcoming.
//
// Returns { amount, date, daysLeft, circleId, circleName } or null (none upcoming).
//
// Shared by the Home tab (lib/useDashboard) and the Circles tab so the two stay
// consistent. Async because it checks the payouts table for "received".

import { supabase } from './supabase';
import { intervalDays } from './cycleMath';
import { computeNetPayout } from './payoutMath';

// Net-payout estimate uses the same rates as the create flow, CircleDetail and
// the invite preview (10% insurance held back, then a 2% service fee on the pool).
const INSURANCE_RATE = 0.10;
const SERVICE_FEE_RATE = 0.02;

// Round N deadline = next_contribution_date + (N - current_round) * interval_days.
function addDays(iso, days) {
  const d = iso ? new Date(iso) : new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Whole days from today to a date. May be negative (date already passed).
function daysBetween(targetIso) {
  if (!targetIso) return null;
  const target = new Date(targetIso);
  const now = new Date();
  target.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / 86400000);
}

export async function getNextPayout(circles, userId) {
  if (!userId) return null;

  // One candidate payout per active circle the user belongs to: the round where
  // they are the recipient (their slot). Rounds already in the past are skipped —
  // the user's turn for this cycle has come and gone, so it's not "upcoming".
  const candidates = [];
  for (const c of circles || []) {
    if (c?.status !== 'active') continue;
    const me = (c.circle_members || []).find((m) => m.user_id === userId);
    if (!me?.slot_number || !me?.id) continue;

    const currentRound = c.current_round || 1;
    const roundsAway = me.slot_number - currentRound;
    if (roundsAway < 0) continue; // payout round already passed this cycle

    const dateIso = roundsAway === 0
      ? c.next_contribution_date
      : addDays(c.next_contribution_date, roundsAway * intervalDays(c));

    const { netPayout } = computeNetPayout({
      contributionAmount: c.contribution_amount,
      memberCount: c.member_limit,
      insuranceRate: INSURANCE_RATE,
      serviceFeeRate: SERVICE_FEE_RATE,
    });

    candidates.push({
      membershipId: me.id,
      payoutRound: me.slot_number,
      circleId: c.id,
      circleName: c.name,
      amount: netPayout,
      dateIso,
    });
  }
  if (candidates.length === 0) return null;

  // Drop the ones already received — a paid/disbursed payout exists for that
  // membership at its payout round.
  const received = new Set();
  try {
    const { data } = await supabase
      .from('payouts')
      .select('recipient_member_id, round_number, status')
      .in('recipient_member_id', candidates.map((x) => x.membershipId))
      .in('status', ['paid', 'disbursed']);
    (data || []).forEach((r) => {
      const cand = candidates.find((x) => x.membershipId === r.recipient_member_id);
      // round_number may be null on older rows — treat a paid payout for the
      // membership as received in that case.
      if (cand && (r.round_number == null || r.round_number === cand.payoutRound)) {
        received.add(r.recipient_member_id);
      }
    });
  } catch {
    // On a query error, fall back to the computed candidates (don't hide all).
  }

  const pending = candidates.filter((x) => !received.has(x.membershipId));
  if (pending.length === 0) return null;

  // Soonest first; candidates with no known date sort last.
  pending.sort((a, b) => {
    const ta = a.dateIso ? new Date(a.dateIso).getTime() : Infinity;
    const tb = b.dateIso ? new Date(b.dateIso).getTime() : Infinity;
    return ta - tb;
  });

  const best = pending[0];
  const dl = daysBetween(best.dateIso);
  return {
    amount: best.amount,
    date: best.dateIso,
    daysLeft: dl != null ? Math.max(0, dl) : 0,
    circleId: best.circleId,
    circleName: best.circleName,
  };
}
