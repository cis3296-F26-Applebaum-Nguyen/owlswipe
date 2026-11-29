-- Rules for signing in with a school email and a one-time code.
--   * Only allowed school domains can create an account. The app checks this before
--     sending a code; this hook also enforces it inside Supabase Auth, so nobody can skip
--     the app and sign up with another address using the public key.
--   * Each email can request at most 5 codes an hour and try 10 codes per 10 minutes.
--     The app records attempts through record_auth_attempt() with the secret key.
--
-- After running this once, enable the hook: Authentication → Hooks → "Before User Created"
-- → Postgres → public.hook_restrict_signup_by_email_domain.
begin;

-- Keep in sync with ALLOWED_EMAIL_DOMAINS in the app's environment.
create table public.allowed_email_domains (
  domain text primary key check (domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$')
);
insert into public.allowed_email_domains (domain) values ('temple.edu');

alter table public.allowed_email_domains enable row level security;
revoke all on public.allowed_email_domains from public, anon, authenticated;
grant select on public.allowed_email_domains to supabase_auth_admin, service_role;
create policy allowed_email_domains_auth_read on public.allowed_email_domains
  for select to supabase_auth_admin using (true);

-- Supabase Auth calls this before creating any user. Returning {} allows the signup.
create function public.hook_restrict_signup_by_email_domain(event jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  email text := lower(trim(event -> 'user' ->> 'email'));
begin
  if email ~ '^[^@\s]+@[^@\s]+$' and exists (
    select 1 from public.allowed_email_domains allowed
    where allowed.domain = split_part(email, '@', 2)
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object('error', jsonb_build_object(
    'message', 'Please use your school email address.', 'http_code', 403));
end;
$$;

grant usage on schema public to supabase_auth_admin;
revoke execute on function public.hook_restrict_signup_by_email_domain(jsonb) from public, anon, authenticated;
grant execute on function public.hook_restrict_signup_by_email_domain(jsonb) to supabase_auth_admin;

-- One row per code request or code check, kept for a day.
create table public.auth_attempts (
  id bigint generated always as identity primary key,
  email text not null,
  kind text not null check (kind in ('send_code', 'verify_code')),
  created_at timestamptz not null default now()
);
create index auth_attempts_lookup_idx on public.auth_attempts (email, kind, created_at desc);

alter table public.auth_attempts enable row level security;
revoke all on public.auth_attempts from public, anon, authenticated;
grant all on public.auth_attempts to service_role;

-- Records an attempt and returns true, or returns false (recording nothing) if this email
-- already reached `max_attempts` of this kind within `time_window`.
create function public.record_auth_attempt(
  attempt_email text, attempt_kind text, max_attempts integer, time_window interval)
returns boolean language plpgsql set search_path = '' as $$
begin
  -- Parallel requests for the same email wait here, so they can't slip past the limit.
  perform pg_advisory_xact_lock(hashtext(attempt_kind || ':' || attempt_email));

  delete from public.auth_attempts where created_at < now() - interval '1 day';

  if (select count(*) from public.auth_attempts
      where email = attempt_email and kind = attempt_kind
        and created_at > now() - time_window) >= max_attempts then
    return false;
  end if;

  insert into public.auth_attempts (email, kind) values (attempt_email, attempt_kind);
  return true;
end;
$$;

revoke execute on function public.record_auth_attempt(text, text, integer, interval)
  from public, anon, authenticated;
grant execute on function public.record_auth_attempt(text, text, integer, interval) to service_role;

commit;
