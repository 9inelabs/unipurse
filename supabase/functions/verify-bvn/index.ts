// supabase/functions/verify-bvn/index.ts
//
// Edge Function that "verifies" a BVN and writes the resulting name + DOB
// into the caller's profile row.
//
// Behaviour depends on which Paystack key is configured:
//   • sk_test_... → we generate realistic mock data (Paystack blocks real
//     BVN resolution in test mode, so a live call would always fail).
//   • sk_live_... → we call Paystack's real BVN resolve endpoint.
//
// Either way the response shape is identical, so the React Native client
// doesn't need to know which mode we're in.
//
// Request:  POST { bvn: "11-digit-string" }
// Response: ALWAYS 200 with { success: true|false, ... }
//           Returning 200 even on user-error keeps the supabase-js client
//           happy — `data` is always populated and we check `data.success`.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

// ─── Mock data generator for test mode ─────────────────────────────────────
// Deterministic — same BVN always returns the same mock profile, so testing
// is repeatable. Different BVNs give different profiles.
function mockProfileForBvn(bvn: string) {
  const firstNames = [
    'Adaeze', 'Chinedu', 'Funke', 'Emeka', 'Tunde',
    'Aisha', 'Kemi', 'Yinka', 'Obi', 'Bukola',
  ];
  const lastNames = [
    'Okafor', 'Adeyemi', 'Nwosu', 'Ibrahim', 'Obi',
    'Bello', 'Eze', 'Abubakar', 'Lawal', 'Ojo',
  ];

  // Use parts of the BVN as a seed so results are deterministic
  const seed1 = parseInt(bvn.slice(-2), 10) || 0;
  const seed2 = parseInt(bvn.slice(0, 2), 10) || 0;

  return {
    first_name: firstNames[seed1 % firstNames.length],
    last_name: lastNames[seed2 % lastNames.length],
    date_of_birth: '1995-06-15', // fixed test DOB
  };
}

serve(async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // ── 1. Authenticate the caller ───────────────────────────────────────
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ success: false, error: 'Missing Authorization header' });
    }

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();
    if (userErr || !user) {
      return jsonResponse({ success: false, error: 'Not authenticated' });
    }

    // ── 2. Validate the BVN payload ──────────────────────────────────────
    const body = await req.json().catch(() => ({}));
    const bvn = (body?.bvn ?? '').toString().trim();
    if (!/^\d{11}$/.test(bvn)) {
      return jsonResponse({ success: false, error: 'Invalid BVN — must be 11 digits' });
    }

    // ── 3. Look up name + DOB (mock in test, real in live) ───────────────
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!paystackSecret) {
      return jsonResponse({
        success: false,
        error: 'Server misconfigured: PAYSTACK_SECRET_KEY missing',
      });
    }

    const isTestMode = paystackSecret.startsWith('sk_test_');
    let first_name: string;
    let last_name: string;
    let date_of_birth: string | null;

    if (isTestMode) {
      console.log('[verify-bvn] TEST MODE — returning mock data');
      const mock = mockProfileForBvn(bvn);
      first_name = mock.first_name;
      last_name = mock.last_name;
      date_of_birth = mock.date_of_birth;
    } else {
      console.log('[verify-bvn] LIVE MODE — calling Paystack');
      const psRes = await fetch(
        `https://api.paystack.co/bank/resolve_bvn/${bvn}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${paystackSecret}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const psData = await psRes.json().catch(() => ({}));

      if (!psRes.ok || !psData?.status) {
        const message =
          psData?.message ||
          `Paystack returned ${psRes.status}. Could not verify BVN.`;
        return jsonResponse({ success: false, error: message });
      }

      const { first_name: fn, last_name: ln, date_of_birth: dob } =
        psData.data ?? {};

      if (!fn || !ln) {
        return jsonResponse({
          success: false,
          error: 'Paystack response missing name fields',
        });
      }

      first_name = fn;
      last_name = ln;

      // Normalise DOB to ISO YYYY-MM-DD
      date_of_birth = null;
      if (dob) {
        const d = new Date(dob);
        if (!isNaN(d.getTime())) {
          date_of_birth = d.toISOString().split('T')[0];
        }
      }
    }

    // ── 4. Write the verified data into the user's profile ───────────────
    // Use the service-role client so the update bypasses RLS — only the
    // server can set bvn_verified=true.
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Safe fields stay on `profiles`. Only the server may set bvn_verified=true.
    const { error: updateErr } = await adminClient
      .from('profiles')
      .update({
        bvn_verified: true,
        first_name,
        last_name,
      })
      .eq('id', user.id);

    if (updateErr) {
      return jsonResponse({
        success: false,
        error: `Profile update failed: ${updateErr.message}`,
      });
    }

    // Sensitive fields (bvn, date_of_birth) go to the owner-only
    // profiles_private table. Upsert so the row is created if it doesn't exist
    // yet. The service role can write both tables.
    const { error: privateErr } = await adminClient
      .from('profiles_private')
      .upsert(
        {
          id: user.id,
          bvn,
          date_of_birth,
        },
        { onConflict: 'id' }
      );

    if (privateErr) {
      return jsonResponse({
        success: false,
        error: `Profile update failed: ${privateErr.message}`,
      });
    }

    // ── 5. Return the verified data to the client ────────────────────────
    return jsonResponse({
      success: true,
      first_name,
      last_name,
      date_of_birth,
      test_mode: isTestMode, // useful for client to know
    });
  } catch (err) {
    console.error('[verify-bvn] Unexpected error:', err);
    return jsonResponse({
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }
});