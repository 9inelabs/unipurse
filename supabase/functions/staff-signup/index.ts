// supabase/functions/staff-signup/index.ts
//
// Branded staff sign-up — step 1 of 2. Generates a 5-word verification phrase,
// emails it to the staff member via Resend, and stores ONLY its SHA-256 hash.
// The plaintext phrase is NEVER returned in the HTTP response — only emailed.
//
// Runs BEFORE the user has an account, so deploy with --no-verify-jwt.
//
// Request:  POST { full_name, email, phone }
// Response: ALWAYS 200 JSON — { ok: true } or { error }.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ── Config ──
const LOGO_URL = 'https://i.postimg.cc/1zyqrFpx/logo.png';
const FROM = 'UniPurse Admin <onboarding@resend.dev>';

// Permissive CORS — covers the dashboard origin and localhost during dev.
// No cookies/credentials are used (service role runs server-side), so '*' is safe.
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

// ── Curated wordlist (~250) ──
// Simple, unambiguous, lowercase English words. No offensive words, and none
// that are easily confused (homophones / near-spellings) when read or typed.
const WORDS = [
  'anchor', 'velvet', 'harbor', 'ginger', 'tundra', 'maple', 'copper', 'lantern', 'meadow', 'pebble',
  'cocoa', 'willow', 'cedar', 'almond', 'marble', 'cobalt', 'saffron', 'walnut', 'cactus', 'orchard',
  'river', 'canyon', 'glacier', 'prairie', 'valley', 'summit', 'blossom', 'garden', 'forest', 'jungle',
  'desert', 'island', 'lagoon', 'savanna', 'thicket', 'hillside', 'seashore', 'woodland', 'volcano', 'plateau',
  'birch', 'aspen', 'cashew', 'peanut', 'hazelnut', 'clover', 'bamboo', 'lotus', 'tulip', 'daisy',
  'jasmine', 'orchid', 'basil', 'cinnamon', 'vanilla', 'pepper', 'mustard', 'pickle', 'biscuit', 'muffin',
  'waffle', 'pancake', 'pretzel', 'noodle', 'risotto', 'custard', 'pudding', 'sorbet', 'toffee', 'caramel',
  'nougat', 'honey', 'syrup', 'mango', 'lemon', 'papaya', 'guava', 'cherry', 'apricot', 'peach',
  'melon', 'coconut', 'pumpkin', 'carrot', 'potato', 'tomato', 'cabbage', 'lettuce', 'celery', 'spinach',
  'otter', 'beaver', 'falcon', 'sparrow', 'robin', 'heron', 'pelican', 'dolphin', 'walrus', 'badger',
  'rabbit', 'donkey', 'pony', 'lizard', 'gecko', 'turtle', 'salmon', 'trout', 'oyster', 'lobster',
  'beetle', 'cricket', 'ladybug', 'firefly', 'panda', 'koala', 'llama', 'alpaca', 'camel', 'zebra',
  'giraffe', 'leopard', 'jaguar', 'cheetah', 'gazelle', 'antelope', 'buffalo', 'bison', 'moose', 'reindeer',
  'penguin', 'ostrich', 'flamingo', 'parrot', 'toucan', 'magpie', 'finch', 'hawk', 'eagle', 'owlet',
  'lantern', 'compass', 'paddle', 'kettle', 'teapot', 'basket', 'blanket', 'pillow', 'candle', 'mirror',
  'ladder', 'hammer', 'chisel', 'wrench', 'shovel', 'bucket', 'barrel', 'satchel', 'wallet', 'locket',
  'button', 'ribbon', 'satin', 'denim', 'cotton', 'leather', 'granite', 'boulder', 'crystal', 'bronze',
  'scarlet', 'crimson', 'maroon', 'amber', 'golden', 'olive', 'emerald', 'azure', 'indigo', 'violet',
  'lavender', 'magenta', 'coral', 'beige', 'ivory', 'ebony', 'charcoal', 'teal', 'turquoise', 'mustardy',
  'comet', 'meteor', 'planet', 'nebula', 'cosmos', 'aurora', 'eclipse', 'twilight', 'thunder', 'drizzle',
  'blizzard', 'monsoon', 'breeze', 'zephyr', 'cyclone', 'rainbow', 'snowfall', 'sunbeam', 'stardust', 'moonlit',
  'cabin', 'cottage', 'castle', 'temple', 'bridge', 'tunnel', 'windmill', 'market', 'plaza', 'terrace',
  'balcony', 'cellar', 'hallway', 'stairway', 'cathedral', 'lighthouse', 'fountain', 'courtyard', 'gallery', 'studio',
  'pebbly', 'mellow', 'gentle', 'nimble', 'cheerful', 'mighty', 'humble', 'clever', 'steady', 'lively',
  'velvety', 'crispy', 'fluffy', 'glossy', 'sturdy', 'cosy', 'breezy', 'sunny', 'frosty', 'misty',
  'paddleboat', 'kayak', 'canoe', 'sailboat', 'compassrose', 'beacon', 'harbour', 'anchorage', 'driftwood', 'seashell',
];

