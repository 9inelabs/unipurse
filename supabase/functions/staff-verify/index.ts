// supabase/functions/staff-verify/index.ts
//
// Branded staff sign-up — step 2 of 2. Verifies the 5-word phrase against the
// stored SHA-256 hash, then creates the auth user + a pending staff_profiles row.
//
// Runs BEFORE the user has an account, so deploy with --no-verify-jwt.
//
// Request:  POST { email, phrase }
// Response: ALWAYS 200 JSON — { ok: true } or { error }.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Canonicalise the typed phrase to the form that was hashed at sign-up:
// lowercase, hyphen-joined, no stray spaces or repeated/edge hyphens.
function normalizePhrase(input: string): string {
  return input.trim().toLowerCase().replace(/[\s-]+/g, '-').replace(/^-+|-+$/g, '');
}

// A long, complex random password (the staff member never uses it — they'll set
// up their own auth later; this just satisfies createUser).
function randomPassword(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID().replace(/-/g, '')}Aa1!`;
}

// Find an existing auth user by email (for graceful "already exists" handling).
async function findUserByEmail(admin: ReturnType<typeof createClient>, email: string) {
  // Staff base is small — a single large page covers it.
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) return null;
  return data.users.find((u) => (u.email || '').toLowerCase() === email) || null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' });

  try {
    const body = await req.json().catch(() => ({}));
    const email = (body?.email ?? '').toString().trim().toLowerCase();
    const phrase = (body?.phrase ?? '').toString();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Please enter a valid email address.' });
    }
    if (!phrase.trim()) {
      return jsonResponse({ error: 'Please enter your verification phrase.' });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    // ── Load the latest unconsumed, unexpired signup for this email ──
    const nowIso = new Date().toISOString();
    const { data: row, error: loadErr } = await admin
      .from('staff_signups')
      .select('id, phrase_hash, attempts')
      .eq('email', email)
      .is('consumed_at', null)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (loadErr || !row) {
      return jsonResponse({ error: 'expired or not found' });
    }

    // ── Count the attempt; lock out after 5 ──
    const attempts = (row.attempts ?? 0) + 1;
    await admin.from('staff_signups').update({ attempts }).eq('id', row.id);
    if (attempts > 5) {
      await admin.from('staff_signups').update({ consumed_at: new Date().toISOString() }).eq('id', row.id);
      return jsonResponse({ error: 'too many attempts' });
    }

    // ── Compare hashes ──
    const candidateHash = await sha256Hex(normalizePhrase(phrase));
    if (candidateHash !== row.phrase_hash) {
      return jsonResponse({ error: 'incorrect phrase' });
    }

    // ── Match → re-read the signup details we need for the profile ──
    const { data: full } = await admin
      .from('staff_signups')
      .select('full_name, phone')
      .eq('id', row.id)
      .maybeSingle();
    const full_name = full?.full_name ?? null;
    const phone = full?.phone ?? null;

    // ── Create the auth user (or recover an existing one) ──
    let userId: string | null = null;
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      password: randomPassword(),
    });

    if (created?.user) {
      userId = created.user.id;
    } else {
      const msg = (createErr?.message || '').toLowerCase();
      const alreadyExists = msg.includes('already') || msg.includes('registered') || msg.includes('exists');
      if (alreadyExists) {
        const existing = await findUserByEmail(admin, email);
        if (existing) userId = existing.id;
      }
      if (!userId) {
        console.error('[staff-verify] createUser failed:', createErr?.message);
        return jsonResponse({ error: 'Could not create your staff account. Please contact an admin.' });
      }
    }

    // ── Pending staff profile (upsert keeps it idempotent on retries) ──
    const { error: profErr } = await admin
      .from('staff_profiles')
      .upsert(
        { id: userId, full_name, email, phone, role: null, status: 'pending_role' },
        { onConflict: 'id' },
      );
    if (profErr) {
      console.error('[staff-verify] staff_profiles upsert failed:', profErr.message);
      return jsonResponse({ error: 'Could not finish setting up your staff account. Please try again.' });
    }

    // ── Consume the signup so the phrase can't be reused ──
    await admin.from('staff_signups').update({ consumed_at: new Date().toISOString() }).eq('id', row.id);

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[staff-verify] Unexpected error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unknown error' });
  }
});
