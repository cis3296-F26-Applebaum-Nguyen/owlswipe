---
sidebar_position: 3
title: School Email Sign-In
---

# School Email Sign-In

Students sign in with their `@temple.edu` email and a one-time code. There are no
passwords, and the first successful sign-in creates the account (the database trigger
then creates its profile).

## How it works

1. On `/login`, the student enters their email. The server checks the domain against
   `ALLOWED_EMAIL_DOMAINS` **before** asking Supabase to send anything, and each email
   can request at most 5 codes an hour.
2. Supabase emails a code. It expires after 10 minutes and works once.
3. The student enters the code (at most 10 tries per 10 minutes). Supabase sets the
   session cookie and the student returns to the page they came from.
4. The nav shows their email and **Log out**.

Home and the marketplace are public. Orders, Balance, Sell, and Checkout send signed-out
visitors to `/login` (see `lib/auth/routes.ts`). Signed-out visitors see a sign-in
notice instead of listings.

| Piece | File |
| --- | --- |
| Allowed domains and email checks | `lib/auth/email-domains.ts` |
| Protected pages and safe redirects | `lib/auth/routes.ts`, `lib/supabase/proxy.ts` |
| Send and check the code, sign out | `app/(auth)/login/actions.ts` |
| Login screens | `components/auth/login-form.tsx` |
| Signed-in user for pages and actions | `lib/auth/current-user.ts` |
| Rate limits and signup hook | `supabase/migrations/20261129120000_login_rules.sql` |

Because the publishable key is public, someone could call Supabase Auth directly and
skip the app's domain check. The **Before User Created** hook closes that gap: Supabase
runs `public.hook_restrict_signup_by_email_domain` before creating any account and rejects
other domains. As a second check, the app ignores sessions whose email isn't allowed.

## Setup

### Environment

Add to `.env.local`, then restart `npm run dev`:

```bash
ALLOWED_EMAIL_DOMAINS=temple.edu
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...   # the real secret key; login records attempts with it
```

To allow another domain, add it here **and** to the `public.allowed_email_domains` table.

**Testing with other emails:** `ALLOWED_EMAIL_DOMAINS=*` lets any address sign in (for
example temporary inboxes). Keep the **Before User Created** hook disabled while testing
this way, or it will still reject non-Temple signups. The app refuses to start with `*`
in production; switch back to `temple.edu` and re-enable the hook when you're done.

### Database

Apply `supabase/migrations/20261129120000_login_rules.sql` once in the SQL Editor (after
the earlier migrations), then rerun `supabase/tests/database.sql`.

### Supabase dashboard

1. **Authentication → Hooks → Add hook → Before User Created**: choose **Postgres**,
   schema `public`, function `hook_restrict_signup_by_email_domain`, and enable it.
2. **Authentication → Emails → Templates**: Supabase sends **Confirm signup** to a
   student's first sign-in and **Magic Link** after that, so put the code in **both**,
   for example
   `<p>Your OwlSwipe login code is <strong>{{ .Token }}</strong>. It expires in 10 minutes.</p>`.
3. **Authentication → Providers → Email**: keep email sign-in enabled and set the email
   OTP expiration to `600` seconds.
4. **Authentication → URL Configuration**: set the Site URL to `http://localhost:3000`
   for development.
5. **Authentication → SMTP Settings**: Supabase's built-in email sender only allows a
   few emails an hour for the whole project. For team testing, add a free SMTP provider.

### Check it

- A non-Temple address shows "Please use your school email address (@temple.edu)." and
  no email arrives.
- A Temple address receives a code; entering it signs you in and shows **Log out**.
- Visiting `/orders` while signed out redirects to `/login?next=%2Forders`, and signing
  in returns you to Orders.
- To confirm the hook, try creating a non-Temple user from **Authentication → Users →
  Add user**; it should be rejected.
