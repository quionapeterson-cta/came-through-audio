# Tasks
- [x] Review the 93 Supabase advisory flags and tighten unnecessary function permissions without changing public signing; 28 advisory occurrences removed.
- [x] Verify the database hardening: database access regression checks and 122 existing tests passed; 65 advisories remain, including required public/member helpers and server-only tables.
- [ ] Enable compromised-password protection (requires the external Supabase project's Authentication setting).
- [ ] Selected billing lookup guard (blocked: database migration approval was declined); the other five selected findings are fixed and marked.
- [x] Selected security fixes: verified live pause/founder guards and expired seat links.
- [ ] Packet-mail findings: preserve HR sending; recipient restrictions require founder approval.
- [x] Verify and clear 15 selected findings with regression tests; signed-in checks unavailable for the user-managed account service.
- [ ] Deploy updated Help Desk and incoming-email workers (blocked: external deployment not verified).
- [ ] Cloudflare cutover: attach `camethroughaudio.com` as a custom domain on the app Worker, then add the WAF skip for `/api/public/`, `/api/calendar/feed` and `/share/` (measured 2026-11-30: the domain challenges every non-browser caller).
- [ ] Cloudflare cutover: re-add `CRON_SECRET` to the app Worker as type **Secret** (it is gone from the bindings, so all four `/api/public/cron/*` routes answer `401` — cron-job.org is failing until it is back).
- [ ] Cloudflare cutover: put `PAYMENTS_SANDBOX_WEBHOOK_SECRET`, `PAYMENTS_LIVE_WEBHOOK_SECRET`, `STRIPE_SANDBOX_SECRET_KEY`, `STRIPE_LIVE_SECRET_KEY` and `CLOUDFLARE_AI_TOKEN` on the app Worker — checkout, webhooks, cron and contract matching fail without them. Optional in the same pass: `SPOTIFY_CLIENT_ID` (fast track), `MLC_API_KEY` or `MLC_CLIENT_ID`+`MLC_CLIENT_SECRET` (registration check). Note the Worker's `STRIPE_SECRET_KEY` is read by nothing; the names the code reads are the two `*_SECRET_KEY` ones.
- [x] Verify login recovery from interrupted page-loading requests without bypassing the passcode gate.
- [x] Check shared recovery across entry pages and verify passcode-page interruptions safely recover.
- [x] Add Embed Metadata forms and tagged MP3 downloads inside My Catalog.
- [x] Update global accent tokens to signature Cobalt Blue.
- [x] AI Hub: quick-add checkout first, details & proof after payment
- [x] Contributor library (writers, composers, producers, publishers, labels) saved for reuse

## Oct 12 updates
- [x] Homepage How It Works redesign with Step 6 AI Protection
- [x] Logo in headers, favicon, branded PDFs (split sheets, lyrics)
- [x] Artist name at top of My Catalog
- [x] Catalog downloads: song, artwork, lyrics (files stored privately)
- [x] "Add AI Protection Proof" button on protected catalog songs
- [x] Split sheets: collaborator signing page, copy link / email request, beautiful PDF
- [x] Automatic emails for signature requests (split sheets and contracts send through the branded email layout)
- [x] Paddle checkout: Catalog Plus $24.99, Catalog and Collaborate $44.99, Catalog Management $89.99 (yearly), AI Protection packages, Expert Assistance
- [x] Plan cards: "Unlimited ..." lines with hover descriptions (workspace only; homepage unchanged)
- [x] Royalty Utility Suite (BMI/ASCAP converter + earnings calculator) for Catalog and Collaborate+
- [x] Expert Registration Assistance: pay upfront → catalog complete → gateway agreement → scheduling
- [x] Royalty Health Check audit (ASCAP, BMI, SoundExchange, MLC) with pain-point banners
- [x] Expert assistance: SESAC removed; Extended Repertoire Fee after 20 tracks
- [ ] Expert session booking calendar (blocked: needs the user's booking link/tool)
- [x] Pre-Distribution hover note + Pro Tip under identifiers; matching FAQ
- [x] Catalog downloads grouped in one Downloads menu; vault always stores tagged master
- [x] AI Protection copy: Certificate of Human Origin
- [x] Quick Song Inspector, mismatch tips, ASCAP/BMI exclusive, distributor copy updated
- [x] AI proof video engine: private 50MB proof-videos storage + uploads
- [ ] Brainstorm: DistroKid takedown homepage hook to sell Human Origin Certificates
- [x] Split sheet invite: login/confirm returns to the requested signature page
- [x] 30-day free Collaborate trial for e-signature collaborators; Author/Composer role; invite-email reminder; password rules
- [x] Brand header contrast + email header two-tone + Catalog & Collaborate Trial copy
- [x] Live Paddle products verified: all plan, AI and expert price codes exist in the live account
- [ ] Paddle go-live approval: domain review rejected, business ID + identity verification not started (blocked: Paddle must approve)
- [ ] Catalog Downloads menu: open on hover (currently click-only)
- [ ] Milestone badges (gold) — waiting on the user's full badge rules
- [ ] Before public launch: remove noindex tag and restore Allow rules in robots.txt
- [x] Catalog: collapsible Singles, only newest release open, registration info bubbles
- [x] 1-click agency exports (MLC, SoundExchange, ASCAP/BMI CSV) for Catalog & Collaborate+

## Oct 15 updates
- [x] Founder account promoted to super admin
- [x] Writer title + Author/Composer/Author-Composer dropdown everywhere; MLC role codes
- [x] Producer Name (Stage Name) on embed + setup with legal-name-as-Composer explainer
- [x] PRO/IPI "add later" note; MPC producer profile badge
- [x] Badge artwork filed into Playful collections: producer, contracts, live_musicians, split_sheets, hip_hop (10) with hip_hop/spiritual_rap (9), crowns (3) (award logic still deferred)

## Oct 20 updates
- [x] Lyrics badge collection filed (1 First Lyric Entry, 5 Word Weaver, 25 Hook Keeper, 40 Mega Accomplishment, 50 Verse Vault, 100 Lyrical Legacy, In The Quiet, creative-flow variants); Session Hero + Live Legend in live_musicians; flagship folder; new CTA app icon + favicon
- [ ] Super Legend flagship badge (award logic deferred). Popup copy (exact): "SUPER LEGEND. You didn't just come through — you CAME THROUGH. Crown on. Cape on. Pen charged. You hold albums, live players, early mornings, late nights. This is Came Through Audio at full power. You are the super."

## Current selected security fixes
- [x] Require a current super admin for company signing links.
- [x] Limit contract invites to the signed-in account's confirmed email (verified live).
- [x] Secure tester passkey/session checks without browser-storage or preview-link bypasses; 14 tests and browser refusal checks passed.
- [ ] Restrict direct Spotlight table reads (blocked: the database migration was declined).
