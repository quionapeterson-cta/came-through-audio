# PLAN — Founder to-do list (as of 2026-10-25) · v1

Status: **Open. Your checklist from the last few days; tick items off here or tell me what's done.**

## Timeline (revised 2026-11-03)

| Date | What |
| --- | --- |
| Thu Nov 5 | **Build frozen** — last features in, then the full test list below (§6) |
| Nov 5 – 15 | Self-testing and debugging, testers invited, lawyer reads the Beta Tester Agreement |
| Mon Nov 16 – Thu Dec 3 | **Beta**, 3 weeks, Mon–Thu 12–2 PM (Thanksgiving is Thu Nov 26) |
| Week of Dec 7 | Move hosting to Cloudflare, point the domain, Stripe live (§9) |
| Thu Dec 11 | Lovable Pro lapses (extended one month on Nov 3) — **no longer load-bearing: the domain has served the Cloudflare Worker since Dec 1** |
| **Done Dec 1** | `camethroughaudio.com` and `www` serve the app Worker, Wix is cut out; Lovable is a backup only |

If Admin → Task Bank already has the pre-launch milestones, edit their dates by hand there: loading them again only adds titles that are missing, it never updates an existing one.

Everything below is built and pushed; nothing goes live until you do these. Work top to bottom.
All GitHub links need you logged in to GitHub (the repo is private). On each file, use **Copy raw file** (two squares, top right).

## 1. Start here (order)
1. Run the database updates (section 2).
2. Create the two new Stripe prices and check the settings (section 3).
3. Find your `CRON_SECRET`, then add the new hourly cron job (section 4).
4. Add the two Cloudflare AI secrets to the app Worker (section 4).
5. Push to `main` (Cloudflare deploys it), then test each feature (section 6).
6. Send me test results with the exact error text, and answer the open decisions (section 8).

