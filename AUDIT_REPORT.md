# UniPurse — Pre-Launch Audit Report

**Date:** 2026-06-07
**Scope:** Static review of the React Native (Expo) app + the two Edge Functions and one SQL file present in this repo. The live Supabase database (RLS, RPC bodies, secrets) **cannot be seen from the repo** — those are covered as a verification checklist in Section D, not asserted as passing.
**Method:** Files were opened and flows traced (auth, PIN, KYC, money, push). Mechanical scans run: full `git log -p` secret scan, `npm audit`, grep sweeps for writes/RPCs/console/TODO.

> **Honest bottom line:** This is **not launch-ready for a real-money product.** Three things make that unambiguous: (1) there is **no real payment rail** — contributions and payouts only write database rows, no money actually moves; (2) **KYC is mocked/unverified** (BVN returns fake data on the current test key; NIN is self-asserted); (3) **financial records can be deleted/reordered directly from the client**, protected only by RLS that has not been verified. There are also no Terms/Privacy documents. The biggest single unknown is backend RLS/RPC correctness (Section D) — until that SQL is run and reviewed, the app must be treated as insecure by default.

Severity legend: **CRITICAL** (blocks launch / money or data can be lost or stolen) · **HIGH** (must fix before launch) · **MEDIUM** (fix soon) · **LOW** (nice to have).

---

## A. COMPLETENESS — what's unfinished

### A1. No real payment rail — money never actually moves — **CRITICAL**
- **What:** "Contribute" calls the `record_contribution` RPC and "Disburse" calls `disburse_round` — both only take `p_circle_id` and write rows in the DB. There is **no card charge, bank debit, checkout, or Paystack Transfer** anywhere in the app or the repo's Edge Functions (only `verify-bvn` and `resolve-account` exist; the only other Paystack use is fetching the bank list). So contributions are "recorded" without collecting money, and payouts are "disbursed" without sending money.
- **Where:** `screens/CircleDetail.js:288` (`record_contribution`), `:326` (`disburse_round`); `supabase/functions/` (no charge/transfer function); grep for `charge|transfer|checkout|initialize_transaction` → none.
- **Fix:** Decide and implement the actual rails: collection (Paystack charge / bank debit / virtual account) for contributions and Paystack Transfers for payouts, with reconciliation. If a server-side charge/transfer function exists outside this repo, confirm it and wire it; right now nothing initiates a payment client-side.

### A2. KYC is mocked / unverified — **HIGH**
- **What:**
  - **BVN:** `verify-bvn` returns **deterministic fake names** whenever the Paystack key starts with `sk_test_` (the current key is `sk_test_…`). So BVN "verification" is fake in every current build. (`supabase/functions/verify-bvn/index.ts:102–112`.)
  - **NIN:** written straight to `profiles.nin` from the client with **no verification at all** and a "Skip" option (`screens/NinScreen.js:52–55`, `handleSkip`). Users can type any NIN.
  - **Bank:** only the account *name* is resolved; there's no proof the user owns the account.
- **Fix:** Wire a live Paystack key (Section D/E), confirm the live BVN branch works, add real NIN verification (or remove the field), and treat KYC as non-functional until then.

### A3. No Terms & Conditions / Privacy Policy — **HIGH (legal/store blocker)**
- **What:** Profile rows "Terms & conditions" and "Privacy policy" are `comingSoon` toasts; no documents or consent flow exist. For an app collecting BVN, NIN, bank details and phone numbers, this blocks both app-store review and legal compliance (NDPR).
- **Where:** `screens/Profile.js:328–331` (+ `comingSoon` stub).
- **Fix:** Add real T&C + Privacy Policy, link them, and capture consent at signup.

### A4. "Coming soon" / dead controls — **MEDIUM**
- `screens/CircleAnalytics.js:140,197` — analytics screen is a placeholder ("Analytics coming soon") + export stub.
- `screens/CircleMembersList.js:182,189` — member search and "Manage members" are `Alert` stubs.
- `screens/AddMember.js:534,543` — QR invite "coming soon".
- `screens/Profile.js`, `screens/SecuritySettings.js:25`, `screens/VerificationStatus.js:85` — biometrics, help & support, referrals, etc. are coming-soon toasts.
- **Fix:** Hide controls that aren't real for v1, or implement them. Don't ship buttons that only toast.