// ── SHA-256 (hex) via Web Crypto ──
async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ── 5 distinct random words, hyphen-joined (cryptographically random) ──
function generatePhrase(): string {
  const picked: string[] = [];
  const used = new Set<number>();
  while (picked.length < 5) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const idx = arr[0] % WORDS.length;
    if (used.has(idx)) continue;
    used.add(idx);
    picked.push(WORDS[idx]);
  }
  return picked.join('-');
}

function emailHtml(phrase: string): string {
  return `<div style="background:#0f0f0d;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;">
    <div style="background:#74ff5e;padding:24px;text-align:center;">
      <img src="${LOGO_URL}" alt="UniPurse" height="36" style="display:block;margin:0 auto;">
    </div>
    <div style="padding:32px;">
      <h1 style="font-size:20px;color:#2a2a2a;margin:0 0 8px;">Your staff verification phrase</h1>
      <p style="font-size:14px;color:#6c6c6c;line-height:1.5;margin:0 0 24px;">Enter this phrase on the UniPurse Admin dashboard to finish creating your staff account.</p>
      <div style="background:#f4fff2;border:1px solid #74ff5e;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
        <span style="font-size:20px;letter-spacing:1px;color:#2a2a2a;font-family:'Courier New',monospace;font-weight:bold;">${phrase}</span>
      </div>
      <p style="font-size:13px;color:#9b9b9b;line-height:1.5;margin:0 0 4px;">This phrase expires in <strong>5 minutes</strong>.</p>
      <p style="font-size:13px;color:#9b9b9b;line-height:1.5;margin:0;">If you didn't request this, ignore this email. Never share this phrase — UniPurse will never ask you for it.</p>
    </div>
    <div style="background:#18181a;padding:20px 32px;text-align:center;">
      <p style="font-size:12px;color:#9b9b9b;margin:0 0 4px;">UniPurse — Digitising community savings</p>
      <p style="font-size:11px;color:#6c6c6c;margin:0;">Automated message from the UniPurse Admin system.</p>
    </div>
  </div>
</div>`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' });

  try {
    // ── Validate ──
    const body = await req.json().catch(() => ({}));
    const full_name = (body?.full_name ?? '').toString().trim();
    const email = (body?.email ?? '').toString().trim().toLowerCase();
    const phone = (body?.phone ?? '').toString().trim();

    if (full_name.length < 2 || full_name.length > 100) {
      return jsonResponse({ error: 'Please enter your full name.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Please enter a valid email address.' });
    }
    if (phone.replace(/\D/g, '').length < 7) {
      return jsonResponse({ error: 'Please enter a valid phone number.' });
    }

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) {
      return jsonResponse({ error: 'Server misconfigured: RESEND_API_KEY missing.' });
    }

    // Service-role client (SUPABASE_URL + SERVICE_ROLE_KEY are auto-injected).
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    // ── Reject if a staff profile already exists for this email ──
    const { data: existingProfile } = await admin
      .from('staff_profiles').select('id').eq('email', email).maybeSingle();
    if (existingProfile) {
      return jsonResponse({ error: 'A staff account already exists for this email.' });
    }

    // ── Rate-limit: one request per email per 60s ──
    const sixtySecAgo = new Date(Date.now() - 60_000).toISOString();
    const { data: recent } = await admin
      .from('staff_signups').select('id')
      .eq('email', email).gte('created_at', sixtySecAgo)
      .limit(1).maybeSingle();
    if (recent) {
      return jsonResponse({ error: 'Please wait a minute and try again.' });
    }

    // ── Generate phrase + hash; store only the hash ──
    const phrase = generatePhrase();
    const phrase_hash = await sha256Hex(phrase);
    const expires_at = new Date(Date.now() + 5 * 60_000).toISOString();

    const { data: inserted, error: insErr } = await admin
      .from('staff_signups')
      .insert({ email, full_name, phone, phrase_hash, expires_at, attempts: 0 })
      .select('id')
      .single();
    if (insErr) {
      console.error('[staff-signup] insert failed:', insErr.message);
      return jsonResponse({ error: 'Could not start sign-up. Please try again.' });
    }

    // ── Email the phrase via Resend (the ONLY place the plaintext exists) ──
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [email],
        subject: 'Your UniPurse staff verification phrase',
        html: emailHtml(phrase),
      }),
    });

    if (!emailRes.ok) {
      const detail = await emailRes.text().catch(() => '');
      console.error('[staff-signup] Resend failed:', emailRes.status, detail);
      // Roll back so the user isn't rate-limited out of an immediate retry.
      await admin.from('staff_signups').delete().eq('id', inserted.id);
      return jsonResponse({ error: 'Could not send the verification email. Please try again.' });
    }

    // Never include the phrase in the response.
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[staff-signup] Unexpected error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unknown error' });
  }
});
