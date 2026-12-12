# PLAN — Move hosting from Lovable to Cloudflare (free) · v1

Status: **Code ready 2026-10-23; deploy config committed 2026-11-03 (`wrangler.jsonc` plus `deploy:cloudflare` and `build:vercel` scripts), so `npx wrangler deploy` now works from the repo root — see "Two hosts, one codebase" below for keeping Vercel as the backup. Founder follows the steps below in the week of Dec 7, after beta ends on Dec 3 (Lovable Pro extended one month to 2026-12-11 on 2026-11-03, so the move isn't rushed), while Lovable hosting still works as a backup.** **Hosting state 2026-12-01: the cutover is done.** `camethroughaudio.com` and `www.camethroughaudio.com` are custom domains of the app Worker and serve this build (the Wix records are gone, MX and TXT untouched), so Lovable is a backup only. Still open, listed under "Cutover status": the two Stripe webhook URLs, the Resend webhook URL, the four cron URLs, `PAYMENTS_SANDBOX_WEBHOOK_SECRET`, and disconnecting the domain in Lovable. **Build state 2026-12-08: Cloudflare builds the site itself, and the art comes from R2.** Workers Builds watches `main` (see "After the move"), the newest build is commit `fb0b9c19` (build `b125a9bf-9054-4672-b384-e9192020570c`, built 14:15 UTC, deployed 14:16, the Worker live at 14:16:48), and the bundles that deployment serves carry `https://art.camethroughaudio.com` for the badges and the three helper Workers' own hosts, with no `…workers.dev` address left in them. **The sign-in key is in that bundle** (checked 2026-12-08): `https://camethroughaudio.com/assets/index-aPq4mGYi.js` carries the live `sb_publishable_qfJc0jgjIItQC3CdARakNQ_hb_eLkgD`, Supabase answers `GET /auth/v1/settings` with that key **200**, and no `sb_secret_…` value appears in any served file — so this push (which only touched `scripts/check-supabase-key.mjs` and this plan) could not have regressed sign-in.

Source: founder, 2026-10-21, 2026-10-23 and 2026-11-03 (Lovable Pro ended Nov 11, extended one month to Dec 11 so beta isn't rushed; move scheduled the week of Dec 7; no budget after; Cloudflare is free for this size).

**Measured again 2026-12-03, which is the state the launch steps below start from** (Cloudflare API, the live Worker's own responses, and the Supabase project; no secret value was read). The Worker was redeployed at 10:19 UTC and serves the
pre-launch build. `camethroughaudio.com` and `www.camethroughaudio.com` are both active custom domains of
`came-through-audio` and answer `200`; `/share/x/y` answers `404`; `POST /api/public/cron/task-reminders` with no token
answers **`401`, not `403`**, so the machine-caller challenge is gone and each route's own guard is what answers; an
unsigned `?env=sandbox` webhook POST answers `400 Invalid webhook signature`. **The sandbox pair is bound now:** the
Worker carries **18 secrets**, with `PAYMENTS_SANDBOX_WEBHOOK_SECRET` and `STRIPE_SANDBOX_SECRET_KEY` among them, so the
gap re-checked on 2026-12-01 is closed. Still absent are the optional ones — `SPOTIFY_CLIENT_ID`, `CLOUDFLARE_AI_TOKEN`,
`MLC_*`, `STRIPE_SANDBOX_API_KEY`, `LOVABLE_API_KEY`, `STRIPE_BILLING_*` — each degrading exactly as its row below says.
The `payments` row sat at `{"environment":"sandbox"}` from 2026-11-19 until it was set to `{"environment":"live"}` at
**14:32 UTC on 2026-12-03**, and was put back to `sandbox` at **15:00 UTC** before any real payment: the live webhook's
signing secret and the live price lookup keys cannot be confirmed from this repo, and a payment must not be the first
test of either. The site itself also stays locked (pre-launch gate plus the staging passcode) until the founder opens it.

---

## What's already done in the code
- The app already builds as a Cloudflare Worker (`npm run build` makes `.output/`; `npx wrangler deploy` publishes it).
- The public settings (Supabase URL and publishable key, Stripe publishable keys) are in the repo's `.env` files, so Cloudflare picks them up when it builds.
- **Stripe:** set your own Stripe secret keys (below) and payments go straight to Stripe. Until you set them, they keep going through Lovable's connector, so nothing changes until you're ready.
- Daily jobs stay on cron-job.org, and all four point at the app Worker (table under "Cron jobs" below) instead of the
  Lovable preview. **Done 2026-12-06:** all four jobs now post to `https://camethroughaudio.com/api/public/cron/…`; the
  `…workers.dev` copies still answer, but nothing calls them. (The domain stopped challenging machine callers on
  2026-12-01, which is what made each move a URL edit rather than a blocked switch.)

## Cutover status (measured 2026-11-30)

Read from the Cloudflare API and from the live Workers; no secret values are recorded here.

- `camethroughaudio.com` is an **active Cloudflare zone** (nameservers `jay.ns.cloudflare.com` / `angela.ns.cloudflare.com`), so the nameserver move already happened for Email Routing.
- The app Worker `came-through-audio` is deployed and serves the site at `https://came-through-audio.quionapeterson.workers.dev` (200, staging-gate cookie set). A fake `/share/x/y` card answers `404` there, as it should, rather than a challenge.
- **Both hostnames are custom domains of `came-through-audio`** (added 2026-12-01). The apex and `www` answer with this
  build (`200`, the CTA title), `/pricing` redirects to `/unlock`, a fake `/share/x/y` card answers `404`, and the payment
  and Resend webhooks and the cron route answer exactly as they do on `…workers.dev`. The three Wix `A` records and the
  `www` CNAME were deleted; every MX and TXT record stayed, so Email Routing, SPF, DKIM and DMARC are untouched.
- Worker bindings present (16 secrets + `ASSETS`, measured 2026-12-01): `CLOUDFLARE_ACCOUNT_ID`, `CRON_SECRET`,
  `INBOUND_EMAIL_SECRET`, `PAYMENTS_LIVE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `SESSION_SECRET`,
  `SITE_PASSWORD`, `SITE_URL`, `SPOTIFY_CLIENT_SECRET`, `STRIPE_LIVE_API_KEY`, `STRIPE_LIVE_SECRET_KEY`,
  `STRIPE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`.
- **`CRON_SECRET` is on the Worker as a Secret** (re-measured 2026-12-01: type `secret_text`, so the value cannot be read
  back — only cron-job.org holds it). The guard itself was measured the same day: `POST
  /api/public/cron/trial-reminders` with no token answers `401`, so a caller without the secret gets nothing.
- **The live webhook can verify a signature now; the sandbox one cannot** (superseded on 2026-12-03: both secrets were
  present on the Worker by then, so both sign — see "What the two webhooks answer" below). `PAYMENTS_LIVE_WEBHOOK_SECRET` and
  `STRIPE_LIVE_SECRET_KEY` are both bindings, so `…/api/public/payments/webhook?env=live` accepts a correctly signed
  event and calls Stripe with the account's own key. `?env=sandbox` still answers `400` to every event, because
  `PAYMENTS_SANDBOX_WEBHOOK_SECRET` (and `STRIPE_SANDBOX_SECRET_KEY`) are absent — a sandbox endpoint added in Stripe
  today records nothing until that pair is added. An unsigned or wrongly signed POST answers `400` on both.
- **The sandbox secret was added in the dashboard but never reached the script** (re-checked 2026-12-01 11:52 UTC: the
  Worker's binding list is unchanged at 16 secrets plus `ASSETS`, and the script was last modified 11:32 UTC). A dashboard
  edit becomes a Worker version only when its Deploy button is pressed, so nothing about the earlier steps needs redoing —
  saving it and deploying is the whole job, and Stripe's own "Send test event" is the check (a `200` on `?env=sandbox`).

- **Payments mode disagrees, measured 2026-12-01.** The bundle the Worker serves carries a real `pk_live_` client token,
  so the app checks out in **live** mode; `site_settings.payments` says **`sandbox`** (content
  `{"environment":"sandbox"}`, last written 2026-11-19). `checkoutEnvironmentError` refuses that pair with
  `CHECKOUT_CLOSED` before Stripe is ever called, so checkout stays shut even once the Stripe secret keys are added. The
  switch is the founder's: either the build goes back to a `pk_test_` token or the setting is set to `live`.

### Pre-launch → launch: three switches, in this order (measured 2026-12-03)

Checkout was shut until 14:32 UTC on 2026-12-03, and the environment pair was what shut it, not the pre-launch gate:
`.env.production` carries a `pk_live_` token while the database counted `sandbox`, so
`checkoutEnvironmentError("live", "sandbox")` answered `CHECKOUT_CLOSED` on the server before Stripe was called. Both sides
were on `live` for 28 minutes, and the pair shuts checkout again now that the row is back on `sandbox`. The pre-launch
block (`prelaunchCheckoutBlocked`, called from `src/lib/checkout.ts`) is browser-side only — a shop sign, not the lock.

1. **Open the site: `IS_PRELAUNCH = false`** in `src/lib/prelaunch.ts` (one constant; `LaunchBanner`, the gate and the
   checkout notice all follow it), then build and deploy. Public pages and sign-ups open, and checkout stays closed with
   the honest "nothing was charged" line because step 2 has not happened. Reversible by putting the constant back.
2. **Open sales: set `site_settings.payments` to `{"environment":"live"}`** (super admin — the row is RLS-gated to
   `has_role(auth.uid(), 'super_admin')`). After this, a completed checkout is a real charge, which is why it comes after
   step 1 is verified and not with it.
3. **Point the outside callers at the domain**: Stripe's two webhook URLs, Resend's webhook URL, then the four
   cron-job.org URLs, then disconnect the domain in Lovable. Each one keeps answering on its `…workers.dev` copy until it
   is edited, so they can move one at a time.

**Where this stands on 2026-12-03:** step 1 was deployed for about half an hour and then put back (`2ea9b63c`), because the
founder is testing everything else behind the closed door first, so step 1 is what launch day starts with. Step 2 was
flipped at 14:32 and put back at 15:00, because Stripe is not reachable from this repo, so the live endpoint's signing
secret and the live lookup keys could not be confirmed. Both are settled now and step 2 is on: the founder's Admin →
Price List check read "All 16 sold prices are right in live Stripe" at 10:56 AM Eastern, and the live destination's
signing secret was re-pasted onto the Worker at 16:33 UTC (the new secret took effect as a fresh Worker version).
`site_settings` `payments` was set to `{"environment":"live"}` at 16:38 UTC, which matches the build's `pk_live_` key, so
the checkout gate is open. What the prices and the paste cannot prove is that the Worker's copy of the secret is
byte-for-byte the one Stripe signs with: the mobile Workbench has no "Send test event", so the first live delivery is the
proof, and a `400` there means the secret has to be pasted again (Stripe retries a failed delivery rather than losing
it). Step 3 is dashboard work in Stripe, Resend, cron-job.org and Lovable, none of which the repo can reach.

### What the two webhooks answer (measured 2026-12-03)

- **The live Stripe destination now points at the domain** (edited on the destination itself, 2026-12-03 ~16:50 UTC;
  moved from `…workers.dev` off the founder's screenshot at 11:55 Eastern). Destination `we_1UhonJLidQEF950jpR8UPpAd`,
  named `Cloudflare-worker`, endpoint `https://camethroughaudio.com/api/public/payments/webhook?env=live`, API version
  `2026-07-29.dahlia`, listening to 8 events, and the destination id is unchanged — which is what keeps its signing
  secret, since only a brand-new destination hands out a fresh `whsec_`. Measured before the edit: the `…workers.dev`
  address, `camethroughaudio.com` and `www.camethroughaudio.com` each answer an unsigned POST with `400`, with no
  redirect, so the staging passcode never fronts `/api/*` and the move changes nothing about how an event arrives.
- **Both Stripe signing secrets are present on the Worker** (measured against version `94b443a3`, deployed 2026-12-03
  15:25 UTC). An unsigned POST answers `400` on `?env=live`, on `?env=sandbox` and on the default, and `verifyWebhook`
  answers `500` when a secret is missing, so a `400` is proof the variable is there. What that does not settle is whether
  either value matches its destination's `whsec_`: only a signed delivery, or setting the revealed secret on the Worker,
  can tell.
- **Every sold price resolves in live Stripe** (measured by the founder in Admin → Price List, 2026-12-03 10:56 AM
  Eastern): "All 16 sold prices are right in live Stripe. Every key exists, is active, and charges the published
  amount." That clears the price half of step 2's gate. The signing-secret match is still open, so `site_settings`
  `payments` stays `sandbox` until it is settled.
- **A missing signing secret no longer hides as a bad signature** (`0cf2d7af`). The payments webhook answers
  `500 Webhook signing secret is not configured`, naming the variable in the log only, and keeps `400` for a forged event.
  The Resend webhook already worked this way — `503 Webhook not configured` against its `401` — so it is unchanged, and
  `resend-webhook.test.ts` now pins both of its answers.

### Cron jobs (moved to the Worker, 2026-12-01)

Every cron-job.org job now posts to the app Worker; the Lovable preview is called by nothing. All four take `POST` and
the same `Authorization: Bearer <CRON_SECRET>` header, and `CRON_SECRET` is set on the Worker as type **Secret**
(2026-12-01, still bound today; 16 secrets plus `ASSETS` in all).

| cron-job.org job | Schedule | Route on the Worker |
| --- | --- | --- |
| Trial Reminders — **deleted 2026-12-01** (duplicate) | — | — |
| 5 Day Reminder: Catalog & Collaborate Trial | daily 09:00 | `https://camethroughaudio.com/api/public/cron/trial-reminders` |
| Catalog Lapses Renewal Reminders (90,60,30,7,3,1) | daily 11:00 | `https://camethroughaudio.com/api/public/cron/catalog-lapses` |
| Registration - Reminders | daily 11:00 | `https://camethroughaudio.com/api/public/cron/registration-reminders` |
| task reminders (hourly) | every 15 minutes | `https://camethroughaudio.com/api/public/cron/task-reminders` |

**Done 2026-12-06:** all four jobs post to the domain URLs in the table and nothing calls the `…workers.dev` copy any
more. Both hosts still answer the same route with the same `Authorization` header, which is what made the one-job-at-a-time
switch safe.

- **Two trial emails, one of each per trial (added 2026-12-01).** Both come from the same
  `POST /api/public/cron/trial-reminders` route, which now answers
  `{scanned, sent, lastDayScanned, lastDaySent}`:
  - *five days out* — `sendAllDueTrialReminders` emails every trialing row 1–5 Eastern calendar days from its end that
    carries no marker, then writes `paddle_customer_id = 'collab_trial_reminded'`; Resend gets
    `Idempotency-Key: trial-reminder-<subscription id>`.
  - *on the last day* — `sendAllLastDayReminders` / `sendLastDayReminderForTrial` email the rows whose
    `current_period_end` falls on **today's** Eastern date (`daysUntilEndInEasternTime`, `eastern-time.ts`'s zone), then
    write `paddle_customer_id = 'collab_trial_last_day_reminded'`, keyed `trial-last-day-<subscription id>`.
  - *a missed morning is recovered once* — `lastDayState` also accepts a last day of **yesterday** (Eastern), which
    sends the same notice worded "Your … Trial has ended" / heading "Your free trial has ended" instead of "ends
    today". Two days late is left alone: that is not a last-day notice.
  - Both notices count **Eastern** days (`fiveDayReminderDays` / `lastDayState`), so the five-day pass can never send an
    "ends in 0 days" copy and the member-triggered `sendTrialEndingReminder` can't claim the last day either (the toast it
    shows counts the same Eastern days as the email, 2026-12-01); the scans
    exclude both markers, so one morning sends one email, never two, and a retry or a second job sends nothing.
    `trialAlreadyReminded` answers "has either gone out" for that member-triggered path.
  - A trial that upgrades, pauses or ends before the last-day run leaves `trialing` and gets no last-day notice.
  - Earlier note, corrected: the old "ends in 0 days" worry was unreachable on the cron path (it only takes period ends
    still in the future), so the last-day email is a new send, not a fix to the five-day copy.

### Helper Workers on the domain (done 2026-12-06)

The three helper Workers have custom domains in the same zone (added by the founder in the dashboard), and the app's
build names them instead of `…workers.dev`:

| Worker | Custom domain | App build variable |
| --- | --- | --- |
| `cta-help-desk` | `https://help.camethroughaudio.com` | `VITE_CTA_HELP_WORKER_URL` |
| `cta-contract-generator` | `https://contract.camethroughaudio.com` | `VITE_CTA_CONTRACT_WORKER_URL` |
| `cta-tax-tables` | `https://tax.camethroughaudio.com` | `VITE_CTA_TAX_TABLES_URL` |

The values live in the repo's `.env` / `.env.production` (commit `13663c3d`), and the contract generator's
unset-variable fallback (`CONTRACT_WORKER_URL` in `src/lib/contract-generator-api.ts`) points at the domain too. No
Worker code changed: the three origin locks already accept `camethroughaudio.com` and its subdomains.

Measured 2026-12-06 against the custom domains: help answers a same-origin POST with `400` ("Send a question of up to 500
characters.") and a foreign origin with `403`; contract answers a same-origin POST with `401` ("Sign in to use the contract
generator.") and a foreign origin with `403`; tax answers `GET /tax` with `200` and the years. The `…workers.dev`
addresses still answer, so a rollback is a variable change, not a Worker redeploy. **The app has to be rebuilt** for the
new values to reach the browser, because Vite bakes `VITE_` values at build time.

### Every env var the code reads vs. this Worker's bindings (audited 2026-12-01)

Produced by scanning every `process.env[...]` and `getEnv(...)` reference under `src/`, then diffing against the Worker's
bindings (13 secrets, read from the API). Laptop-only scripts (`scripts/*.mjs`: `VERCEL_TOKEN`, `R2_ACCESS_KEY_ID`,
`SUPABASE_ACCESS_TOKEN`, …) and test-only names are excluded: they never run inside the Worker.

**Required runtime secrets**

| Name | On Worker | Read by | Without it |
| --- | --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | **yes** | auth, catalog, inbox, webhooks | nothing works |
| `SESSION_SECRET`, `SITE_PASSWORD`, `SITE_URL` | **yes** | gate, signing links, email links | gate/links break |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | **yes** | all outbound mail, Resend events | no email |
| `INBOUND_EMAIL_SECRET` | **yes** | `/api/public/email/*` | inbound mail `401`s |
| `CLOUDFLARE_ACCOUNT_ID` | **yes** | contract generator | AI matcher off |
| `SPOTIFY_CLIENT_SECRET` | **yes** | fast track | — (needs the ID too) |
| `SPOTIFY_CLIENT_ID` | **missing** | `spotifyConfigured()` | fast-track falls back to Deezer name search |
| `CRON_SECRET` | **yes — type `secret_text`, set 2026-12-01** (it had been lost earlier the same day; the value is write-only now, so nothing can read it back, including this audit) | every `/api/public/cron/*` route | no token `401`, wrong token `401` (measured 2026-12-01). The successful leg needs the value, which only cron-job.org holds — its own Test run is the check. |
| `PAYMENTS_SANDBOX_WEBHOOK_SECRET` | **yes — measured 2026-12-03** through the Worker's own secrets list (`secret_text`); it read missing on 2026-12-01 | `verifyWebhook` (`stripe.server.ts`) | every sandbox event answers `400`, so no sandbox purchase/renewal/pause/refund is recorded |
| `PAYMENTS_LIVE_WEBHOOK_SECRET` | **yes — `secret_text`, re-set 2026-12-03** from the value Stripe shows for the `Cloudflare-worker` destination | `verifyWebhook` | live events would answer `400` |
| `STRIPE_SANDBOX_SECRET_KEY` (`sk_test_…`) | **missing** | `directSecretKey` | sandbox Stripe calls route through Lovable's gateway |
| `STRIPE_LIVE_SECRET_KEY` (`sk_live_…`) | **yes — set 2026-12-01** | `directSecretKey` | live Stripe calls route through Lovable's gateway |
| `STRIPE_LIVE_API_KEY` | **yes** | `getConnectionApiKey("live")` | only the gateway path uses it |
| `STRIPE_SANDBOX_API_KEY` | **missing** | `getConnectionApiKey("sandbox")` | the gateway path for sandbox |
| `LOVABLE_API_KEY` | **missing** | `createStripeClient` gateway fallback | nothing on the live path any more: `STRIPE_LIVE_SECRET_KEY` is set, so live Stripe calls go direct. Sandbox still needs `STRIPE_SANDBOX_SECRET_KEY` (or this key), or a sandbox checkout falls back to the gateway |
| `CLOUDFLARE_AI_TOKEN` | **missing** | `contract-generator.functions.ts` | matcher degrades to keyword ranking: no draft, no $3.99 contract |
| `STRIPE_BILLING_SANDBOX_SECRET_KEY`, `STRIPE_BILLING_LIVE_SECRET_KEY` | **missing** | `createBillingStripeClient` | optional: the billing console falls back to the account key |
| `MLC_API_KEY` (or `MLC_CLIENT_ID` + `MLC_CLIENT_SECRET`) | **missing** | `composition.server.ts` | optional: the registration check stays inert and says so in the UI |
| `MLC_API_BASE` | **missing** | `composition.server.ts` | optional: defaults to `https://public-api.themlc.com` |

**Misnamed or dead**

- `STRIPE_SECRET_KEY` is set on the Worker but **no code reads it** — it is the Lovable-era name and is what makes "the Stripe keys are in" look true while the read names are absent. The names the code actually reads are `STRIPE_SANDBOX_SECRET_KEY` / `STRIPE_LIVE_SECRET_KEY` (and `STRIPE_LIVE_API_KEY` for the gateway).
- `CameThroughAudio` is read as an email fallback in ten call sites (`mailer.ts`, `seat-handoff.server.ts`, `staff.functions.ts`, …) and is set nowhere. Harmless today: each site is `RESEND_API_KEY || CameThroughAudio`, so the first one wins; it only matters if `RESEND_API_KEY` is ever removed.
- Public Stripe key: no `VITE_STRIPE_PUBLISHABLE_KEY` is read by the app; the browser uses `VITE_PAYMENTS_CLIENT_TOKEN`, which also decides sandbox vs. live via its `pk_test_`/`pk_live_` prefix.

**Build-time (Vite) vars — Worker *build* settings, not runtime secrets**

Vite bakes these into the JavaScript, so a runtime binding does nothing for them. `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_PAYMENTS_CLIENT_TOKEN`, `VITE_CTA_HELP_WORKER_URL`,
`VITE_CTA_TAX_TABLES_URL` and `VITE_CTA_CONTRACT_WORKER_URL` come from the repo's committed `.env`/`.env.production`;
since 2026-12-06 the three `VITE_CTA_*` values name the helper Workers' own domains (`help.`, `contract.`, `tax.`).
`VITE_ART_BASE` is **not** in either file. Since 2026-12-06 it is a **build** variable on the `came-through-audio` Worker
(Settings → **Build** → Build variables and secrets), set to `https://art.camethroughaudio.com`, so the next build bakes
the R2 custom domain in and reads the badges from the bucket (see "Art on R2"); a build without it serves them from
`public/icons` instead. The same name still sits under Settings → **Variables and Secrets** as a runtime plain-text
variable with the stale value `http://camethroughaudio.com` (no `art.`, `http` not `https`). Nothing reads it — runtime
variables never reach `npm run build` — so it should be **removed**, so it stops looking like the setting that matters.

**A `VITE_` key a Lovable save rewrites fails at sign-in, not at build time** (2026-12-06): the browser's Supabase key is
`.env`'s `VITE_SUPABASE_PUBLISHABLE_KEY` and nothing else. Lovable's "Work in progress" save (`8faf0733`) put back the
pre-rotation `sb_publishable_…` while Supabase had already retired that key, so every sign-in answered
`401 Unregistered API key` — and the Worker's runtime `SUPABASE_PUBLISHABLE_KEY` carried the same dead value. The whole
check is one request: `curl -H "apikey: <the key the built bundle carries>" https://<project>.supabase.co/auth/v1/settings`
— `200` means live, `401` is exactly what the member sees. The valid key is the project's `supabase_publishable_key` row
(Supabase → Project Settings → API keys), and both the committed `.env` and the Worker's runtime variable have to carry it;
changing `.env` alone leaves server-side rendering on the dead one.

**The build checks, repairs and verifies the key now** (2026-12-08, after the same overwrite landed a second time):
Lovable's "Work in progress" save (`3ab56610`, 2026-12-07) put the retired key back in `.env`, `main` carried it, and the
deployed bundles answered sign-in with `401 Unregistered API key` for every browser.

- **The first version of the check stopped the fix from shipping, which is how it was found.** Build `c6255c5a` for
  commit `c6ae9642` ran at 04:44 UTC and failed in 29 seconds: `VITE_SUPABASE_PUBLISHABLE_KEY (.env) is live` and
  `SUPABASE_PUBLISHABLE_KEY (build environment) is RETIRED`, then `error: script "build" exited with code 1`, so
  `npx wrangler deploy` never ran and the Worker stayed on the version built from `3ab56610` (`3b66a79c`, 23:39 UTC).
  The second key is a **Cloudflare build variable** created 2026-11-30, before the rotation — it is not in the repo, no
  commit can change it, and it also feeds the Worker's runtime copy that `auth-middleware.ts` reads. The dashboard fix is
  Workers & Pages → `came-through-audio` → Settings → **Build** → Build variables and secrets, and Settings →
  **Variables and Secrets**, each `SUPABASE_PUBLISHABLE_KEY` replaced with the live key, then Retry on the failed build.
- **Cloudflare is the source of truth for build keys** (founder, 2026-12-08): the key has been rotated several times
  since the move, so the copy in Lovable's `.env` is the least trustworthy one in the system — and Lovable keeps
  rewriting it. `chooseShippedKey` in `src/lib/supabase-key.ts` resolves the bundle key in one order: Cloudflare's
  `VITE_SUPABASE_PUBLISHABLE_KEY` from Settings → **Build** first, then Cloudflare's `SUPABASE_PUBLISHABLE_KEY`, then a
  live key from the env files Vite layers (`.env`, `.env.local`, `.env.production`, `.env.production.local`), then
  `EXPECTED_PUBLISHABLE_KEY` as an offline last resort. It chooses by **liveness, not precedence**, so a stale Cloudflare
  value never blocks a deploy that has a working key in the repo, and a working Cloudflare value always beats a dead or
  different one in the repo. An unreachable project falls back the same way — an outage is not a dead key.
- **A build repairs a dead key and overrides a live one, never rewrites it** (2026-12-08): the guard runs before Vite
  and touches a tracked env file only when the key in it is retired — the one case where that copy is the thing that is
  wrong — rewriting the `VITE_SUPABASE_PUBLISHABLE_KEY` line (and a retired `SUPABASE_PUBLISHABLE_KEY` line) where it
  lives. When Cloudflare's live key differs from a live key in the file, it is written to the gitignored
  `.env.production.local` instead, which Vite reads last, so Cloudflare still wins the build and Lovable's `.env` is left
  exactly as it is; the log names which file was repaired (commit it) and which was only overridden (never commit it).
  The one absolute is Cloudflare's own `VITE_…` build variable,
  because Vite's environment beats every file: when that one is retired the build stops with the dashboard step, since
  nothing in the repo can override it. A dead Cloudflare `SUPABASE_PUBLISHABLE_KEY` only warns — the bundle never carries
  it, server-side sign-in reads the Worker's runtime copy from Settings → Variables and Secrets, and a build cannot
  change that either.
- **The emitted JavaScript is checked, not just the inputs** (2026-12-08): `node scripts/check-supabase-key.mjs
  --verify-build` runs after `vite build` and scans `dist/client/assets` (Vite 8 + Nitro's Cloudflare output),
  `.output/public/assets` and the Vercel static dir for every `sb_publishable_…` string. It fails unless the key this
  build set is in the bundle; another key beside it is tolerated (`cad93b12`), because an unused legacy variable can
  leak into Vite's env object without being the sign-in client's key. It is the last place a wrong key could hide,
  after a build variable, a mode file or a Vite config change. The rules live in `src/lib/supabase-key.ts` with their
  test.
- **A service-role copy that is the legacy JWT is warned about, never fatal** (2026-12-08): `SUPABASE_SERVICE_ROLE_KEY`
  is never in the bundle, so it cannot make a build wrong — but the legacy `service_role` JWT stops working the day
  Supabase retires legacy JWT keys, and then every server-side catalog read, webhook and sign-in check answers `401`.
  `serviceKeyKind` (`sb_secret_…` is the secret key, a three-part `eyJ…` is the legacy JWT, anything else is unknown) and
  `legacyServiceKeys` in `src/lib/supabase-key.ts`, with their test, name every copy the build can see; the pass before
  Vite prints one warning per legacy copy, naming the one place that copy lives — the build environment, or the env
  file it came from — and noting that the Worker's runtime secret, which a build cannot read, must carry the same key.
  So a warning about a gitignored `.env.local` is not a reason to change a Cloudflare setting, and a warning about the
  build environment is. `--verify-build` stays silent about it, because the built JavaScript is not where that key
  lives. The warning prints no value, and the exit code is unchanged.

### Every other secret the build and the Worker use (audited 2026-12-08)

Asked after the second `.env` overwrite: which of the other secrets could be a retired copy too? Measured from the
Supabase project's key inventory, the live Worker's answers, its telemetry and the built bundle; no secret value was
read, and nothing in the repo changed except the warning above. **The founder confirmed the two copies a read could not
reach on 2026-12-08:** Lovable's environment carries the `sb_publishable_…` key (not the retired `anon` JWT), and
Cloudflare's `SUPABASE_SERVICE_ROLE_KEY` is the project's `sb_secret_…` key.

| Secret | Where a copy lives | Verdict 2026-12-08 |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker secret, Cloudflare **build** variable, gitignored `.env.local`, and its own GitHub Actions secret (`.github/workflows/backup.yml`, backups only) | **No retired copy can exist.** The project `wkdzqbkzcspkkkttwrpf` holds exactly one secret key (`default`, `sb_secret_…`, created 2026-10-09 with the project, never rotated), so there is no old `sb_secret_…` to hold. **The Worker's secret is the current key** (founder, 2026-12-08): `SUPABASE_SERVICE_ROLE_KEY` under Settings → Variables and Secrets holds the project's `sb_secret_…` key, not the legacy JWT. It is live: `GET /api/calendar/feed?token=<48 hex zeros>` answers **404** (the query ran; `503` would mean unset or rejected), and `/beat/<slug>/cover` answers `404` too. The **legacy JWT is the outstanding copy**: `.env.local` still holds one (a quoted three-part `eyJ…` value, re-checked 2026-12-08) that answers `200` on `GET /rest/v1/` today, and it dies when Supabase turns legacy JWT keys off (they are still `enabled: true`). Its GitHub Actions twin (`backup.yml`, the storage step only) is write-only, so its kind cannot be confirmed from here. Replace both with the `sb_secret_…` key; the build warns about the `.env.local` one. |
| `STRIPE_LIVE_SECRET_KEY`, `STRIPE_LIVE_API_KEY`, `STRIPE_SANDBOX_SECRET_KEY` | Worker secrets only — **no `STRIPE_*` in any env file** | **Nothing for Lovable to overwrite, and no evidence of a dead copy.** Both webhook endpoints answer `400 Missing signature or body` (so both signing secrets are bound), the live bundle carries `pk_live_51U2…`, and Worker telemetry for 5–8 Dec held **zero `Invalid API Key` events** over ~14M rows. The founder's Admin → Price List read "All 16 sold prices are right in live Stripe" (2026-12-03). Values are write-only and no Stripe integration is connected here, so liveness cannot be re-proven from this repo: the honest check is Admin → Price List again, whose failure reads `Invalid API Key provided`. `STRIPE_SECRET_KEY` is still bound and still read by nothing ("Misnamed or dead" above). |
| `SESSION_SECRET` | Worker secret and Cloudflare **build** variable; in **no** env file | **No retired-after-rotation problem.** It is our own HMAC key, not one a provider issues and rotates, so "retired" has no meaning for it, and because no file holds it Lovable cannot rewrite it. Changing its value on purpose is the only thing that invalidates the pre-launch cookie and signing links already emailed. |
| `VITE_*` build keys (`VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_PAYMENTS_CLIENT_TOKEN`, the three `VITE_CTA_*` hosts, `VITE_ART_BASE`) | `.env` / `.env.production` and the Cloudflare build settings | The publishable key is the guarded one above. The rest are hosts or a `pk_live_` client token, checked by `--verify-build` and by the deployed bundle carrying `art.`/`help.`/`contract.`/`tax.camethroughaudio.com`. Only `VITE_` names reach Vite at all: `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET` and `STRIPE_LIVE_API_KEY` sitting under Settings → **Build** do nothing to the bundle, so a stale one of those cannot reach a visitor. |

What this leaves open: Stripe's liveness is the founder's check (the only unattended Stripe caller, the daily
`catalog-lapses` cron, had no run in the three days measured), a signature-verified delivery is what proves a webhook
secret byte-for-byte, and two legacy `service_role` copies are left before Supabase can retire legacy keys safely: the
one in `.env.local` and the write-only GitHub Actions secret `backup.yml` reads. Neither is read by the site (the
Worker's own secret is the `sb_secret_…` key), so both are swapped, not urgent; once they are, disabling the legacy
`anon` and `service_role` keys in Settings → API Keys is safe and does not sign anyone out — sessions are signed by the
JWT secret, not the anon key.

### Domain challenge (measured 2026-11-30)

- **Resolved 2026-12-01:** Bot Fight Mode is off and no path answers `cf-mitigated: challenge` any more (checked on `/`, `/pricing`, `/share/x/y`, the live webhook, the cron route and the Resend webhook). The measurement below is the history of why it had to be off.
- **The challenge was live on the domain.** Measured at 23:56 UTC on 2026-11-30: `https://camethroughaudio.com/api/public/cron/task-reminders` with a `curl` user agent and `https://camethroughaudio.com/share/x/y` with `facebookexternalhit` both answer `403` with `cf-mitigated: challenge`. On `…workers.dev` the same routes are not challenged.
- **Re-measured 2026-12-01:** both `camethroughaudio.com` and `www.camethroughaudio.com` answer `403` with
  `cf-mitigated: challenge` for a browser user agent too, and both resolve to Cloudflare's proxy addresses
  (`104.21.20.182`, `172.67.194.12`).
- Zone read for DNS, Worker routes and rulesets is refused to the current API token (`10000 Authentication error`), so the WAF rule below has to be added in the dashboard.

## What you'll need (collect these first)
| Name in Cloudflare | Where to get it |
| --- | --- |
| `SUPABASE_URL` | Supabase → Project Settings → API (Project URL) |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API keys → **Publishable key** → the `sb_publishable_…` key (safe to share; the legacy `anon` JWT is being retired) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API keys → **Secret keys** → the `sb_secret_…` key (the binding keeps this name; the legacy `service_role` JWT is being retired). **Never share it.** |
| `RESEND_API_KEY` | Resend → API Keys → Create (Sending access, camethroughaudio.com) |
| `INBOUND_EMAIL_SECRET` | **Not from a provider — you invent it.** 32 random bytes (`openssl rand -hex 32`), added as a Secret with the **same value on both** Workers: `came-through-audio` and `came-through-audio-inbox`. Cloudflare never shows a secret again after saving, so keep the value in your own password manager if either side may need to be re-set. See "Inbound mail" below. |
| `SESSION_SECRET` | The same value as in Lovable (Cloud → Secrets) if you can see it. If not, make a new long random one (see note 1). |
| `SITE_PASSWORD` | Your pre-launch passcode for /unlock |
| `CRON_SECRET` | **Set 2026-12-01 as type Secret.** The value is whatever cron-job.org sends after "Bearer " (copy it from any one of the four jobs' `Authorization` header). A wrong value `401`s all four jobs, so if one ever fails, compare the job's header with the saved Secret before changing anything. If it is lost, make a new one and update all four jobs. |
| `STRIPE_SANDBOX_SECRET_KEY` | Stripe (sandbox selected) → Developers → API keys → Secret key `sk_test_…` |
| `STRIPE_LIVE_SECRET_KEY` | Stripe (live account) → Developers → API keys → Secret key `sk_live_…` (when you go live) |
| `STRIPE_BEAT_STORE_SANDBOX_SECRET_KEY` | The Beat Store's Stripe account (sandbox) → Developers → API keys → Secret key `sk_test_…`. The Beat Store reads its own key, never the membership one: a beat sale is a direct charge on the producer's connected account |
| `STRIPE_BEAT_STORE_SECRET_KEY` | The Beat Store's Stripe account (live) → Secret key `sk_live_…`. The live name the code reads. A new key saved under `STRIPE_BEAT_STORE_LIVE_SECRET_KEY` is read first if both are set |
| `BEAT_STORE_SANDBOX_WEBHOOK_SECRET`, `BEAT_STORE_LIVE_WEBHOOK_SECRET` | The Beat Store account's two webhook endpoints (step 4), one per mode (`whsec_…`). The payments endpoint accepts them beside `PAYMENTS_…_WEBHOOK_SECRET` |
| `STRIPE_PLATFORM_ACCOUNT_ID` | The membership Stripe account's id (`acct_…`). The order ledger reads it |
| `PAYMENTS_SANDBOX_WEBHOOK_SECRET` | Made in step 4 (`whsec_…`) |
| `PAYMENTS_LIVE_WEBHOOK_SECRET` | Made in step 4, on the live account |
| `CLOUDFLARE_ACCOUNT_ID` | Contract Generator. Cloudflare → AI → Workers AI → **Use REST API** → copy the Account ID |
| `CLOUDFLARE_AI_TOKEN` | Contract Generator. Same page → **Create a Workers AI API Token** (template has Workers AI Read + Edit) → copy it once |
| `SPOTIFY_CLIENT_ID` | Fast track (optional). Spotify dashboard → your app → Client ID |
| `SPOTIFY_CLIENT_SECRET` | Fast track (optional). Same page → **View client secret**. Server-side only |
| `MLC_API_KEY` (or `MLC_CLIENT_ID` + `MLC_CLIENT_SECRET`) | Fast track. The MLC Data Access Hub, if enrolment is approved by then. See FAST-TRACK-SETUP.md |

**Note 1, SESSION_SECRET:** it signs the pre-launch gate, company signing links and invite opt-out links. A new value means everyone types the passcode again, and company signing links already sent stop working (just click Resend on those).
**Note 2:** nothing else uses Lovable after the move. The AI draft-date scan was removed on 2026-10-23 (artists can type their draft dates as an optional note instead).

## Deploy notes: set the Supabase secrets before the first deploy (2026-12-11)

**`SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_URL` must be Worker secrets before the app goes live.** The Worker's auth
check reads both from its own runtime environment (`publicKey()` in `src/integrations/supabase/auth-middleware.ts`).
Without them every signed-in page answers "Something went wrong on our end" and CTA Studio does not open. The build
writes them into `.env.production.local`, but the build cannot read the Worker's secrets, so the two places must be set
one after the other.

**What happened on 2026-12-11:** the Worker had `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL`, but not
`SUPABASE_PUBLISHABLE_KEY`. CTA Studio failed to open with only that one error line. No build step reported it, because
the build never sees it. Both secrets are set now (the publishable `sb_publishable_…` key and the project URL, the same
values as `.env.production.local`).

Before every deploy, run this and check the two names are listed:

```sh
npx wrangler secret list --name came-through-audio
```

If one is missing, add it. Wrangler reads the value from stdin, so this does not put the key in a file or in a log:

```sh
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY --name came-through-audio
npx wrangler secret put SUPABASE_URL --name came-through-audio
```

A new secret becomes a new Worker version, so the next `wrangler deploy` carries it. Never put the value of a secret in
a commit, a command line, a log or this document. A missing secret shows the member's message only; the variable name
is in the Worker log under `[Supabase] Missing server environment variable(s): …`.

## Deploy notes: a rotated sending key goes on the Worker too (2026-12-11)

**Every key in `.env.local` is only the copy this machine uses. The live site reads its own copy from the Worker.** A
new key works in a local test and still fails on the site until the same value is saved as a Worker secret. Resend was
rotated on 2026-12-11 and this step was missed for it.

**What happened:** the Worker kept the old `RESEND_API_KEY`. A reset email did arrive, so the old key was still live. The
new key was saved on the Worker on 2026-12-11 at 23:57 UTC, deployed at once (version `869eefbe`) after a test send
from this machine returned 200 (Resend id `01a2678a`) to one real address. A reset email that never arrives is the
first sign the Worker is still on an old key.

`RESEND_API_KEY` sends every email the app writes (reset, invite, receipt, split sheet, reminders). A new Resend key made
with **Sending access** cannot read `/domains` (answers 401 "restricted to only send emails"), so a 401 there does not
mean the key is bad. Test it with one real send instead:

```sh
# The key goes in from stdin, so it stays out of the shell history, the process list and this document.
node node_modules/wrangler/bin/wrangler.js secret put RESEND_API_KEY --name came-through-audio < /path/to/key-file
```

Then run one send from the app (Profile → forgot password) and check the inbox. Delete the key file after the upload.

**When any key is rotated, do all three:**
1. Put the new value in `.env.local` (or your own tool) for local work.
2. Save the same value on the Worker with `wrangler secret put <NAME> --name came-through-audio`. The names are in the
   table under "What you'll need" above; the mailbox secrets and the Stripe keys all work this way.
3. Check the name is listed with `wrangler secret list --name came-through-audio`. `secret put` uploads a new version
   and puts it live at once (`wrangler deployments list --name came-through-audio` shows it at 100%), so no deploy is
   needed for a secret alone. Then send one real email from the live site and check the inbox.

Cloudflare never shows a secret value again after it is saved, so keep each rotated value in your own password manager.

## Steps
1. **Create the Worker.** Cloudflare dashboard (free account) → Workers & Pages → Create → **Import a repository** → GitHub → `came-through-audio`.
   - Build command: `npm run build` · Deploy command: `npx wrangler deploy` · Root directory: `/`.
2. **Add the secrets.** Your Worker → Settings → **Variables and Secrets** → add each name from the table as type **Secret**. Then Deployments → **Retry / Deploy** so it builds with them.
3. **Test on the free address** Cloudflare gives you (`…workers.dev`):
   - In Supabase → Authentication → URL Configuration, add `https://<your-worker>.workers.dev/**` to Redirect URLs (so sign-in and password resets work there).
   - Open it: /unlock with the passcode, sign in, open My Catalog, open a contract.
4. **Stripe webhooks** (Stripe → Developers → Webhooks → Add endpoint), one per account:
   - Sandbox: `https://<your-worker>.workers.dev/api/public/payments/webhook?env=sandbox` · Live: `…?env=live`.
   - **The `?env=live` tail is the easy part to lose.** With no query string the route falls back to sandbox, verifies against `PAYMENTS_SANDBOX_WEBHOOK_SECRET` and answers **400 Invalid webhook signature** to every event, so a live endpoint whose URL was trimmed looks exactly like a wrong signing secret. Read the end of the URL on the destination page, not just the host.
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded` (the route handles it, so a delayed payment method is recorded too), `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`.
   - Copy each endpoint's **Signing secret** (`whsec_…`) into the matching `PAYMENTS_…_WEBHOOK_SECRET`, redeploy, then buy a plan with card 4242 4242 4242 4242 and check it unlocks.
5. **Move the domain.** The nameservers are already moved: `camethroughaudio.com` is an active Cloudflare zone
   (`jay.ns.cloudflare.com` / `angela.ns.cloudflare.com`) and both the apex and `www` already resolve to Cloudflare's proxy,
   so no registrar step is left. **Done 2026-12-01** — both hostnames were added as custom domains after the Wix records
   were deleted, and they now serve this build. For the record, in the dashboard:
   1. **Workers & Pages** → `came-through-audio` → **Settings** → **Domains & Routes**.
   2. **Add** → **Custom domain** → `camethroughaudio.com` → **Add domain**. Cloudflare writes the DNS record into the same
      zone itself; no CNAME is typed by hand.
   3. Repeat for `www.camethroughaudio.com` — both hosts answer today, so both have to keep answering.
   4. Wait for each row to read **Active** (a minute or two while the certificate is issued; `Initializing` is normal).
   5. **The WAF skip rule has to exist first** (item 1 under "What the cutover still needs for it"): the moment a custom
      domain goes Active, that hostname is served by this Worker and every non-browser caller hits the challenge.
   6. Then the webhook URLs, `SITE_URL` and Supabase's Site URL below.
   - Stripe webhooks: change the URLs from `workers.dev` to `https://camethroughaudio.com/api/public/payments/webhook?env=…`.
   - Supabase → Authentication → URL Configuration: Site URL `https://camethroughaudio.com`, and add
     `https://camethroughaudio.com/auth/callback`, `https://www.camethroughaudio.com/auth/callback` and
     `https://came-through-audio.quionapeterson.workers.dev/auth/callback` to **Redirect URLs**. The app already returns
     a member to the origin they started from (`googleRedirectUrl`), so this allowlist is what decides which hosts can
     finish a sign-in; without an entry Supabase falls back to the Site URL. Google itself needs no new client: its
     authorized redirect URI is Supabase's `https://<project-ref>.supabase.co/auth/v1/callback`, which does not change
     with the host.
   - **Done 2026-12-01:** email, certificate and share links point at the domain — `PUBLISHED_SITE_URL` in `src/lib/email-layout.ts` is `https://camethroughaudio.com`, and `SITE_URL` is set on the Worker, so a build with neither still links to the domain.
6. **Disconnect the domain in Lovable** (Project → Settings → Domains) once Cloudflare serves it. Keep the Lovable project and GitHub connection: edits there still push to GitHub, and Cloudflare deploys every push.

## Inbound mail: the Admin Inbox chain (state 2026-12-06)

Mail to `admin@`, `contracts@`, `registrations@` and the other department boxes is received by Cloudflare's Email
Routing and handed to the `came-through-audio-inbox` Email Worker, which posts each message (and each attachment) to the
app Worker's `/api/public/email/inbound` and `/api/public/email/attachment` routes, authorised by one shared header.
Those routes store the mail in Supabase (`admin_inbox_threads` / `admin_inbox_messages`, private `admin-inbox` bucket
for files), and `info@` opens a Support ticket instead of a thread. The Gmail copies the departments read come from the
Worker's `FORWARD_TO_*` vars and are separate from the app.

**Where it stands (2026-12-06):**
- **`INBOX_URL` points at the domain:** `https://camethroughaudio.com/api/public/email/inbound` on
  `came-through-audio-inbox` (changed 2026-12-06; Cloudflare records the variable change as a new version). From
  2026-11-30 until then it was the `…workers.dev` copy, so the chain is the two Workers and Supabase with no other app
  host in it, and Lovable needs no copy of the secret. Unsigned POSTs to `/api/public/email/inbound` and
  `/api/public/email/attachment` on the domain answer `401` — not a challenge — so the WAF skip reaches both paths.
  **No mail has been stored since the change** (newest `admin_inbox_messages` row 2026-12-03), so the first message
  mailed to `admin@` from outside is the proof: send one and watch the thread appear.
- `INBOUND_EMAIL_SECRET` is set as a Secret on both Workers with one value, generated 2026-11-30. It is the only thing
  that lets a post in: unsigned and wrongly-signed posts answer `401`, and a Worker with the secret unset answers `503`
  rather than accepting mail unverified.
- **Verified end to end** on 2026-11-30 with a real message from Gmail to `admin@camethroughaudio.com`: it became thread
  `ff7923eb-919b-4fe6-a38b-30ec38e7fb5f`, stored in the admin mailbox at 23:35:46 UTC with its Gmail Message-ID. Signed
  posts to the route also answered `200`.
- The variables live in the dashboard, not the repo (`cloudflare/email-worker/wrangler.jsonc` documents them on purpose,
  because each environment has its own receiver). **After any `npx wrangler deploy -c cloudflare/email-worker/wrangler.jsonc`,
  re-check `INBOX_URL` and `INBOUND_EMAIL_SECRET` are still on the Worker.**

**What the cutover still needs for it:**
1. **A WAF skip rule, or the domain breaks the callers.** Measured 2026-11-30 and again 2026-12-01: every request to
   `camethroughaudio.com` that is not a JavaScript-capable browser gets `403` with `cf-mitigated: challenge` — including
   `/api/public/payments/webhook`, `/api/public/email/resend-webhook`, `/api/public/cron/*`, `/api/calendar/feed` and
   `/share/*`, whatever the user agent. Stripe and Resend deliveries fail and the cron jobs stop behind that page. Do this
   **before** the custom domain goes Active:
   1. Cloudflare → **Security** → **WAF** → **Custom rules** → **Create rule**.
   2. Name: `skip-machine-callers`.
   3. **Edit expression** and paste, as one line:
      ```
      (starts_with(http.request.uri.path, "/api/public/") or starts_with(http.request.uri.path, "/api/calendar/feed") or starts_with(http.request.uri.path, "/share/"))
      ```
   4. **Action: Skip**, then under "WAF components to skip" tick **All managed rules**, **All remaining custom rules**,
      **Bot Fight Mode** and **Browser Integrity Check** (labels shift slightly between dashboard versions — tick every
      skip component offered except rate limiting).
   5. **Deploy** the rule.
   6. While there, open **Security** → **Settings**: switch **Bot Fight Mode** off and make sure **I'm Under Attack Mode** is
      off. Either one re-challenges the same callers from outside the WAF, where a Skip rule does not reach.
   7. Check it with
      `curl -sS -o /dev/null -w '%{http_code}\n' -A 'curl/8.5.0' https://camethroughaudio.com/api/public/cron/task-reminders`
      — `403` still means the challenge; `401` (no token sent) or any other status means the skip took.
   Each skipped route keeps its own token or origin check, so the rule widens reach, never access. Inbound mail ran on
   `workers.dev` until 2026-12-06; now that `INBOX_URL` is on the domain, the inbound and attachment paths need the same
   skip — measured 2026-12-06, both answer `401` unsigned, so the skip reaches them.
   **Measured 2026-12-01, after `skip-machine-callers` was deployed:** all five routes below still answer `403` with
   `cf-mitigated: challenge` — with a `curl` user agent, with no user agent at all, and with a complete Chrome header
   set (`/api/public/cron/task-reminders`, `/api/public/payments/webhook`, `/api/public/email/resend-webhook`,
   `/api/calendar/feed`, `/share/<token>`, plus `/` and `/unlock`). A perfect browser header set still being challenged
   means the decision is made on the TLS/bot fingerprint, not on anything the rule's expression can reach. **Bot Fight
   Mode cannot be skipped by a custom rule at all** — it runs outside the Ruleset Engine, where `Skip` has no effect,
   so step 6 is a prerequisite, not a tidy-up: while Bot Fight Mode is on, no skip rule can free these callers. Order to
   check when the curl above still reports `403`: (a) Security → Settings → **Bot Fight Mode off**, (b) **I'm Under
   Attack Mode off**, (c) the rule's skip components actually ticked (Browser Integrity Check included), (d) the rule
   really deployed. `401`/`307`/`301` on that curl means it took.
2. **Update the webhook endpoints** once the domain serves the Worker: Stripe → the two `https://camethroughaudio.com/api/public/payments/webhook?env=…`
   URLs, Resend → Webhooks → the `…/api/public/email/resend-webhook` URL, and check Resend's **signing secret** still
   matches `RESEND_WEBHOOK_SECRET` by sending Resend's test event and watching a `pdf_email_sends` row move past "Sent".
3. **Re-test after the switch** by mailing `admin@camethroughaudio.com` from outside and confirming the thread opens. The
   domain's Email Routing rules must still name the `came-through-audio-inbox` Worker — a nameserver move does not change
   them, but the MX/DKIM/SPF records do have to survive it (step 5).

## Art on R2 (badges and clinic art) — do this alongside step 5

Badge and clinic art is served from the R2 bucket, not from the Worker: 512px web copies at the bucket root
(`icons/…`, `art/clinic/…`) and the 4K masters under `4k/icons/…`, which the app never requests. One variable decides
where the pictures come from, `VITE_ART_BASE`; with it unset the same paths load from `public/` inside the Worker, which
is why nothing breaks before this is done.

1. **Make the bucket public.** R2 → the bucket → Settings → **Public access** → R2.dev subdomain → **Allow Access**
   (type `allow`). That gives `https://pub-….r2.dev`. A private bucket answers **403** to every path, so the app would
   show no art at all — check the URL in a browser before changing any variable.
2. **Upload the copies** from your own machine, with an R2 API token (**Manage R2 API Tokens** → Object Read & Write on
   that bucket only; the keys never go in the repo or in chat):
   `rclone copy artifacts/r2-web/ r2:<bucket>/` and `rclone copy art/badges-4k/ r2:<bucket>/4k/icons/`.
   Paths must match exactly: the app asks for `/icons/<serious|playful>/<set>/<name>.webp` and `/art/clinic/<name>.svg`.
3. **Point the app at it.** Add `VITE_ART_BASE` to the Worker's **build** variables (Settings → **Build** → Variables
   and Secrets), value = the bucket address, origin only, no trailing slash. Vite bakes `VITE_` values into the
   JavaScript at build time: a runtime variable alone does nothing, and a redeploy is required either way.
4. **Give the bucket a real domain once camethroughaudio.com is on Cloudflare.** R2 → the bucket → Settings →
   **Custom Domains** → Connect Domain → `art.camethroughaudio.com` (Cloudflare writes the DNS record itself). Then set
   `VITE_ART_BASE` to `https://art.camethroughaudio.com` and redeploy. The r2.dev address is rate-limited and
   Cloudflare labels it development-only, so it is a testing address, not a launch one.
5. **CORS, or the badge PDF loses its pictures.** R2 → the bucket → Settings → **CORS Policy**: allow `GET` from the
   four origins in force — `https://camethroughaudio.com`, `https://www.camethroughaudio.com`, the Lovable preview
   `https://id-preview--a4e1ab9a-27a8-47e8-a3de-4c58fa9c2c82.lovable.app` and `https://came-through-audio.vercel.app` —
   and answer no CORS header to anything else. The badge-reference PDF draws each badge onto a canvas, and a
   cross-origin picture without CORS cannot be read back — the row degrades to "Art coming" rather than failing, but it
   still means no badge.
6. **Then check it, don't assume it.** Open Profile → Badges with the network panel visible: every badge request should
   go to the bucket host, and the browser should get 200s. If they 404, the `.webp` copies or their paths are wrong; if
   they 403, step 1 didn't take. Only after that is confirmed is it safe to stop shipping `public/icons` — for Vercel
   that means adding `/public/icons` to `.vercelignore` **anchored** (a bare `icons` also strips other paths).

## Two hosts, one codebase

Nothing is forked: the same `main` builds for both, because nitro picks the target from the environment.

| | Cloudflare (primary) | Vercel (backup) |
| --- | --- | --- |
| Build | `bun run build` (cloudflare-module preset) | `bun run build:vercel` (sets `VERCEL=1`, nitro switches to the vercel preset) |
| Output | `.output/` | `.vercel/output/` |
| Deploy | `npx wrangler deploy` (reads `wrangler.jsonc`) | Push to the branch the Vercel project watches — it deploys itself |
| Config in repo | `wrangler.jsonc`, worker name `came-through-audio` | none needed (Vercel detects `.vercel/output`) |

On Vercel the preset must stay Nitro/Other with the output directory left empty — a Vite preset would look in `dist/` and serve nothing. Set the same secret names in both dashboards.

**Only the live host should hold the Stripe webhooks.** Both hosts writing payment rows from the same events would double the subscriptions; when the backup is promoted, move the endpoints (and the Supabase redirect URLs) across, don't run both.

## After the move
- Every push to `main` deploys automatically (about 2 minutes). Lovable's Publish button no longer matters.
- **The build is Cloudflare's own** (measured 2026-12-06 through the Cloudflare API): a Workers Builds trigger on the
  `came-through-audio` Worker watches `main` in `quionapeterson-cta/came-through-audio` — root `/`, build caching on,
  build command `bun install && bun run build`, deploy command `npx wrangler deploy` — and pushes to `main` have built and
  deployed through it since 2026-11-30 (121 builds by 2026-12-06). Nothing else publishes the site.
- **A build variable is the only way a `VITE_*` value reaches a Cloudflare build.** `VITE_ART_BASE` is set there
  (Settings → Build → Build variables and secrets, `https://art.camethroughaudio.com/`), so a Cloudflare build bakes it
  in; a laptop `npx wrangler deploy` only does if the shell sets it for `npm run build`, because Vite reads it at build
  time and a runtime binding never reaches the build.
- cron-job.org needs no change if the domain is the same.
- If something breaks, point the domain back to Lovable (before Dec 11, while Pro is still active) while we fix it.

## Still open (2026-12-06)

Done and measured: the apex and `www` serve the app Worker; every email, certificate and share link uses the domain;
Resend's webhook and its sending domain; the live Stripe webhook; all four cron-job.org URLs; `INBOX_URL`; the three
helper-Worker domains and the app's build variables for them. Supabase's Site URL and redirect allowlist were written
through the management API on 2026-12-06 (the write reported success, but its config read truncates before those fields,
so a glance at Authentication → URL Configuration is still worthwhile).

- **Built and deployed, measured 2026-12-06**: the rebuild that bakes in the new `VITE_CTA_*` values (`.env.production`
  changed in `13663c3d`) and `VITE_ART_BASE` is live. The bundle `camethroughaudio.com` serves carries
  `art.camethroughaudio.com`, `help.camethroughaudio.com`, `contract.camethroughaudio.com` and
  `tax.camethroughaudio.com` twice each, and `workers.dev` not at all; the Worker answers `404` for
  `/icons/playful/bedazzled_cta.png`, so the local badge copies are out of the artifact. A build of the same tree with
  `VITE_ART_BASE` set prints `[art] dropped .output/public/icons, .output/public/journal stickers from the build`.
- **First inbound mail since 2026-12-06**: mail `admin@camethroughaudio.com` from outside and watch the Admin Inbox
  thread appear (the newest stored message is still 2026-12-03).
- **Stripe sandbox webhook URL**, if that endpoint stays:
  `https://camethroughaudio.com/api/public/payments/webhook?env=sandbox`.
- **Lovable**: Project → Settings → Domains → disconnect `camethroughaudio.com`.
- **Launch**: `IS_PRELAUNCH = false` in `src/lib/prelaunch.ts`, then build and deploy (step 1 of the three switches).
- **Art on R2**: `art.camethroughaudio.com` is connected to the `came-through-audio-badges` bucket and `VITE_ART_BASE` is
  a **build** variable on the Worker (`https://art.camethroughaudio.com`). The rebuild landed on 2026-12-06 at 21:49 UTC:
  the deployed bundles carry the art host, `public/icons` and `public/journal stickers` are pruned out of the Worker, and
  the pictures load from `art.camethroughaudio.com`. The bucket's CORS policy names the four origins —
  `https://camethroughaudio.com`, `https://www.camethroughaudio.com`, the Lovable preview
  `https://id-preview--a4e1ab9a-27a8-47e8-a3de-4c58fa9c2c82.lovable.app` and `https://came-through-audio.vercel.app` —
  and answers no CORS header to any other origin (all five measured 2026-12-06). The bucket serves what the app asks for
  (measured 2026-12-06 23:15 UTC): `/icons/playful/bedazzled_mic.webp` and `/icons/playful/bedazzled_note.webp` answer
  `200 image/webp`, `/art/clinic/exam.svg` `200 image/svg+xml`, and a journal sticker under `/journal stickers/` `200`,
  and an `Origin: https://camethroughaudio.com` request is answered with
  `access-control-allow-origin: https://camethroughaudio.com`. Left: removing the stale runtime copy of `VITE_ART_BASE`
  named above — a dashboard edit only, because nothing reads it.
- **cron-job.org**: the four jobs are on the domain; turn on its failure email if that is not on yet.
- `media.camethroughaudio.com` stays unbuilt — it belongs to the catalog-playback plan, not the launch.

## Deploy notes: the Beat Store's Stripe keys on the Worker (2026-12-12)

The live site reads every Stripe key from the Worker, the same way it reads `RESEND_API_KEY`. A new value in `.env.local`
serves only that machine. The Worker holds these names, and the code reads each one by name:

| Name | Who reads it | What it does |
|---|---|---|
| `STRIPE_LIVE_SECRET_KEY` | `createStripeClient("live")` | live plan, seat, add-on and expert charges, and the price check |
| `STRIPE_SANDBOX_SECRET_KEY` | `createStripeClient("sandbox")` | the same charges in tester mode |
| `STRIPE_BEAT_STORE_SECRET_KEY` (then `STRIPE_BEAT_STORE_LIVE_SECRET_KEY`) | `beatStoreSecretKey("live")` | live Beat Store pass and beat checkouts |
| `STRIPE_BEAT_STORE_SANDBOX_SECRET_KEY` | `beatStoreSecretKey("sandbox")` | the same in tester mode |
| `PAYMENTS_LIVE_WEBHOOK_SECRET`, `PAYMENTS_SANDBOX_WEBHOOK_SECRET` | `verifyWebhook` | checks the signature on membership events |
| `BEAT_STORE_LIVE_WEBHOOK_SECRET`, `BEAT_STORE_SANDBOX_WEBHOOK_SECRET` | `verifyWebhook` | checks the signature on Beat Store events |
| `STRIPE_PLATFORM_ACCOUNT_ID` | the order ledger | the membership account the ledger writes against |

**A rotated Stripe key goes on the Worker the same day, exactly like the Resend key:**
1. Put the new value in `.env.local` for local work.
2. Save it on the Worker with `wrangler secret put <NAME> --name came-through-audio`, with the value on stdin, so it stays
   out of the shell history and this document.
3. Check the name is listed with `wrangler secret list --name came-through-audio`.
4. Prove it with a read, not a guess. Admin → Price List → **Check live prices** names a key Stripe rejected, and its
   Beat Store panel reads with the Beat Store key and compares the account with the membership account.
   `Invalid API Key provided` is the first sign the Worker holds a retired key.

A Stripe key cannot be read back, and a test on a machine proves nothing about the Worker. The only proof is a check run
from the live site. **Measured 2026-12-12:** the membership price check read all 16 sold prices in live Stripe, so
`STRIPE_LIVE_SECRET_KEY` works on the Worker. The Beat Store panel was not read that day, so open it once.

**The Lifetime pass is $99.00, not $99.99 (founder, 2026-12-12).** Two places must agree:
1. `BEAT_STORE_PASSES` in `src/lib/plans.ts` reads $99.00 as of 2026-12-12.
2. The Beat Store account's price with lookup key `beat_store_lifetime` must charge **$99.00** in Stripe. `amountProblem`
   refuses a checkout whose price differs from the published one, so a price left at $99.99 fails the pass with
   `Stripe's price for beat_store_lifetime is $99.99, but the published price is $99.00`.

If the price changes again, change both in the same change, then open the Beat Store panel.

### The Beat Store's own key must read the membership account (measured 2026-12-12)

**The two keys have to be made on the same Stripe account.** The live check on 2026-12-12 at 19:59 UTC named
`acct_1UkBTVaQcahVZEIp` as the Beat Store key's account and `acct_1U2wc9LidQEF95Oj` as membership billing's. A
monthly or yearly pass bought there is a subscription the payment webhook reads with the membership key, so it could
not be recorded, and the panel refused the passes. The next step is the founder's: copy
`STRIPE_BEAT_STORE_SECRET_KEY` from the membership account (or move the account), save it on the Worker with
`wrangler secret put`, then open the panel again.

**That same check named one producer `e82a0a17-826e-4a02-b973-5db26e04ddd5` as "not connected, card payments off",
with 2 tiers on sale.** Every Buy of that producer's beats is refused with "this producer hasn't finished connecting
their payout account". `beatCheckout` in `src/lib/journal.functions.ts` needs `charges_enabled` on the producer's
account for every route, including a signed producer's, so that producer has to finish Connect setup with card
payments on. The Admin check used to ask a signed producer for a payout account only, which hid this; it now asks for
card payments on for every producer, the same as Buy (seen in the code on 2026-12-12, not yet seen on the site).
