---
sidebar_position: 2
title: PostgreSQL Database Setup
---

# PostgreSQL Database Setup

OwlSwipe uses the PostgreSQL database included with Supabase. The application
already has Supabase clients in `lib/supabase`; a separate PostgreSQL server or
ORM is not needed.

The initial migration was applied to the team's Supabase project on November 27,
2026, and the database checks passed there. The setup steps below are for a fresh
project; teammates using the existing project only need to configure their local
environment.

## Create the tables

1. Open the team's development project in the Supabase dashboard. Confirm the
   project with the team before making changes.
2. Check the **Table Editor** for existing tables in the `public` schema. This
   initial migration expects the OwlSwipe tables listed below to be absent.
   If they already exist, check whether another teammate applied the migration;
   do not delete tables or rerun the initial migration over existing work.
3. Open **SQL Editor**, create a new query, and paste the entire contents of
   `supabase/migrations/20261127000000_initial_schema.sql` from the repository.
4. Run it as the default database owner (`postgres`). The file uses a transaction
   so an error will prevent a partial setup. If a transaction remains aborted,
   run `ROLLBACK;` before retrying the corrected query.
5. Refresh the Table Editor. The five tables below should appear with row level
   security enabled. Existing Auth users will also have profile rows.

Run the initial migration **once per project**. Keep future schema changes in new,
dated files under `supabase/migrations` and apply them in filename order.

### Marketplace listing model (November 29, 2026)

`supabase/migrations/20261129000000_marketplace_listing_model.sql` changes listings
and orders to match the marketplace and sell pages (see the tables below). Apply it
the same way, **once**, after the initial migration. It only runs while `listings`
and `orders` are still empty; otherwise it stops with
`This migration expects empty listings and orders tables. Nothing was changed.`
Check the **Table Editor** for a `swipe_count` column on `listings` first: if it's
there, a teammate has already applied it. Then rerun the database checks below. This
SQL Editor workflow does not automatically register files in the Supabase CLI's
migration history; reconcile that history first if the team later adopts the CLI.

### Order chat (December 4, 2026)

`supabase/migrations/20261204000000_order_chat.sql` adds a chat to each order and
the GrubHub order number and pickup name the seller sends the buyer. Apply it once,
after the login rules migration, the same way as above. If the Table Editor already
shows an `order_messages` table, a teammate has applied it. It also adds
`order_messages` to the `supabase_realtime` publication so open chats update live;
check **Database → Publications → supabase_realtime** lists it afterward. Then rerun
the database checks below.

## Tables and relationships

| Table | Stored information |
| --- | --- |
| `auth.users` (managed by Supabase) | Login email, verification, and authentication information. |
| `profiles` | One profile per Auth user, with a display name and creation time. A trigger creates it when an Auth account is added. |
| `listings` | One bundle of 1 or 2 swipes, sold whole: seller, restaurant slug, swipe count, total price, the window when the seller can place the order (`available_from`/`available_until`), and listing status. |
| `orders` | Buyer, seller, listing, the buyer's 15-minute pickup slot (`pickup_at`), what they want ordered, its budget, a snapshot of the bundle, order status, a decline reason when the seller declines, and the GrubHub order number and pickup name once the seller places the order (both or neither). |
| `order_messages` | One message in an order's chat: order, sender, text (up to 1,000 characters), and kind (`text`, or `order_details` for the seller's order number message). |
| `payments` | An account's payment history: amount, type, status, optional order, and optional provider reference. |
| `seller_ratings` | One rating per completed order, with its buyer, seller, score from 1 to 5, and optional comment. |

Users can buy and sell with the same account. Listings belong to sellers; orders
link a listing to its buyer and seller. Ratings reference that exact combination
of order, buyer, and seller so a review cannot be attached to a different seller.

All money amounts use integer cents (for example, `500` means $5.00). Timestamps
use `timestamptz`. Column names use snake_case; the existing TypeScript service
interfaces use camelCase, so service implementations should map between them.

Restaurants are stored by the slugs in `lib/restaurants.ts` (for example
`chick-fil-a`). A listing's window is at least 30 minutes long. Once a listing
sells, set its status to `sold_out`; a listing can only have one order that isn't
`declined` or `cancelled`, so a bundle can't be sold twice.

On order creation, a trigger checks that the listing is still `available` and that
the pickup slot fits inside its window, then copies the seller, restaurant, swipe
count, and total price from the listing. Those purchase details, the pickup time,
and the order text cannot be edited later, even if the listing changes. Order
status is `payment_pending`, `awaiting_seller`, `confirmed` (accepted), `declined`
(requires a `decline_reason`), `completed`, `cancelled`, or `reported`.

Payment amounts are positive; `deposit`, `purchase`, `sale`, `refund`, and
`cash_out` identify the transaction type. Status is `pending`, `succeeded`, or
`failed`. Purchase, sale, and refund entries require an order. The payment
implementation must validate the account and amount against that order.
`provider_reference` is optional and unique when supplied; use a distinct
reference for each provider operation. Do not store card numbers or security codes.

History references use restricted deletion so deleting a listing or account
cannot silently erase purchases and payments. Cancel listings using their status.
An account-deletion workflow will need to handle retained history separately.

## Access rules

Row level security is enabled on every OwlSwipe table, with explicit grants:

