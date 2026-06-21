// lib/payoutMath.js
//
// Single source of truth for the per-member payout estimate, so the create flow
// (ContributionAmountScreen via NewCircleContext), the invite/preview screen and
// the next-payout helper can't drift apart. Mirrors the SERVER's disburse_round
// math EXACTLY — same order and rounding — so the displayed next-payout equals
// what the server actually pays:
//
//   insurance_per_member = round(contribution_amount * 0.10, 2)
//   pool                 = (contribution_amount * member_limit)
//                            - (insurance_per_member * member_limit)
//   net_payout           = round(pool * 0.98)
//
// insuranceRate (0.10) and serviceFeeRate (0.02) are supplied by callers; the net
// is pool * (1 - serviceFeeRate) rounded to the naira.

export function computeNetPayout({ contributionAmount, memberCount, insuranceRate, serviceFeeRate }) {
  const amount = Number(contributionAmount) || 0;
  const members = Number(memberCount) || 0;
  const insRate = Number(insuranceRate) || 0;
  const svcRate = Number(serviceFeeRate) || 0;

  // Insurance held back per member, rounded to 2 decimals (kobo) — server round(x, 2).
  const insuranceCut = Math.round(amount * insRate * 100) / 100;
  const debitPerMember = amount - insuranceCut;
  const poolPerRound = (amount * members) - (insuranceCut * members);
  // Service fee is a single rounding on the whole pool: net = round(pool * 0.98).
  const netPayout = Math.round(poolPerRound * (1 - svcRate));
  const serviceFee = poolPerRound - netPayout;

  return { insuranceCut, debitPerMember, poolPerRound, serviceFee, netPayout };
}
