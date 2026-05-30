// lib/paystack.js
//
// Shared Paystack helpers used by sign-up bank linking + Add Bank Account.
//
// ⚠️ SECURITY NOTE
// EXPO_PUBLIC_PAYSTACK_SECRET_KEY is bundled into the JS that ships to
// devices — anyone with the APK can extract it. For TEST keys this is
// acceptable (sandbox-only blast radius). For LIVE keys this is a
// launch-blocker: every call below must move to a Supabase Edge Function
// before a real Paystack key is wired in.

import { NIGERIAN_BANKS } from '../data/nigerianBanks';

const PAYSTACK_SECRET_KEY = process.env.EXPO_PUBLIC_PAYSTACK_SECRET_KEY;
const BASE = 'https://api.paystack.co';

function authHeaders() {
  return {
    Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Fetch the full active Nigerian bank list from Paystack.
 * Falls back to the bundled list on any failure (network/rate-limit/etc).
 * Returns: [{ name, code }]
 */
export async function fetchPaystackBanks() {
  try {
    const res = await fetch(`${BASE}/bank?country=nigeria`, {
      method: 'GET',
      headers: authHeaders(),
    });
    const json = await res.json();
    if (!json.status) throw new Error(json.message || 'Bank list failed');

    // Active NGN banks → { name, code }
    const all = json.data
      .filter((b) => b.active && b.currency === 'NGN')
      .map((b) => ({ name: b.name, code: b.code }));

    // Dedupe by code, sort alpha.
    const seen = new Set();
    const unique = all.filter((b) => {
      if (seen.has(b.code)) return false;
      seen.add(b.code);
      return true;
    });
    return unique.sort((a, b) => a.name.localeCompare(b.name));
  } catch (e) {
    console.log('[paystack] bank list fetch failed, using local fallback:', e.message);
    return NIGERIAN_BANKS;
  }
}

/**
 * Resolve an account number against a bank → returns the registered account
 * holder name. Throws on failure.
 * Returns: { name: string }
 */
export async function resolveAccountName(bankCode, accountNumber) {
  const url = `${BASE}/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`;
  const res = await fetch(url, { method: 'GET', headers: authHeaders() });
  const json = await res.json();
  if (!json.status) {
    throw new Error(json.message || 'Could not verify account');
  }
  return { name: json.data.account_name };
}

/**
 * Soft wrapper around resolveAccountName that handles rate-limit responses
 * by returning a placeholder rather than throwing. Useful for dev workflows
 * where Paystack throttles aggressive testing.
 */
export async function resolveAccountNameDev(bankCode, accountNumber) {
  try {
    return await resolveAccountName(bankCode, accountNumber);
  } catch (e) {
    const msg = (e.message || '').toLowerCase();
    if (msg.includes('limit') || msg.includes('exceed') || msg.includes('too many')) {
      return { name: 'Test Account (dev mode)' };
    }
    throw e;
  }
}