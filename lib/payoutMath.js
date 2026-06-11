// lib/payoutMath.js
//
// Single source of truth for the per-member payout estimate, so the create flow
// (ContributionAmountScreen via NewCircleContext) and the invite/preview screen
// can't drift apart. Mirrors the create-flow formula EXACTLY: the insurance fee
// is removed per member first, then the service fee is taken on the resulting pool.

export function computeNetPayout({ contributionAmount, memberCount, insuranceRate, serviceFeeRate }) {
  const amount = Number(contributionAmount) || 0;
  const members = Number(memberCount) || 0;
  const insRate = Number(insuranceRate) || 0;
  const svcRate = Number(serviceFeeRate) || 0;

  const insuranceCut = Math.round(amount * insRate);
  const debitPerMember = amount - insuranceCut;
  const poolPerRound = debitPerMember * members;
  const serviceFee = Math.round(poolPerRound * svcRate);
  const netPayout = poolPerRound - serviceFee;

  return { insuranceCut, debitPerMember, poolPerRound, serviceFee, netPayout };
}
