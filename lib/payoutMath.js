// lib/payoutMath.js
//
// Single source of truth for the per-member payout estimate, so the create flow
// (ContributionAmountScreen via NewCircleContext), the invite/preview screen and
// the next-payout helper can't drift apart. Mirrors the SERVER's disburse_round
// math EXACTLY — same order and rounding — so the displayed next-payout equals
// what the server actually pays:
//
//   pool       = contribution_amount * member_limit
//   net_payout = round(pool * 0.98)
//
// serviceFeeRate (0.02) is supplied by callers; the net is pool * (1 - serviceFeeRate)
// rounded to the naira. There is no insurance deduction — members pay the full
// contribution amount, and only the 2% payout service fee applies.

export function computeNetPayout({ contributionAmount, memberCount, serviceFeeRate }) {
  const amount = Number(contributionAmount) || 0;
  const members = Number(memberCount) || 0;
  const svcRate = Number(serviceFeeRate) || 0;

  const poolPerRound = amount * members;
  // Service fee is a single rounding on the whole pool: net = round(pool * 0.98).
  const netPayout = Math.round(poolPerRound * (1 - svcRate));
  const serviceFee = poolPerRound - netPayout;

  return { poolPerRound, serviceFee, netPayout };
}
