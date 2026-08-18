// supabase/functions/send-sms-hook/index.ts
//
// Supabase Auth "Send SMS" hook — called by Supabase's auth server (not the
// app directly) whenever it needs to deliver an OTP for phone signInWithOtp
// / verifyOtp / resend. Supabase generates the OTP itself; this function's
// only job is to relay { user.phone, sms.otp } to Termii as a text message.
//
// Configure in the Supabase Dashboard: Authentication → Hooks → Send SMS
// hook → point it at this function's URL. Enabling it there generates the
// signing secret — copy it into this function's SEND_SMS_HOOK_SECRET env var.
//
// Required Edge Function secrets:
//   SEND_SMS_HOOK_SECRET  — from the dashboard, once the hook is enabled
//   TERMII_API_KEY        — from Termii dashboard
//   TERMII_SENDER_ID      — registered Termii sender ID (alphanumeric, 3-11 chars)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const hookError = (http_code: number, message: string) =>
  jsonResponse({ error: { http_code, message } }, http_code);

serve(async (req) => {
  if (req.method !== 'POST') {
    return hookError(405, 'Method not allowed');
  }

  // ── 1. Verify this really came from Supabase Auth ──────────────────────
  const hookSecret = Deno.env.get('SEND_SMS_HOOK_SECRET');
  if (!hookSecret) {
    return hookError(500, 'Server misconfigured: SEND_SMS_HOOK_SECRET missing');
  }

  const payload = await req.text();
  const headers = Object.fromEntries(req.headers);
  const base64Secret = hookSecret.replace('v1,whsec_', '');

  let user: { phone?: string };
  let sms: { otp?: string };
  try {
    const wh = new Webhook(base64Secret);
    ({ user, sms } = wh.verify(payload, headers) as {
      user: { phone?: string };
      sms: { otp?: string };
    });
  } catch (err) {
    console.error('[send-sms-hook] Signature verification failed:', err);
    return hookError(401, 'Invalid webhook signature');
  }

  const phone = (user?.phone ?? '').trim();
  const otp = (sms?.otp ?? '').trim();
  if (!phone || !/^\d{4,8}$/.test(otp)) {
    return hookError(400, 'Missing phone or otp in hook payload');
  }

  // ── 2. Relay to Termii ──────────────────────────────────────────────────
  const apiKey = Deno.env.get('TERMII_API_KEY');
  const senderId = Deno.env.get('TERMII_SENDER_ID');
  if (!apiKey || !senderId) {
    return hookError(500, 'Server misconfigured: TERMII_API_KEY/TERMII_SENDER_ID missing');
  }

  // Termii expects digits only, no leading "+" (phone arrives as E.164, e.g. "+2348012345678")
  const to = phone.replace(/^\+/, '');

  try {
    const termiiRes = await fetch('https://api.ng.termii.com/api/sms/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        to,
        from: senderId,
        sms: `Your UniPurse verification code is ${otp}. It expires shortly — don't share it with anyone.`,
        type: 'plain',
        // "dnd" is the transactional route — required for OTPs. "generic" is
        // promotional-only and Nigerian carriers will silently drop OTP
        // traffic sent through it.
        channel: 'dnd',
      }),
    });

    const termiiData = await termiiRes.json().catch(() => ({}));

    if (!termiiRes.ok || termiiData?.code !== 'ok') {
      const message = termiiData?.message || `Termii returned ${termiiRes.status}`;
      console.error('[send-sms-hook] Termii send failed:', message);
      return hookError(503, `SMS provider error: ${message}`);
    }

    // Empty 200 body is the documented success response for this hook.
    return jsonResponse({});
  } catch (err) {
    console.error('[send-sms-hook] Unexpected error calling Termii:', err);
    return hookError(500, err instanceof Error ? err.message : 'Unknown error');
  }
});