### A5. Hardcoded placeholder data — **MEDIUM**
- `screens/AddProfilePhoto.js:29` — `// TODO: pull from real user state later. For now, hardcoded placeholder.`
- **Fix:** Wire to real profile state.

### A6. Dead mock-data files — **LOW**
- `data/activityMockData.js`, `data/circlesMockData.js`, `data/profileMockData.js`, and the `MOCK_*`/`*_SUMMARY` exports in `data/dashboardMockData.js` are **not rendered anywhere** — only the `formatNaira`/`formatNairaK` helpers (which happen to live in `dashboardMockData.js`) are imported.
- **Fix:** Move the formatters to `lib/format.js` and delete the mock files so nobody wires test data back in by accident.

### A7. Loading/empty/error state coverage — **MEDIUM**
- List screens generally have loading (skeletons), empty, and a `try/catch`. **But many catches only `console.error` and then `setLoading(false)`**, so a network failure renders as an **empty state ("No data")** rather than an error with retry — a silent failure to the user. Examples: `screens/Circles.js:221`, `screens/NotificationsScreen.js:125`, `screens/Activity.js:172`, `lib/useDashboard.js`.
- **Fix:** Add an explicit error state + retry to the data hooks/screens; distinguish "empty" from "failed".

### A8. Debug logging left in — **LOW**
- ~56 `console.*` calls (mostly tagged `console.error`, acceptable) — e.g. `screens/circles/InviteMembersScreen.js:133` logs a full error JSON. No PII is logged (verified, see C7), but production logging should be gated behind `__DEV__` or stripped.

---

## B. FUNCTIONALITY & STABILITY

### B1. Client-side deletion of financial records — **CRITICAL (pending RLS verification)**
- **What:** The app deletes `contributions` and `payouts` **directly from the client**:
  - `screens/CircleDetail.js:348–354` — "restart cycle" deletes ALL payouts and contributions for a circle, then updates the circle, via plain `.delete()`/`.update()`.
  - `screens/RemoveMember.js:132–141` — deletes payouts/contributions/membership rows on member removal (the code comments even say it depends on a "leaders-delete policy").
- **Why it's critical:** These destructive money operations are gated **only by RLS**. If any of those policies are missing, too broad, or wrong, a user can wipe financial history (or reset a cycle to re-collect). Destructive money ops should never be a raw client `DELETE`.
- **Fix:** Replace with `SECURITY DEFINER` RPCs that check leadership/state server-side, write an audit row, and are the only path allowed to mutate those tables. Then forbid direct client `DELETE` on `contributions`/`payouts` in RLS.

