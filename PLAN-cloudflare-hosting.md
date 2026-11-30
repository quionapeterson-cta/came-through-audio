# PLAN — Move hosting from Lovable to Cloudflare (free) · v1

Status: **Code ready 2026-10-23; deploy config committed 2026-11-03 (`wrangler.jsonc` plus `deploy:cloudflare` and `build:vercel` scripts), so `npx wrangler deploy` now works from the repo root — see "Two hosts, one codebase" below for keeping Vercel as the backup. Founder follows the steps below in the week of Dec 7, after beta ends on Dec 3 (Lovable Pro extended one month to 2026-12-11 on 2026-11-03, so the move isn't rushed), while Lovable hosting still works as a backup.**
Source: founder, 2026-10-21, 2026-10-23 and 2026-11-03 (Lovable Pro ended Nov 11, extended one month to Dec 11 so beta isn't rushed; move scheduled the week of Dec 7; no budget after; Cloudflare is free for this size).

---

## What's already done in the code
- The app already builds as a Cloudflare Worker (`npm run build` makes `.output/`; `npx wrangler deploy` publishes it).
- The public settings (Supabase URL and publishable key, Stripe publishable keys) are in the repo's `.env` files, so Cloudflare picks them up when it builds.
- **Stripe:** set your own Stripe secret keys (below) and payments go straight to Stripe. Until you set them, they keep going through Lovable's connector, so nothing changes until you're ready.
- Daily jobs stay on cron-job.org. Once the domain points to Cloudflare, the same URLs keep working.

## What you'll need (collect these first)
| Name in Cloudflare | Where to get it |
| --- | --- |
| `SUPABASE_URL` | Supabase → Project Settings → API (Project URL) |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API keys → **Publishable key** → the `sb_publishable_…` key (safe to share; the legacy `anon` JWT is being retired) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API keys → **Secret keys** → the `sb_secret_…` key (the binding keeps this name; the legacy `service_role` JWT is being retired). **Never share it.** |
| `RESEND_API_KEY` | Resend → API Keys → Create (Sending access, camethroughaudio.com) |
| `SESSION_SECRET` | The same value as in Lovable (Cloud → Secrets) if you can see it. If not, make a new long random one (see note 1). |
| `SITE_PASSWORD` | Your pre-launch passcode for /unlock |
| `CRON_SECRET` | The same value cron-job.org sends after "Bearer ". If unknown, make a new one and update the 3 cron jobs. |
| `STRIPE_SANDBOX_SECRET_KEY` | Stripe (sandbox selected) → Developers → API keys → Secret key `sk_test_…` |
| `STRIPE_LIVE_SECRET_KEY` | Stripe (live account) → Developers → API keys → Secret key `sk_live_…` (when you go live) |
| `PAYMENTS_SANDBOX_WEBHOOK_SECRET` | Made in step 4 (`whsec_…`) |
| `PAYMENTS_LIVE_WEBHOOK_SECRET` | Made in step 4, on the live account |
| `CLOUDFLARE_ACCOUNT_ID` | Contract Generator. Cloudflare → AI → Workers AI → **Use REST API** → copy the Account ID |
| `CLOUDFLARE_AI_TOKEN` | Contract Generator. Same page → **Create a Workers AI API Token** (template has Workers AI Read + Edit) → copy it once |
| `SPOTIFY_CLIENT_ID` | Fast track (optional). Spotify dashboard → your app → Client ID |
| `SPOTIFY_CLIENT_SECRET` | Fast track (optional). Same page → **View client secret**. Server-side only |
| `MLC_API_KEY` (or `MLC_CLIENT_ID` + `MLC_CLIENT_SECRET`) | Fast track. The MLC Data Access Hub, if enrolment is approved by then. See FAST-TRACK-SETUP.md |

**Note 1, SESSION_SECRET:** it signs the pre-launch gate, company signing links and invite opt-out links. A new value means everyone types the passcode again, and company signing links already sent stop working (just click Resend on those).
**Note 2:** nothing else uses Lovable after the move. The AI draft-date scan was removed on 2026-10-23 (artists can type their draft dates as an optional note instead).

## Steps
1. **Create the Worker.** Cloudflare dashboard (free account) → Workers & Pages → Create → **Import a repository** → GitHub → `came-through-audio`.
   - Build command: `npm run build` · Deploy command: `npx wrangler deploy` · Root directory: `/`.
2. **Add the secrets.** Your Worker → Settings → **Variables and Secrets** → add each name from the table as type **Secret**. Then Deployments → **Retry / Deploy** so it builds with them.
3. **Test on the free address** Cloudflare gives you (`…workers.dev`):
   - In Supabase → Authentication → URL Configuration, add `https://<your-worker>.workers.dev/**` to Redirect URLs (so sign-in and password resets work there).
   - Open it: /unlock with the passcode, sign in, open My Catalog, open a contract.
4. **Stripe webhooks** (Stripe → Developers → Webhooks → Add endpoint), one per account:
   - Sandbox: `https://<your-worker>.workers.dev/api/public/payments/webhook?env=sandbox` · Live: `…?env=live`.
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`.
   - Copy each endpoint's **Signing secret** (`whsec_…`) into the matching `PAYMENTS_…_WEBHOOK_SECRET`, redeploy, then buy a plan with card 4242 4242 4242 4242 and check it unlocks.
5. **Move the domain.** Cloudflare → Add a site → `camethroughaudio.com` (Free plan) → change the nameservers at your domain registrar to the two Cloudflare gives you. **Before switching, check your email records** (MX, Resend's DKIM/SPF) were copied over, so email keeps working.
   - Then Worker → Settings → Domains & Routes → Add **Custom domain** `camethroughaudio.com` (and `www`).
   - Stripe webhooks: change the URLs from `workers.dev` to `https://camethroughaudio.com/api/public/payments/webhook?env=…`.
   - Supabase → Authentication → URL Configuration: Site URL `https://camethroughaudio.com`.
   - Tell Claude: email links still point to the Lovable address (`SITE_URL` in src/lib/email-layout.ts); switch it to `https://camethroughaudio.com` in the same push.
6. **Disconnect the domain in Lovable** (Project → Settings → Domains) once Cloudflare serves it. Keep the Lovable project and GitHub connection: edits there still push to GitHub, and Cloudflare deploys every push.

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
5. **CORS, or the badge PDF loses its pictures.** R2 → the bucket → Settings → **CORS Policy**: allow `GET` from
   `https://camethroughaudio.com`, plus the `…workers.dev` address while testing. The badge-reference PDF draws each
   badge onto a canvas, and a cross-origin picture without CORS cannot be read back — the row degrades to "Art coming"
   rather than failing, but it still means no badge.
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
- cron-job.org needs no change if the domain is the same.
- If something breaks, point the domain back to Lovable (before Dec 11, while Pro is still active) while we fix it.
