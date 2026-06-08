-- ============================================================
-- reset_pin(p_new_pin text)
-- Secure, session-authenticated PIN reset for the Forgot-PIN flow.
-- Run this in the Supabase SQL editor.
--
-- The client proves phone possession via OTP (verifyOtp) before calling this,
-- which refreshes the session — so auth.uid() here is the verified user.
-- ============================================================

-- Audit log (no-op if it already exists).
create table if not exists public.pin_audit_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  event       text not null,
  created_at  timestamptz not null default now()
);

-- Enable RLS with NO policies: client keys (anon/authenticated) get zero direct
-- access. reset_pin is SECURITY DEFINER, so its inserts bypass RLS regardless.
alter table public.pin_audit_log enable row level security;

create or replace function public.reset_pin(p_new_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid  uuid := auth.uid();
  v_hash text;
begin
  -- Must be an authenticated session.
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  -- Format: exactly 4 digits (matches the app's PIN length).
  if p_new_pin !~ '^[0-9]{4}$' then
    raise exception 'INVALID_NEW_PIN_FORMAT';
  end if;

  -- Strength: reject all-same-digit, ascending/descending sequences, and
  -- common patterns. Mirrors the client rules (CreatePIN / ChangePin / ForgotPin).
  if p_new_pin ~ '^(.)\1{3}$'
     or p_new_pin = any (array[
        '0123','1234','2345','3456','4567','5678','6789',
        '9876','8765','7654','6543','5432','4321','3210',
        '2580','1357','2468','1379'
     ]) then
    raise exception 'WEAK_PIN';
  end if;

  -- Reject reuse of the current PIN (bcrypt compare against the stored hash,
  -- same scheme as verify_pin). pin_hash now lives on profiles_private.
  select pin_hash into v_hash from public.profiles_private where id = v_uid;
  if v_hash is not null and v_hash = crypt(p_new_pin, v_hash) then
    raise exception 'SAME_PIN';
  end if;

  -- Update the PIN hash with bcrypt (same scheme as verify_pin / set_pin).
  -- Upsert so the private row is created if it doesn't exist yet.
  insert into public.profiles_private (id, pin_hash)
  values (v_uid, crypt(p_new_pin, gen_salt('bf')))
  on conflict (id) do update
     set pin_hash = excluded.pin_hash;

  -- Audit log (best-effort — never block the reset on logging).
  begin
    insert into public.pin_audit_log (user_id, event) values (v_uid, 'pin_reset');
  exception when others then null;
  end;

  -- Notify the user in-app (best-effort; security-definer bypasses RLS).
  -- Assumes notifications columns: user_id, type, title, body, category.
  begin
    insert into public.notifications (user_id, type, title, body, category)
    values (
      v_uid, 'security', 'Your PIN was changed',
      'Your UniPurse PIN was just reset. If this was not you, contact support immediately.',
      'system'
    );
  exception when others then null;
  end;
end;
$$;

-- Execution: authenticated users only.
revoke all on function public.reset_pin(text) from public, anon;
grant execute on function public.reset_pin(text) to authenticated;
