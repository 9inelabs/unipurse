// supabase/functions/resolve-account/index.ts
//
// Resolves a Nigerian bank account number to its registered account holder
// name via Paystack. The Paystack SECRET key lives ONLY here (Deno.env), never
// in the shipped app bundle.
//
// Request:  POST { account_number: "0123456789", bank_code: "058" }
// Response: ALWAYS 200 with { account_name } on success, or { error } on
//           failure. Returning 200 even on user-error keeps the supabase-js
//           client happy — `data` is always populated, so the app checks
//           `data.account_name` / `data.error` rather than HTTP status.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

serve(async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' });
  }

  try {
    // ── 1. Validate the payload ──────────────────────────────────────────
    const body = await req.json().catch(() => ({}));
    const accountNumber = (body?.account_number ?? '').toString().trim();
    const bankCode = (body?.bank_code ?? '').toString().trim();

    if (!/^\d{10}$/.test(accountNumber)) {
      return jsonResponse({ error: 'Invalid account number — must be 10 digits.' });
    }
    if (!bankCode) {
      return jsonResponse({ error: 'Missing bank code.' });
    }

    // ── 2. Read the secret (server-side only) ────────────────────────────
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!paystackSecret) {
      return jsonResponse({
        error: 'Server misconfigured: PAYSTACK_SECRET_KEY missing.',
      });
    }

    // ── 3. Call Paystack's resolve endpoint ──────────────────────────────
    const url =
      `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(accountNumber)}` +
      `&bank_code=${encodeURIComponent(bankCode)}`;

    const psRes = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        'Content-Type': 'application/json',
      },
    });

    const psData = await psRes.json().catch(() => ({}));

    if (!psRes.ok || !psData?.status) {
      const message =
        psData?.message ||
        `Could not verify account (Paystack returned ${psRes.status}).`;
      return jsonResponse({ error: message });
    }

    const accountName = psData?.data?.account_name;
    if (!accountName) {
      return jsonResponse({ error: 'Paystack response missing account name.' });
    }

    // ── 4. Success ───────────────────────────────────────────────────────
    return jsonResponse({ account_name: accountName });
  } catch (err) {
    console.error('[resolve-account] Unexpected error:', err);
    return jsonResponse({
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }
});
