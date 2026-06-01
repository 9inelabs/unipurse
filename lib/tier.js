// Single source of truth for verification-tier derivation on the client.
// Both Profile and VerificationStatus read tier from here, so they can't drift
// apart. Mirrors the get_user_tier SQL function (which stays the authority for
// server-side enforcement of limits).
//
// Tier model:
//   Tier 2 — NIN + address proof + selfie (full KYC)
//   Tier 1 — BVN + phone (verified)
//   Tier 0 — neither (restricted / pending)

function isPresent(value) {
  return !!(value && String(value).trim().length > 0);
}

/**
 * Derive everything tier-related from a profile row.
 * @param {object|null} profile - the row from useProfile()
 * @returns {{
 *   hasBvn: boolean,
 *   hasNin: boolean,
 *   hasAddr: boolean,
 *   hasSelfie: boolean,
 *   tier2Items: { label: string, done: boolean }[],
 *   tier2DoneCount: number,
 *   tier2Total: number,
 *   isTier2: boolean,
 *   tier: 0 | 1 | 2,
 * }}
 */
export function getTierInfo(profile) {
  const p = profile || {};

  const hasBvn = isPresent(p.bvn);
  const hasNin = isPresent(p.nin);
  const hasAddr = isPresent(p.address_proof_url);
  const hasSelfie = isPresent(p.selfie_url);

  const tier2Items = [
    { label: 'NIN', done: hasNin },
    { label: 'Address proof', done: hasAddr },
    { label: 'Selfie verification', done: hasSelfie },
  ];
  const tier2DoneCount = tier2Items.filter((i) => i.done).length;
  const tier2Total = tier2Items.length;
  const isTier2 = tier2DoneCount === tier2Total;

  const tier = isTier2 ? 2 : hasBvn ? 1 : 0;

  return {
    hasBvn,
    hasNin,
    hasAddr,
    hasSelfie,
    tier2Items,
    tier2DoneCount,
    tier2Total,
    isTier2,
    tier,
  };
}