## 2. Database (Supabase)
- [ ] Paste [db-check.sql](https://github.com/quionapeterson-cta/came-through-audio/blob/main/db-check.sql) into Supabase → SQL Editor → Run. It lists each file as applied or MISSING.
- [ ] Run every MISSING file, oldest first (open it, Copy raw file, paste, Run):

| Order | File | What it turns on |
| --- | --- | --- |
| 1 | [20261025090000 founding-upgrades](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025090000_e4b8c2d6-founding-upgrades.sql) | Founding 100 seats |
| 2 | [20261025100000 agency-exports](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025100000_f2a9d4c7-agency-exports.sql) | Agency export history |
| 3 | [20261025110000 site-media](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025110000_a3c7e5b9-site-media.sql) | Testimonial photo uploads |
| 4 | [20261025120000 task-priority-alerts](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025120000_b6d2f8a4-task-priority-alerts.sql) | Task Bank priority, deadlines, reminders |
| 5 | [20261025130000 trial-per-email](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025130000_c8e1a4f7-trial-per-email.sql) | One split sheet trial per email |
| 6 | [20261025140000 brand-kits](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025140000_d4f9b2e6-brand-kits.sql) | Personal Branding brand kits and logos |
| 7 | [20261025150000 contract-generations](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025150000_e7a3c1d9-contract-generations.sql) | Contract Generator daily limit |
| 8 | [20261025160000 paid-contracts](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025160000_f3b8d2a6-paid-contracts.sql) | $3.99 contracts on any plan |

- [ ] Run db-check.sql again; send me a screenshot if anything still says MISSING.
- [ ] Also run [20261025230000 work-queue](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025230000_b8d2f6a3-work-queue.sql) (My Queue).
- [ ] Also run [20261025220000 department-plans](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025220000_a4e8b2d6-department-plans.sql) after the calendar ones (department plans).
- [ ] Also run [20261025210000 project-manager-role](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025210000_e2b6d4f8-project-manager-role.sql) FIRST, by itself, then [20261025210100 admin-calendar](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025210100_f8c3a5e1-admin-calendar.sql) (calendar).
- [ ] Also run [20261025200000 market-research-repeat](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025200000_d7a1c9e3-market-research-repeat.sql) (Market Research team, repeating tasks).
- [ ] Also run [20261025190000 outreach-emails](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025190000_c5f2a8d1-outreach-emails.sql) (outreach email log).
- [ ] Also run [20261025180000 beta-feedback](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025180000_b3e7f1a5-beta-feedback.sql) (beta checklist results).
- [ ] Also run [20261025170000 launch-department](https://github.com/quionapeterson-cta/came-through-audio/blob/main/supabase/migrations/20261025170000_a9d4e2c7-launch-department.sql) (pre-launch milestones), then Admin → Task Bank → Load pre-launch milestones.
- [ ] Refresh Admin → Plans (this list shows there too): open `plans-load.sql` in the Codespace file list (kept out of GitHub on purpose), select all, paste in SQL Editor, Run.

## 3. Stripe
Create each price in the **sandbox first**, test it, then in **live**. Until they exist, checkout says "This item isn't available to buy yet."

| Product name | Price | Type | Lookup key (exact) |
| --- | --- | --- | --- |
| Personal Branding (any plan) | $13.99 | Yearly subscription (recurring) | `branding_yearly` |
| Contract Generator contract | $3.99 | One-time | `contract_generator` |

The Branding kit is **$13.99 a year as its own subscription** (founder, 2026-11-19): one per kit, renewing until the
member cancels, and a plan change never ends it. The generated contract is **$3.99, one-time, per contract** (founder,
2026-10-27). A Stripe price can't be edited once it exists, so if one was created at another amount or the wrong type,
create a new price at the right amount and type with the same lookup key and archive the old one.

- [ ] Sandbox: contract at **$3.99 one-off**; kit at **$13.99 recurring yearly**. Set each lookup key in More options.
- [ ] Live: the same two, once the sandbox tests pass.
- [ ] A Stripe price whose amount differs from the site's is now refused at checkout, naming the lookup key (nothing is charged), so a wrong price is caught before a member's card is.
- [ ] Check the existing lookup keys are on both accounts: `catalog_plus_yearly`, `catalog_collaborate_yearly`, `catalog_management_yearly`, `ai_protection_single`, `ai_protection_ep`, `ai_protection_album`, `ai_protection_plus`, `vault_month`, `expert_setup_single`, `expert_setup_album`, `expert_per_song_agency`.
- [ ] Customer emails: support and receipts email = billing@camethroughaudio.com (after the mailbox exists).
- [ ] Turn off Stripe's own renewal reminder emails (ours send instead).
- [ ] Customer portal: turn cancellation off (our cancel offers handle it).
- [ ] Checkout: add the Terms and Privacy Policy links.
- [ ] Later, when Stripe Tax is active: tell me and I'll switch `STRIPE_TAX` on.

## 4. Secrets and cron jobs
**Find your CRON_SECRET**
- [ ] There is now a spare copy in the database itself: Supabase → SQL Editor → `select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret';` (created 2026-11-05 under the Vault name `cron_secret`, readable only by you). Save it in your password manager.
- [ ] **The site does not read Vault.** The four routes compare the header against `CRON_SECRET` on the app Worker (Cloudflare → Workers & Pages → `came-through-audio` → Settings → Variables and Secrets, type Secret), which is write-only, so the copy there is the one that counts.
- [ ] If all four jobs already answer 200, there is nothing to do — leave both copies alone.
- [ ] To switch to the Vault copy instead: paste it into the Worker's `CRON_SECRET` (then Deploy) and change the `Authorization` header on **all four** jobs in the same sitting. Doing it piecemeal makes the ones you missed answer 401.
- [ ] After the Cloudflare move, Cron Triggers replace this entirely and the secret stops being needed.

**The four jobs on cron-job.org** (all POST, all with the same `Authorization` = `Bearer ` + your CRON_SECRET; the untouched three keep the schedule they already have)

| Job | URL | Schedule | What it does |
| --- | --- | --- | --- |
| Catalog lapses | https://camethroughaudio.com/api/public/cron/catalog-lapses | Daily | Renewal reminders (90/60/30/7/3/1 days), the catalog grace period, and **staff offboarding — the only thing that deletes an account** |
| Trial reminders | https://camethroughaudio.com/api/public/cron/trial-reminders | Daily | Trial ending emails |
| Registration reminders | https://camethroughaudio.com/api/public/cron/registration-reminders | Daily | Paperwork still missing on a registration |
| Task reminders | https://camethroughaudio.com/api/public/cron/task-reminders | Every hour | Top priority task deadlines, 24 hours and 1 hour ahead |

- [ ] Create the Task reminders job, then Test run: it should answer 200 with counts, not 401.
- [ ] Check all four jobs show green. **Catalog lapses is the load-bearing one now:** if it stops running, staff departures are never deleted and the 30-day emails stop.
- [ ] Turn on cron-job.org's own failure email, so a silent job tells you.
- [x] **Point the four jobs at the domain.** Done 2026-12-06: all four cron-job.org jobs post to the domain URLs in the table above, so nothing calls the `…workers.dev` copy any more. (The switch was one job at a time with a Test run between; both hosts answered the same route with the same header while it was half done.)
- [ ] Cloudflare Cron Triggers would replace cron-job.org outright; until they exist these jobs are the only scheduler, so the shared secret stays.

**Contract Generator (Cloudflare, free)**
- [ ] dash.cloudflare.com → AI → Workers AI → Use REST API → copy the Account ID.
- [ ] Same page → Create a Workers AI API Token → copy it (shown once).
- [ ] Cloudflare → the app Worker → Settings → **Variables and Secrets**: add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` (type Secret), then Deploy so the change reaches the Worker. Until then the generator only suggests the closest blueprints.

**Backups (new)**
- [ ] Set up the weekly backup: 4 steps in [PLAN-backups.md](https://github.com/quionapeterson-cta/came-through-audio/blob/main/PLAN-backups.md) (R2 bucket, database address, passphrase, GitHub secrets), then Run workflow once.

## 5. Email, accounts and settings
- [ ] Create the partnerships@camethroughaudio.com mailbox (outreach emails send from it and replies go to it).
- [ ] Create the billing@camethroughaudio.com mailbox (billing emails send from it; refund requests go to it).
- [ ] Supabase → Authentication → set the minimum password length to 12, to match the sign-up form.
- [ ] Demo account: in the Codespace terminal run `DEMO_PASSWORD=your-demo-password npx vitest run --config scripts/demo/vitest.config.ts`.
- [ ] Check Admin → Homepage shows your new testimonial (it needs name, quote, service, photo, release signed date and Published ticked).

## 6. Publish and test
Every push to `main` deploys to camethroughaudio.com in about two minutes; wait for it, then test on the domain in the sandbox (card 4242 4242 4242 4242). Send anything that breaks, with the exact error text or a screenshot.

**New this week**
- [ ] Embed: press Ctrl+Enter with no file (a pop-up should say so), then embed a song and check the checklist (embedded, downloaded, not in My Catalog yet), then Save to My Catalog and check the saved checklist.
- [ ] Embed: tick AI Protection, Save to My Catalog: the $2.99 checkout should open.
- [ ] Homepage: "What does embed mean?" story and the smaller badges on the Who It's For photos (phone and computer).
- [ ] Embed Defaults: add a contact email, embed a song, check it shows in the file's comments.
- [ ] Personal Branding: on a Free or Plus account subscribe to the $13.99 kit, set up Profile → Brand kit, download a split sheet PDF and a generated contract PDF, then cancel in Manage billing and check the kit still works until the year ends.
- [ ] Personal Branding on Catalog Management (included): contract PDF and the PDF a signer downloads.
- [ ] Contract Generator: describe a deal, check the match, pay $3.99, open it from My Contracts, send it for signature.
- [ ] Contract Generator for company: Admin → Company Contracts → describe an agreement → Open my draft (free).
- [ ] Company signature block: Company Name / By / Printed Name / Title in the editor and PDF.
- [ ] Contract lists: search, type and date filters.
- [ ] AI Protection: add draft dates with the calendar, issue a certificate, download the .txt and .ots separately, scan the QR on your phone and try Open your certificate / Download proof files.
- [ ] Disclaimers: read them where they appear (list in section 8) and tell me anything to change.
- [ ] Badges: Sound Sealed after your first Bitcoin-stamped certificate.
- [ ] Royalty Utility Suite: converter with a song picked, and the earnings calculator.
- [ ] Task Bank: a Top priority task shows the alert at Admin sign-in; the bell lists due tasks.
- [ ] Help Desk: open the corner badge on a phone and on a computer, ask one question about ISWCs and one about splits, minimize it, close it, and check a "Let us do it for you" pill opens the right tab.

**Still waiting from 10/23**
- [ ] Stripe sandbox: Renew now, Need more time, Pause → Resume, cancel offers, Expert Assistance checkout.
- [ ] Company testimonial release signed logged out (6-digit code), then grant the launch gift.
- [ ] Customer contract end to end with a second email.
- [ ] Royalty Health Report: organs, scans, PDF, My reports, agency list upload.
- [ ] Co-writer IPI request between two accounts.
- [ ] Catalog Plus lock on a free account; install the app on your phone (CTAudio).

**Beta (Mon Nov 16 – Thu Dec 3)**
- [ ] Admin → Company Contracts → Templates → Beta Tester Agreement: have your lawyer read it, then send it to each tester.
- [ ] Testers sign, make a free account with the same email, and use yourdomain/beta for their checklist.
- [ ] After the beta: Company Contracts → Beta testers → Grant lifetime access. Read the results there.

**Admin (new Phase 4 tools)**
- [ ] Admin → Task Bank → Load pre-launch milestones; Load Market Research plan (if you set up that team); Plans → Generate a quarterly plan.
- [ ] Admin → Staff: Project Manager is now a role you can give.
- [ ] Admin → Handbook: read it over and tell me what to change; record the tutorial videos when you can.

## 7. Art and content you owe
- [ ] Badge art: the code-drawn badges are placeholders (19 customer, 33 staff). File names in [PLAN-badge-art-placeholders.md](https://github.com/quionapeterson-cta/came-through-audio/blob/main/PLAN-badge-art-placeholders.md); a new file with the same name and folder swaps in.
- [ ] App icon: send the new icon and I'll make every size.
- [ ] How It Works photos for the homepage.
- [ ] Founding Member badge art (not made yet).

## 8. Decisions waiting on you
- [x] Refunds for the new buys: decided 2026-10-25, same 30-day full refund for the $13.99 Personal Branding and the $3.99 contracts. Refund Policy updated.
- [ ] Cursive signatures: typed signatures on every contract PDF now use the same legible cursive as the company block. Keep, or company only?
- [ ] Proof videos: certificates record both fingerprints (original and our stored copy). Okay, or also keep full originals up to 1 GB (storage cost)?
- [ ] Help chat: start with the free search-based answer bot, or wait?
- [ ] Lyrical Legacy badge: change the line "didn't just write 100 lyrics"?
- [ ] Disclaimers: a lawyer should review every disclaimer and the Terms before launch.
- [ ] What's next: pre-distribution health analysis, or a Phase 4 plan first (pre-launch milestone list, outreach kit, beta testing, admin calendar)?

## 9. Before launch
The Cloudflare move is **done (2026-12-01)**: `camethroughaudio.com` and `www` serve the app Worker and Wix is cut out. The outside callers are nearly all moved too (2026-12-06): the four cron-job.org URLs, Resend's webhook, the live Stripe webhook, `INBOX_URL` and the three helper-Worker domains. What is left is the sandbox Stripe webhook's URL if that endpoint stays, disconnecting the domain in Lovable, and rebuilding the app so the new helper-Worker build variables are baked in. Step by step: [PLAN-cloudflare-hosting.md](https://github.com/quionapeterson-cta/came-through-audio/blob/main/PLAN-cloudflare-hosting.md).

**Payment switches — flip both in the same sitting**
- [ ] `.env.production`: replace the `pk_test_…` key with the `pk_live_…` publishable key, commit it, and let the site rebuild.
- [ ] Supabase → SQL Editor: `insert into public.site_settings (id, content) values ('payments', '{"environment":"live"}') on conflict (id) do update set content = excluded.content;`
- [ ] Check they agree before telling anyone you're live: if only one moved, checkout refuses before Stripe and names the mismatch. To return to tester mode, move both back (test key, `sandbox`).

- [ ] Extend Lovable Pro one month (new lapse date Dec 11) so the beta can run on the current host.
- [ ] Move hosting to Cloudflare: the secrets (now including the 2 Cloudflare AI ones) are set, the live Stripe webhook moved 2026-12-03 and **the 4 cron job URLs moved 2026-12-06**. Still open: the sandbox Stripe webhook's URL, if that endpoint is kept.

**Super admin task — the two Cloudflare AI values on the live host**
- [ ] Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` to the app Worker's Variables and Secrets (it serves the live site now) — the same pair the Contract Generator Worker already holds. **Why matching needs them:** "Match a blueprint" drafts with Workers AI, so without them it can only rank the closest blueprints by keyword — no draft, and no $3.99 contract, comes out of the matcher. "Draft my contract" is unaffected either way: it calls the Worker, which carries its own copy. Added 2026-11-27, when matching stopped needing the Supabase service-role key — these two are the only thing left before it drafts on any host.
- [x] Point camethroughaudio.com at the site, then tell me so I switch every email and certificate link to it. (Done 2026-12-01; every mail link and image now uses the domain.)
- [ ] Stripe live: live lookup keys, live secret key and live webhook.
- [ ] Lawyer review: contract blueprints, company agreements, AI certificate wording, the Registration Authorization, every disclaimer and the Terms.
- [ ] Grant launch gifts to testimonial signers (Admin → Company Contracts → Launch gifts).
- [ ] Representative logins for SoundExchange Direct and The MLC Portal.
- [ ] ISRC registrant ($95): confirm the ISRC Manager terms.
- [ ] Run Lovable's security scan once more.
- [ ] Help Desk: read its answers to a few real questions (an ISWC, splits, a refund) and say whether it ships with the launch or stays off until you have tried it with the team. It is built and its own Worker is live at `https://help.camethroughaudio.com`, which the app's build now points at.
- [ ] Launch day: tell me to remove the passcode gate and let search engines in.