| Caller | Allowed access |
| --- | --- |
| Signed out (`anon`) | No access to OwlSwipe tables. |
| Signed in (`authenticated`) | Read and edit their own profile's display name; browse available listings whose window hasn't ended; read all their own listings; read orders where they are buyer or seller, and those orders' chat messages; read only their own payment history. |
| Rating author | Insert or edit a rating only for their own completed purchase. The order, buyer, and seller cannot be edited. |
| Any signed-in user | Read seller ratings, including their associated account and order IDs. This does not grant access to private order or payment details. |
| Trusted backend (`service_role`) | Write listings, orders, and payment records after validating the request. This role bypasses row level security. |

The browser cannot directly change order/payment status or listing inventory.
The existing cookie-based server client also uses the signed-in user's permissions;
running it on the server does not bypass row level security. Future privileged
server operations must use a separate service-role client and check the requesting
user before changing data. Never expose that key to the browser.

Supabase Auth owns login data; profiles do not duplicate emails, passwords, or
one-time codes. The authentication task must enforce the approved school domains
and email verification. A signed-in database role alone does not establish that
someone has an approved school email.

## Connect the application

Copy `.env.example` to `.env.local` if needed. Set
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the
values from the same Supabase project. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only.
The existing application also expects the Stripe test-mode variables described in
the README. Never commit `.env.local` or database credentials.

The app reads listings in `lib/data/listings.ts` with the signed-in user's own
session (`lib/supabase/server.ts`), so row level security decides what they see;
signed-out visitors get no listings. Creating a listing uses the admin client in
`lib/supabase/admin.ts`, which needs `SUPABASE_SERVICE_ROLE_KEY` (the project's
secret key, from **Project Settings → API Keys**). It bypasses row level security,
so the server action checks the signed-in user first and always uses their id as
the seller. Always handle the returned `error`.

## Verify the database

In the development project's SQL Editor, run the entire
`supabase/tests/database.sql` file as `postgres` after applying the migration.
It creates temporary sample users and records, switches database roles to test
access rules, and rolls everything back. A successful run ends with:

```text
Database checks passed; test data rolled back.
```

The checks cover profile creation, order snapshots, one sale per bundle, pickup
slots inside the window, decline reasons, invalid values, private records, hidden
unavailable listings, blocked client writes, and rating ownership/completion/uniqueness. If a check fails, run `ROLLBACK;` before retrying.
The script is for development, not a production project with custom signup triggers.

Alternatively, with `psql` installed and a development connection configured:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/database.sql
```

In PowerShell, use `$env:DATABASE_URL` instead of `"$DATABASE_URL"`.

## Scope of this setup

The marketplace, listing pages, checkout lookup, and sell page use the database.
The Balance page, header, home page, and checkout read the signed-in user's payment
history through `lib/data/wallet.ts`. The wallet shows available funds, pending sale
earnings, and filterable transaction history. New accounts start at zero; a failed
query shows an unavailable state instead of a false zero balance. Reads use the
user's session and row level security, with pagination to include older payments.

For the wallet ledger, succeeded deposits, sales, and wallet refunds add funds;
succeeded wallet purchases, cash-outs, and reversals subtract funds. Pending wallet purchases and cash-outs
reserve funds, pending sales count as pending earnings, and pending deposits/refunds
are not spendable. Failed entries have no effect. A payment should change status on
the same row rather than create a second entry for the same operation.

**Stripe migration:** apply `supabase/migrations/20261203000000_stripe_payments.sql`
once after all earlier migrations. After `20261204000000_order_chat.sql` is also applied,
apply `supabase/migrations/20261205000000_stripe_order_chat_bridge.sql` once so buyer
pickup confirmation recognizes structured `grubhub_order_number`/`pickup_name` details
and sellers cannot cancel `payment_pending` checkouts. Then apply
`supabase/migrations/20261214000000_capture_on_accept.sql` once, which charges the
buyer when the seller accepts and removes buyer pickup confirmation. Together they add `payment_sessions`, a `funding_source`
and operation reference on `payments`, pickup details on `orders`, and server-only
transaction functions. Direct card purchases/refunds have `funding_source = 'card'`
and never change wallet balances. Deposits, seller earnings, and payment reversals
are wallet movements. The migration preserves existing records as wallet entries.
The displayed balance is informational; future debit operations must validate funds
transactionally in the database rather than trust a browser value or this read.

Orders now come from Supabase. Checkout reserves the listing and creates the order
in one transaction. Wallet reservations serialize by buyer to prevent overspending.
Card purchases use manual capture through Stripe-hosted Checkout; deposits capture
immediately. Signed webhooks retrieve current Stripe state and apply repeatable,
transactional updates. Seller decisions are checked by the database functions
before privileged changes. Accepting an order captures its payment. Refund events reverse deposits
or earnings without crediting a wallet for a refund sent directly to a card.

Payment sessions are readable only by the payer or the order's seller, and only the
trusted backend may write them or call payment functions. The application sends no
card numbers to Supabase. All money movement is test-only; Cash out stays disabled.
See the repository README's **Stripe test payments** section for local webhook
setup, hosted settings, two-account testing, and remaining operational limitations.

## References

- [Supabase user data and profile triggers](https://supabase.com/docs/guides/auth/managing-user-data)
- [Supabase row level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
