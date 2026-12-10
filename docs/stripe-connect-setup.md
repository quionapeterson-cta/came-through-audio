# Stripe Connect setup

Status: the app can create a producer's Express account only after the Stripe account that
holds the platform key has signed up for Connect. Until then, "Open Stripe setup" answers:

> You can only create new accounts if you've signed up for Connect, which you can do at
> https://dashboard.stripe.com/connect.

That sentence comes from Stripe. It is not a wrong key and not a missing variable.

## What the code reads

No platform id is read anywhere. A connected account is made with the platform's own secret
key (`stripe.accounts.create` in `src/lib/payouts.server.ts`), so the key in use decides
which Stripe account must finish Connect.

| Build | Environment | Key the app uses |
| --- | --- | --- |
| Carries `pk_live_…` in `VITE_PAYMENTS_CLIENT_TOKEN` | live | `STRIPE_LIVE_SECRET_KEY` |
| Anything else | sandbox | `STRIPE_SANDBOX_SECRET_KEY` |

A beat sale uses its own key (`STRIPE_BEAT_STORE_SECRET_KEY`), and it falls back to the same
secret key above.

So a Connect id or client id set on Cloudflare changes nothing here. The Stripe account that
owns the key must be enrolled in Connect, in the same mode the build sells in.

## Steps, once per mode

1. Open the Stripe dashboard for the account whose secret key is on Cloudflare.
2. Live mode: https://dashboard.stripe.com/connect — test mode: https://dashboard.stripe.com/test/connect.
3. Start the Connect signup and finish the platform profile (business name, country, the
   details Stripe asks for). Choose "Platform or marketplace" and Express accounts.
4. Wait for Stripe to accept the platform (usually minutes; Stripe emails the account owner).
5. Ask a producer to tap "Open Stripe setup" again. The Express account is made, then Stripe
   opens its own form for the bank details.
6. Return to the deals page and check the payout card says "Ready". If it still says
   unfinished, tap the check again: Stripe reviews some accounts before payouts turn on.

Test and live are separate. A test-mode platform that has finished Connect does not let a
live key create accounts, and the other way round.

## What the member sees now

When Stripe refuses for this reason, the app says bank setup is not open yet and names
dashboard.stripe.com/connect, instead of the raw Stripe sentence (`payoutError` in
`src/lib/journal.functions.ts`). The refusal is not a producer's mistake, so nothing is
recorded against their account and nothing is charged.