### B2. Client-side payout-order mutation — **HIGH (pending RLS verification)**
- **What:** `screens/AssignPayoutOrder.js:249–257` updates `circle_members.slot_number` directly. Slot order decides **who gets paid in which round**. If RLS lets a member update their own (or others') `slot_number`, they can move themselves to be paid first.
- **Fix:** Leader-only RPC; block client `UPDATE` of `slot_number` in RLS.

### B3. PIN brute-force protection is client-side only — **MEDIUM/HIGH**
- **What:** The lockout after 3 wrong PINs lives in `AsyncStorage` (`screens/PinLoginScreen.js`) — bypassable by clearing app data/reinstalling, or by calling the `verify_pin` RPC directly. `screens/LoginScreen.js` (phone + PIN via `signInWithPassword`, line 85) has **no app-level lockout at all**. The PIN is 4 digits (10,000 combinations) and is also embedded into the Supabase Auth password (`unipurse_v1_<pin>`), so the auth password has only 4 digits of entropy.
- **Fix:** Enforce attempt-counting + lockout **server-side** inside `verify_pin` (and rely on Supabase Auth rate limits for the password path); consider a 6-digit PIN. Confirm Supabase Auth rate-limiting is enabled.

### B4. Push tap navigates to an unvalidated target — **MEDIUM**
- **What:** `lib/push.js:147–151` reads `data.screen`/`data.target_screen` and `data.params` from the notification payload and calls `navigationRef.navigate(target, params)` with no allowlist. A crafted push (anyone who obtains a device's Expo push token + the project) could deep-link into arbitrary screens with injected params.
- **Fix:** Allowlist the routes that a push may open; ignore/scrub `params` beyond known-safe keys.

### B5. `resolve-account` Edge Function has no per-user auth — **MEDIUM/HIGH**
- **What:** Unlike `verify-bvn` (which calls `getUser()`), `resolve-account` performs **no authentication** and has `Access-Control-Allow-Origin: *` (`supabase/functions/resolve-account/index.ts`). Anyone holding the public anon key (shipped in the app) can resolve arbitrary Nigerian account numbers → account-holder names (PII enumeration) and run up Paystack cost. (Whether the platform JWT gate is on for this function is a deploy setting — see Section D.)
- **Fix:** Require + verify a user session inside the function; add rate limiting.

### B6. Crash-point review — **LOW (mostly OK)**
- Network/Supabase calls are wrapped in `try/catch` throughout; native calls (push, system nav bar) are guarded; the Edge Functions return `200` with `{error}` so the client's `data`-based checks don't choke. No obvious unhandled-rejection or null-deref crash was found in the traced flows. Worth a focused pass on screens that read `route.params.*` without guards.

---

## C. SECURITY

### C2. Secrets in bundle / git — **PASS (with one footgun: C1)**
- Full `git log -p --all` scan: **no `sk_live_`, no `service_role`, no JWTs** ever committed. `.env` is gitignored and **never committed**. The Paystack secret is used **only** inside Edge Functions via `Deno.env` — **no app code references it** (verified: 0 references). `eas.json` contains only public-safe values (Supabase URL, the `sb_publishable_…` anon key, Sentry DSN). `google-services.json` is committed (normal for FCM; its key is package-restricted, low risk).

### C1. `EXPO_PUBLIC_PAYSTACK_SECRET_KEY` in `.env` — **HIGH (footgun)**
- **What:** The Paystack **secret** key is defined as `EXPO_PUBLIC_PAYSTACK_SECRET_KEY` in `.env` (`/.env:3`). The `EXPO_PUBLIC_` prefix means *any* code referencing it would be inlined into the shipped JS bundle. It's currently a **test** key, unused, and gitignored — so not leaking today — but this is a loaded gun: swap in a live key + one stray reference and it ships to every device.
- **Fix:** Delete it from `.env` entirely (the secret belongs only in the Supabase Edge Function environment). Never give a secret the `EXPO_PUBLIC_` prefix.

### C3. Session/refresh token stored unencrypted — **MEDIUM**
- **What:** `lib/supabase.js` uses `AsyncStorage` for auth persistence. The refresh token sits in plaintext app storage — readable on a rooted/compromised device, which matters for a money app.
- **Fix:** Use an `expo-secure-store`-backed storage adapter for the Supabase `auth.storage`.

### C4. PII at rest: BVN / NIN stored in plaintext — **MEDIUM/HIGH (pending RLS verification)**
- **What:** `verify-bvn` writes the raw `bvn` into `profiles.bvn`; `NinScreen` writes raw `nin` into `profiles.nin`. `useProfile` does `select('*')` (own row only — OK), but other screens read other users' profiles and **must not** select these columns.
- **Fix:** Prefer not storing the raw BVN/NIN (store a verified flag + last 4 only). Confirm RLS restricts `profiles` reads to the owner, and audit every `profiles.select(...)` of *other* users to ensure `bvn`/`nin` are never returned (see Section D).

### C5. Sentry PII hygiene — **MEDIUM**
- **What:** `App.js:16–20` sets `sendDefaultPii: false` (good) but has **no `beforeSend` scrub**. Sentry RN auto-captures fetch/XHR breadcrumbs (request URLs) and the React error boundary; request URLs can contain id/phone filters. PINs/OTPs/BVN/NIN are not logged today, but there's no guard preventing a future leak.
- **Fix:** Add a `beforeSend`/breadcrumb scrubber; disable network-breadcrumb URL capture or redact query params; never enable `captureConsoleIntegration` without scrubbing.

### C6. Server-side input validation — **MEDIUM (partly unverifiable)**
- **Good:** Money amounts are **not** client-supplied — `record_contribution`/`disburse_round` take only a circle id and derive amounts server-side. The monthly cap is enforced server-side (`MONTHLY_CAP_EXCEEDED`).
- **Unverified:** Weak-PIN + format checks are confirmed client-side and inside `reset_pin` (`supabase/reset_pin.sql`), but **`set_pin` and `change_pin` bodies aren't in the repo** — must confirm they validate format/strength server-side too (Section D). Phone/amount validation elsewhere is UI-side; ensure the RPCs re-validate.

### C7. Sensitive-data logging — **PASS**
- Scanned all `console.*`: no PINs, OTPs, tokens, BVN, NIN, bank numbers, or keys are logged. `verify-bvn` logs only "TEST/LIVE MODE", never the BVN. Keep it that way; gate logs in production.

### C8. Dependency vulnerabilities — **LOW**
- `npm audit`: **0 critical, 0 high, 16 moderate.** All moderates are in the **Expo build toolchain** (`@expo/config`/`expo-constants` chain), not runtime code. Update the Expo SDK when convenient; not a launch blocker.

---

## D. SUPABASE BACKEND — VERIFICATION CHECKLIST (run these; do not assume)

> The repo cannot see the live DB. **Everything in Sections B1, B2, C4 hinges on this.** Run the SQL below in the Supabase SQL editor and review.

### D1. List tables with RLS **disabled** (must return zero rows for your app tables)
```sql
select n.nspname as schema, c.relname as table, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relrowsecurity, c.relname;
```
Confirm RLS = true for: `profiles, circles, circle_members, contributions, payouts, notifications, push_tokens, linked_bank_accounts, broadcasts, circle_messages, circle_invites, circle_chat_reads, insurance_pool_transactions, admin_audit, app_config, pin_audit_log`.

### D2. Dump every policy for review
```sql
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, cmd;
```
**Per-table expectations (the important ones):**
- `contributions`, `payouts`: **SELECT** limited to circles the user belongs to; **INSERT/UPDATE/DELETE** *not* available to `authenticated` directly — only via `SECURITY DEFINER` RPCs. (Today the client deletes these directly — B1. If a delete policy exists for members/leaders, that is the hole.)
- `circle_members`: a member may **not** `UPDATE slot_number`; removal/reorder leader-only (B2).
- `profiles`: SELECT/UPDATE own row only; if a "view circle members' names" policy exists, confirm it exposes **only** name/photo, never `bvn`/`nin`/`phone` (C4).
- `linked_bank_accounts`, `push_tokens`, `notifications`: strictly `user_id = auth.uid()`.
- `app_config`: read-only to clients; writes admin-only. `admin_audit`, `broadcasts`, `insurance_pool_transactions`: no direct client write.

### D3. Dump RPC / function definitions and review each
```sql
select p.proname, pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer, pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'verify_pin','set_pin','change_pin','reset_pin',
    'record_contribution','disburse_round','join_circle','delete_circle',
    'delete_my_account','search_circles','get_suggested_circles',
    'has_completed_signup','mark_all_notifications_read','send_circle_reminder',
    'get_monthly_transaction_volume','unread_notification_count',
    'unread_chat_circle_count'
    /* + any admin_delete_user / broadcast-send / phone-registered-check used by the dashboard */
  )
order by p.proname;
```
**Checklist per function:**
- All use `auth.uid()` for identity — never trust a user_id argument.
- `record_contribution`: caller is a member, derives amount from the circle, prevents **double-pay** for the same round, enforces tier/monthly cap, marks status `paid`.
- `disburse_round`: **leader-only**, picks the correct recipient by slot, prevents double-disburse, and (once real rails exist) ties to an actual transfer.
- `join_circle` / cap-check / invite-accept (`CircleInvitePreview.js:121,169,187`): enforce capacity, no duplicate membership, can't join on behalf of someone else.
- `verify_pin`: bcrypt compare; **server-side attempt throttle/lockout** (B3).
- `set_pin`/`change_pin`/`reset_pin`: bcrypt (`crypt(..., gen_salt('bf'))`), server-side format + weak-PIN rejection, reject reuse of current PIN.
- `delete_my_account`: only deletes the caller's data. Any `admin_*` function: gated by an `is_admin`/role check, not reachable by normal users.
- `send_circle_reminder`: leader/member-scoped; can't spam arbitrary users.

### D4. Confirm `contributions`/`payouts` can't be deleted by a normal client
```sql
-- there should be NO permissive DELETE/UPDATE/INSERT policy granting `authenticated`
-- direct write on these; expect only SELECT (scoped) + definer-RPC access.
select tablename, cmd, policyname, roles, qual, with_check
from pg_policies
where schemaname='public' and tablename in ('contributions','payouts','circle_members')
order by tablename, cmd;
```

### D5. Edge Function secrets
- Confirm these exist as **Supabase function secrets** (Project → Edge Functions → Secrets), not in the app: `PAYSTACK_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (used by `verify-bvn`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
- Confirm whether `resolve-account` (and `verify-bvn`) are deployed with JWT verification **on**; and add in-function auth to `resolve-account` regardless (B5).

---

## E. LAUNCH READINESS

- **E1 [MEDIUM]** `app.json` has a **duplicate Sentry plugin**: both `["@sentry/react-native/expo", {…}]` and a bare `"@sentry/react-native"` (`app.json:59–66`). Remove the bare entry.
- **E2 [MEDIUM]** `app.json` `userInterfaceStyle: "light"` — this can prevent `useColorScheme()` from ever returning `dark` (notably iOS), so the in-app theme's **"System" option won't follow the device**. Set to `"automatic"`.
- **E3 [HIGH]** Source-map upload: confirm `SENTRY_AUTH_TOKEN` is set as an **EAS secret** (not committed) so production stack traces are readable. (Can't verify from repo.)
- **E4 [HIGH]** Confirm the **live Paystack key** is set as a Supabase secret for production and that `verify-bvn` takes the live branch (it keys off the `sk_live_` prefix) — otherwise KYC stays mocked (A2).
- **E5 [LOW]** Version `1.0.0`; `eas.json` `appVersionSource: remote` handles auto-increment. Confirm Android `versionCode` strategy before first submit.
- **E6 [LOW]** Permissions are minimal and justified (camera, media). Icon, splash, adaptive icon, and notification icon are all configured. Sentry is initialized with `sendDefaultPii:false`.
- **E7 [INFO]** Dark mode is implemented and functional across screens; the custom tab bar renders the provided PNGs. These are in good shape.

---

## MUST FIX BEFORE LAUNCH (Critical + High)

1. **(A1, CRITICAL)** Implement real payment rails — collection for contributions and Paystack Transfers for payouts. Today no money moves.
2. **(B1, CRITICAL)** Stop deleting `contributions`/`payouts` from the client (CircleDetail restart, RemoveMember). Move to leader-gated `SECURITY DEFINER` RPCs + audit; forbid direct client writes in RLS.
3. **(D, CRITICAL until proven)** Run the RLS/RPC SQL (Section D) and confirm every table is RLS-protected to the owner and money tables are write-only via vetted RPCs. This is the single largest unknown.
4. **(A2 / E4, HIGH)** Make KYC real: live BVN verification, real NIN verification (or remove), live Paystack key as a Supabase secret.
5. **(A3, HIGH)** Add Terms & Conditions + Privacy Policy and signup consent (legal + store blocker).
6. **(B2, HIGH)** Make payout-order (`slot_number`) changes leader-only via RPC; block client updates.
7. **(C1, HIGH)** Remove the `EXPO_PUBLIC_PAYSTACK_SECRET_KEY` line from `.env`; never prefix a secret with `EXPO_PUBLIC_`.
8. **(B3, HIGH)** Add server-side PIN brute-force lockout (and confirm Supabase Auth rate limits); reconsider 4-digit PIN entropy.
9. **(B5, HIGH)** Add per-user auth + rate limiting to `resolve-account`.
10. **(C4, HIGH until proven)** Confirm BVN/NIN are never exposed to other users; prefer not storing them raw.
11. **(E3, HIGH)** Confirm `SENTRY_AUTH_TOKEN` is an EAS secret.

## NICE TO HAVE (Medium/Low)
- A4 hide/finish "coming soon" controls · A5 remove hardcoded placeholder · A6 delete dead mock-data files · A7 add real error/retry states (no silent empty-on-error) · A8 gate prod logging · B4 allowlist push navigation targets · C3 SecureStore for the session · C5 Sentry `beforeSend` scrub · C8 update Expo SDK (16 moderate audit findings) · E1 remove duplicate Sentry plugin · E2 `userInterfaceStyle: automatic` · E5 versionCode strategy.

---

## OVERALL VERDICT

**Not launch-ready.** As a UI/UX product the app is far along — flows are wired, dark mode and the tab bar are polished, error handling is mostly present. But as a **fintech handling real money and sensitive PII**, it has fundamental gaps: it doesn't actually move money, its KYC is fake, and its most dangerous operations (deleting/reordering financial records) run as raw client writes whose safety depends entirely on RLS that hasn't been verified. Treat the backend as **insecure until Section D is run and reviewed**. Priorities in order: (1) verify/lock down RLS + RPCs, (2) move all money mutations server-side, (3) implement real payment + KYC, (4) legal docs, (5) the security-hardening list. None of the CRITICAL/HIGH items should be deferred past launch.
