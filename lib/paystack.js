// lib/paystack.js
//
// Shared bank helpers used by sign-up bank linking + Add Bank Account.
//
// ✅ SECURITY
// The Paystack SECRET key no longer lives in the app. Account-name resolution
// happens server-side via the `resolve-account` Supabase Edge Function, which
// reads the secret from its own environment. Nothing here touches the secret.

import { NIGERIAN_BANKS } from '../data/nigerianBanks';

/**
 * Returns the Nigerian bank list as [{ name, code }].
 *
 * Previously this hit Paystack's /bank endpoint with the secret key (and fell
 * back to the bundled list on any failure). Since the secret has been removed
 * from the app, we serve the bundled list directly — which is exactly what
 * production already did once the secret was stripped from the build.
 *
 * Kept async so existing callers' .then()/.catch()/.finally() chains are
 * unaffected. If a live, always-current bank list is ever needed, add a
 * `list-banks` Edge Function and point this at it.
 */
export async function fetchPaystackBanks() {
  return NIGERIAN_BANKS;
}
