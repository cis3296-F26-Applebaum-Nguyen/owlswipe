# OwlSwipe

> A student-to-student marketplace for buying and selling campus meal swipes.

## Overview

Most meal plans leave students with swipes they never use, while other students run out before the semester ends. OwlSwipe connects the two. Students with extra swipes list them for sale, and students who need a meal buy one for less than paying at the door. Sellers earn back part of what they spent on their plan, and buyers eat for less.

Prices are set by students. The swipe itself happens in person: Seller uses a meal swipe through GrubHub, then the buyer uses the information provided by the seller to pick up the order.

**Status:** In planning / early design. This README describes what we plan to build.

## Who it's for

- **Sellers:** students with more meal swipes than they'll use, who want to turn them into money instead of letting them expire.
- **Buyers:** students who are out of swipes, don't have a meal plan, or want a cheaper meal on campus.

OwlSwipe is for verified students only. Every account is tied to a school email address.

## Main features

| Feature | What it does |
|---|---|
| **School email login** | Students sign in with their school email and confirm it with a one-time code. Non-school addresses are rejected. No passwords. |
| **Marketplace** | Browse swipes for sale, filtered by location, time and price. Sellers create listings saying where, when and for how much. |
| **Buying a swipe** | Pick a listing, pay, and get matched with the seller which will create the order for the buyer. Payment is released once the buyer confirms they got in. |
| **Recent orders** | A history of swipes you've bought, sold and listed, with each one's status (e.g. waiting for buyer, completed). |
| **Balance** | Your earnings from sales, pending payouts and available funds. Cash out or add funds to buy swipes. |
| **FAQ** | Searchable help page answering common questions on school email verification (including checking spam/junk folders), GrubHub pickup steps, wallet vs. card payments, and order issues. |

## How it works

1. **List:** A seller posts their extra swipes with a GrubHub store/restaurant, available times and a price.
2. **Buy:** A buyer finds a swipe and pays from their balance or card.
3. **Order & eat:** The seller lists a meal swipe, then the buyer shows up to the store and picks up the order. The money moves to the seller's balance, and the order shows up in both users' recent orders.

## High-Level Requirements

* **Account verification:** Users must verify an approved school email address with a valid one-time code before creating listings or making purchases. The same account can be used to buy and sell swipes.

* **Creating and managing listings:** Sellers must provide the location, available date and time, number of swipes, and price per swipe. Sellers can edit or remove their available listings, but changes must not alter the details of an existing purchase.

* **Browsing the marketplace:** Buyers can view available listings and filter them by location, time, and price. Expired, canceled, and sold-out listings must no longer appear as available to purchase.

* **Reserving a swipe:** A purchase must reserve a swipe and update the listing's available quantity. The system must prevent buyers from purchasing their own listings or purchasing more swipes than a seller has available, including when multiple buyers purchase at the same time.

* **Payment handling:** Buyers can pay using their available balance or a card. A failed payment must not produce a confirmed purchase, and the seller's earnings must remain pending until the buyer confirms entry.


* **Completing an order:** Only the buyer attached to an order can confirm that they entered the store/restaurant listed on GrubHub. Confirmation must mark the order as completed for both users and credit the seller's available balance exactly once.

* **Recent orders:** Users can view their purchases, sales, and listings with their current status. The history must distinguish available listings, pending orders, completed orders, canceled orders, and reported problems.

* **Balance management:** Users can view available funds, pending earnings, and their transaction history. Adding funds must update the balance only after successful payment, and cash-out requests cannot exceed the user's available funds.

* **Cancellations and problems:** Sellers can remove unsold listings, and buyers can report incorrect order details or unsuccessful swipes. Reported orders must remain unresolved without releasing the seller's payment, and any cancellation or refund must update both the order status and affected balances.

## Basic System Requirements

* **Input validation:** Required fields must be checked before submission. Prices must be positive, swipe quantities must be positive whole numbers, and listing availability must include a valid future time.

* **Account access:** Users can manage only their own listings, orders, and balance. Private order and payment information must be restricted to the appropriate account holders.

* **Saved information:** Listings, orders, and balances must remain saved after users refresh the page, sign out, or return later.

* **Usability:** The website must work on phones and computers, with clear navigation between the marketplace, listing form, recent orders, balance pages, and FAQ pages.

* **Development payments:** Payments, deposits, and cash-outs must use test mode or simulated transactions during development.

## Local setup

### Prerequisites

- Git
- Node.js 24.15 or newer
- npm
- A Supabase project
- A Stripe account in test mode

### 1. Clone the repository

```bash
git clone https://github.com/cis3296-F26-Applebaum-Nguyen/owlswipe.git
cd owlswipe
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env.local
```

Open `.env.local` and replace the example values with credentials from your
Supabase project and Stripe test-mode account. Keep service-role and Stripe
secret keys server-only. Never commit `.env.local`.

### 4. Set up the database

Follow [PostgreSQL database setup](https://cis3296-f26-applebaum-nguyen.github.io/owlswipe/docs/database-setup) to apply
the initial Supabase migration and run the database checks. It adds profiles,
listings, orders, payment history, and seller ratings with row level security.
Use the same Supabase project configured in `.env.local`.

### 5. Start the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Stripe test payments

Apply `supabase/migrations/20261203000000_stripe_payments.sql` after the earlier
migrations, once per Supabase project (and `20261205000000_stripe_order_chat_bridge.sql`
once after `20261204000000_order_chat.sql`, then
`20261214000000_capture_on_accept.sql`). Coordinate with the team before applying it
to the shared database. This adds payment operations, card-versus-wallet accounting,
and transaction functions used by checkout and orders.

Set a real Stripe **test** secret key in `.env.local` as `STRIPE_SECRET_KEY`.
Do not put credentials in `.env.example` or commit them. Hosted Stripe Checkout
does not require a Stripe publishable key in this app.

Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), sign in with
`stripe login`, then keep this running in another terminal:

```bash
stripe listen --events checkout.session.completed,checkout.session.expired,payment_intent.amount_capturable_updated,payment_intent.succeeded,payment_intent.canceled,charge.refunded --forward-to localhost:3000/api/stripe/webhook
```

Copy the listener's `whsec_...` secret into `STRIPE_WEBHOOK_SECRET` in `.env.local`,
then restart the app (`npm.cmd run dev` in PowerShell). Keep `APP_URL` set to
`http://localhost:3000` locally. For hosting, set it to the site's HTTPS origin,
register `/api/stripe/webhook` as a test-mode Stripe webhook destination with the
same events, and use that endpoint's signing secret instead of the CLI secret.

Use Stripe's `4242 4242 4242 4242` test card, a future expiration, and any three-digit
CVC. Do not enter real card details. Live keys and live webhook events are rejected.

- **Add funds:** deposit $5–$100 through the Balance page. Funds are credited only
  after the server verifies a successful payment with Stripe.
- **Card purchase:** authorize the listing's price in Stripe Checkout. The wallet
  is not debited. Card pickups must be within four days so the hold is still valid
  when the seller accepts.
- **Wallet purchase:** reserve available wallet funds atomically. Concurrent orders
  cannot spend the same funds twice.
- **Accept an order:** when the seller accepts, the card is captured (or the wallet
  reservation finalized) and the seller's earnings become available right away. The
  seller then sends the GrubHub pickup name/order number. There is no buyer pickup
  confirmation; a buyer who misses an accepted order isn't refunded.
- **Decline/cancel:** release the card authorization or wallet reservation. Buyers
  can cancel and sellers can decline before the seller accepts. Accepted orders are
  paid and can't be cancelled in the app; use a Stripe test refund instead.
- **Refunds:** completed card payments can be refunded in the Stripe test dashboard.
  The `charge.refunded` webhook records partial/full refunds and reverses the
  corresponding wallet deposit or seller earnings. There is no in-app post-pickup
  refund approval workflow yet. A reversal can reveal a negative wallet balance if
  those funds have already been spent; new wallet purchases are then blocked.

The return page reports verified status; returning to the site alone never credits
funds. An interrupted checkout can be resumed/cancelled from Orders or from a pending
deposit in Balance. Open Stripe sessions expire after one hour and release their
listing reservations through the expiration webhook. Captures/cancellations interrupted
by a network failure retain their operation state and offer a retry action. Wallet
orders awaiting a seller do not yet have a background timeout; cancel them explicitly.
Cash-outs, automated dispute
handling, and real-money payouts are outside this test-mode integration.

`npm test` includes an isolated PostgreSQL (PGlite) suite that applies all migrations
and verifies wallet accounting, access rules, reservation, capture on acceptance, and refund
behavior without connecting to the team's database. It also tests mocked Stripe
API calls and webhook signatures. Verify the full two-account flow above against
Stripe's test environment after configuring the keys and migration.

## Tech Stack
 
| Layer | Choice | Why |
|---|---|---|
| **Frontend + API** | Next.js (App Router) + TypeScript | One codebase for pages and server logic. Works on phones and computers out of the box. |
| **Styling** | Tailwind CSS + shadcn/ui | Fast way to build a phone-friendly layout with clear navigation. |
| **Database** | PostgreSQL via Supabase | Orders and balances need real transactions and constraints. A relational database handles that well. |
| **Auth** | Supabase Auth, email one-time code | Passwordless login with a code out of the box. Sign-ups are restricted to approved school email domains. |
| **Access control** | Supabase Row Level Security | Enforces "users only see their own orders and balances" inside the database, not just in the UI. |
| **Payments** | Stripe (test mode) | Card payments and adding funds. Stripe's webhooks confirm when a payment actually succeeded. |
| **Cash-outs** | Simulated, or Stripe Connect in test mode | A "cash-out request" record is enough for the first version. |
| **Expiring listings** | Supabase scheduled jobs | Marks old listings as expired. Queries also filter them out by time. |
