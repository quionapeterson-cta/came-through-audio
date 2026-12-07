# PLAN — Founder master notes (2026-10-25): exports first, then design, then functions · v1

Status: **awaiting approval.** Nothing in this file is built yet unless it says ✅.
Source: founder master notes, 2026-10-25. Order (founder): **Phase 1** 1-click agency exports (what sells the tier) →
**Phase 2** design and layout (user experience) → **Phase 3** functions (so everything can be retested) →
**Phase 4** admin, team and future plans. Each phase is approved and built on its own; questions are at the end of each.

Already done today (publish in Lovable to see them): ✅ WAV embedding (catalog and Embed) · ✅ company-contract signers no longer
land on the passcode page · ✅ First Lyric Entry on every lyric · ✅ share links use the published site + og:url + Copy link ·
✅ billing@ routing · ✅ Founding 100.

---

## PHASE 1 — 1-click agency exports · ✅ approved and BUILT 2026-10-25 (migration 20261025100000 agency_exports to run)

### 1.1 Export your whole catalog, a release, or picked singles (one clear button)
Today: exports exist per song, per release (Export Release on each EP/album card) and for checked songs (checkbox on each row →
bar at the bottom), but they're easy to miss, so it feels like one song at a time.
- ✅ **Export whole catalog** button next to Add song (founder, 2026-10-25): one click → pick the agency → every song in its template.
- Then an **Agency Export** box for choosing a release or picked songs. It opens a 3-step box:
  1. **Which agency?** The MLC · SoundExchange · ASCAP/BMI cheat sheet (each with its ⓘ required fields).
  2. **Which songs?** (•) Whole catalog ( ) A release: [EP/Album list] ( ) Pick songs: checklist grouped Singles · EPs · Albums,
     with "Not exported yet" filter (we record each song's last export per agency, so after registering the whole catalog they
     can export just the new album).
  3. **Check and download:** "12 songs ready · 2 need writer info ⚠️ (fix links) · 1 split warning". Download goes out with
     the ready songs (same shared readiness check, no new rules).
- Plain help line: "One file, every song filled into the agency's own template. Upload it once instead of typing each song."
- Files: `src/components/MetadataUploader.tsx` (button), new `AgencyExportDialog.tsx`, `src/lib/agency-export.ts` (unchanged
  rules; adds an `exported_at` record), migration for `agency_exports (user_id, track_id, agency, exported_at)`.

### 1.2 The MLC: release date and duration aren't in the bulk template
Info box on The MLC export (polished): "The MLC's bulk file has no place for the recording's release date or duration. Have them
ready: after the upload, open each song in The MLC Portal and add them under Recordings. Tip: close the song in My Catalog to
see all its details on one row."

### 1.3 BMI writers with no publisher, and HFA-only publishers (founder's verified scenario)
Facts confirmed by the founder: The MLC bulk upload needs a publisher name + IPI; a BMI writer without a publishing company
still gets 100% of the publisher share from BMI; an HFA-only publisher can upload by entering a placeholder IPI
`123456789`, then deleting it in The MLC Portal once the upload is accepted.
- **Royalty health:** BMI writers with no publisher already count as covered (57b46fe). I'll re-check every path (catalog
  meter, Health Check, Royalty Inspector, report) so none of them takes points off. *Founder saw "Self-published" not clearing
  the hub issue: I'll reproduce it and fix it in the same pass (the hub reads saved songs, so it may be a refresh issue).*
- **MLC export for HFA-only publishers:** when a publisher row has an HFA P# but no IPI, the export fills **123456789** in the
  IPI column and the export box says: "Publisher with HFA only and no other publishing company? We entered the placeholder IPI
  123456789 so The MLC accepts the file. After the upload works, open each song in The MLC Portal and remove that IPI."
- BMI-only writers with no publisher at all: the MLC export lists the writer as publisher (their legal name) with the
  placeholder IPI, same note. *Question 1.*
- Readiness stays the single shared module; this only changes what the MLC file writes and the wording.

### 1.4 BMI writers get the publisher share only if they keep it (founder, 2026-10-25) — DECLINED by founder 2026-10-25: don't ask; we tell users that BMI writers with no publishing entity automatically get their publishing share (current rule and info box stay)
Founder: BMI pays a writer the publisher share only when that writer actually keeps their publishing on the song (no
publishing deal giving it to someone else). Today we assume it whenever every writer is with BMI and no publisher is listed.
**Proposal (keeps the system intact: no new writer fields, one shared readiness module):**
- The song's existing **Self-published (no publisher)** box becomes the answer: for an all-BMI song with no publisher, the
  Publishers section asks "Do the writers keep their publishing share on this song (no publishing deal)?"
  **Yes** → ticks Self-published (meaning: no publisher; BMI pays the writers the publisher share). **No** → "Add the
  publisher who holds it" (the publisher row opens).
- Until it's answered, the song shows ⚠️ "Answer: do the writers keep their publishing share?" with a link to the question
  (a warning, never a block on saving or embedding), and the publisher half isn't counted complete in the health %.
- Once Yes: the publisher half counts complete from the writer fields (legal name, PRO, IPI), as now; the MLC file lists
  the writers as publisher with the placeholder IPI; BMI registration needs no publisher.
- Songs already saved: nothing is changed or deleted; all-BMI songs with no publisher simply show the one question.
- Files: `src/lib/readiness.ts`, `src/lib/audit.ts` (publisherCovered), `src/lib/royalty-checkup.ts`, the Publishers
  section in `MetadataUploader.tsx`, tests, AGENTS.md wording. No migration.

**Phase 1 answers (founder, 2026-10-25)**
1. BMI writer with no publisher and no HFA account: the MLC file lists the writer as their own publisher with the placeholder
   IPI 123456789, and the export box says clearly it's a placeholder to remove in The MLC Portal after upload. (The MLC bulk
   template marks PUBLISHER NAME * and PUBLISHER IPI NUMBER * as required, which is why the file needs them.) Founder will log in
   to The MLC to triple-check the process.

---

## PHASE 2 — Design and layout · ✅ approved 2026-10-25 (building)

### 2.0 Agency upload instructions ✅ (founder asked 2026-10-25)
Step-by-step "How to upload it" for The MLC, SoundExchange and the BMI/ASCAP cheat sheet, in the export box and in a box after
each download (`AGENCY_UPLOAD_STEPS` in glossary.ts, menu names from each agency's help pages). MLC files split at 300 rows.

### 2.1 Global rules (added to BRANDING.md once approved)
- Every email header (logo + name) links to the CTA homepage.
- Every pop-up/message box is only as big as its message (no oversized boxes).
- Every list of contracts, songs and records is alphabetical by default, with filters (type, name, date, signer, email).

### 2.2 Homepage
- ✅ **Sales copy review: approved and applied 2026-10-25** (hero story line + "Free forever plan. No card needed.", sourced $424M MLC proof band, coffee anchor + 30-day refund, Start-free buttons after How It Works / each Who It's For card / testimonials, pricing reassurance line, closing band). I'll mark the "leaky" spots (where a visitor can leave
  without a reason to stay) and propose sensory, story-led rewrites using pricing psychology: anchoring (show the time an
  agency export saves next to the price), loss aversion ("royalties you're not collecting"), social proof near each CTA,
  one clear next step per section, risk reversal (30-day refund line by the buttons). Delivered as before → after for approval.
- **Who It's For badges, v2 (founder, 2026-10-25) ✅ BUILT:** badges back on the photos, smaller (3.25rem), lower right corner; Composers top right so the seated player's face stays clear.
- **"What does embed mean?" story (founder approved, 2026-10-25) ✅ BUILT:** dark band after the $424M band, the 2 AM single / TV show story (no "No email" line), Track 01.mp3 → Your Song.mp3 before/after cards, "Embed your first master" button.
- **Optional contact email embed (founder, 2026-10-25) ✅ BUILT:** Embed Defaults → "Contact email to embed (optional)"; written as TXXX CONTACT_EMAIL plus a "Contact: …" comment (players show comments); blank = not embedded; fills blanks only.
- **How it works + Who it's for:** ✅ Who It's For BUILT 2026-10-25 (5 Unsplash photos toned toward Cobalt in public/home/, faces kept clear; animated badge under each description is the card's sign-up button; one Sign up free button for the section; Start free links removed). How It Works photos: founder adds them later. Original idea: Royalty-free photos of real people doing each step (e.g. uploading from a phone), with the
  real CTA screen shown in the photo, toned to CTA colors and dimmed behind the existing animated icons and text so it stays
  easy to read. Sources: Unsplash/Pexels (free commercial licence) + our own screenshots composited in. Titles and text get
  re-spaced around the images.
- **Testimonials:** Admin → Homepage editor (Super admin + Marketing) to swap photo, quote, artist name and location, with
  guard rails (photo crop preview, character limits, can't publish an empty card, undo). One font and size for every card.
- **$24.99 plan band:** ✅ "Unlimited" said once ("Every feature. Unlimited. No per-song fees."), not on every item, matching the plan chart (2026-10-25).
- **Tier cards (polished copy):** ✅ applied 2026-10-25 for 1-Click Agency Exports and E-Signature Requests. *Royalty Utility Suite* and *Catalog Management* (Personal Branding) ✅ applied 2026-10-25 now that 3.4 and 3.6 are built.
  - *1-Click Agency Exports:* "Export your whole catalog, a release or chosen songs into each agency's own template and
    register in minutes. Save hours of retyping."
  - *Royalty Utility Suite:* "Pick a song and the converters turn your catalog splits into the exact numbers ASCAP, BMI and
    SESAC ask for (each counts shares differently), plus a projected earnings calculator by platform and country."
  - *Split Sheet E-Signature Request:* add "Download signed split sheets".
  - *Catalog Management:* add "Brand your contracts: your logo, colors, tagline and font on every contract you send."
- **Sign-up buttons:** each tier card's button reads **Sign up now** and goes straight to that tier's checkout (account
  creation inside it); only **Sign up free** goes to the free signup.
- **FAQ:** more questions on the homepage in the same space (accordion), plus a full **/faq** page with a search box.
- **Representative email:** mention in one FAQ answer ("after you buy, your agent sends you the email to add CTA as your
  representative"); the step-by-step stays in the registration checklist after purchase. It answers the question early
  without adding steps before they buy.

### 2.3 Profile, onboarding, Edit profile
- ℗ is cut off in the ℗ line circle: fix the field's left padding.
- © / ℗ protection: the symbol sits outside the input as a fixed prefix (can't be deleted), with a hint in the field:
  "2026 Your Name or company".
- Catalog Profile "Rights start / Rights end (blank = …)": use the same **Inception** / **Perpetuity** checkboxes the song
  form already has (built 2026-10-22), with "when to choose them" explainers.

### 2.4 Badges
- Earned badges can be used as the profile picture (picker in Profile). *Avatar on both sides of the artist name: I'd keep one
  avatar on the left and the next-badge card on the right; two avatars compete with the name. Question 2.*
- Badges section: dropdowns by category with earned/total counts.
- Click a badge → it opens large in the middle of the screen with no box, gently floating, description underneath,
  ← → arrows (and swipe) to browse every badge.
- Wording makes it about the user: "You Came Through…" (e.g. "You Came Through: your first master is embedded.").
  I'll send the full rewrite as a list for approval.
- **Master badge list** (how users see them, in awarding order): generated from `badges.ts` as a page in Admin → Badges and
  a PDF (the existing Badge Reference PDF, reordered).

### 2.4b "You Came Through" wording — ✅ approved and applied 2026-10-25 (before → after)
| Badge | Now | Proposed |
| --- | --- | --- |
| Master Crowned (pop-up) | Came through! Your credits ride with every play. | **You Came Through!** Your credits ride with every play. |
| Came Strong (pop-up) | Came strong! Your first song is ready to register. | **You Came Through strong!** Your first song is ready to register. |
| Full Release (pop-up) | Came through for the whole project! Every track is ready to collect. | **You Came Through for the whole project!** Every track is ready to collect. |
| Full EP (pop-up) | Full EP! The whole project came through. | Full EP! **You Came Through for the whole project.** |
| Full Album (pop-up) | MEGA! A full album came through. | MEGA! **You Came Through with a full album.** |
| Jeweled Crown (description) | …Every one of them came through. | …**You came through for every one of them.** |
| High Five (pop-up) | High five! Another signature came through. | High five! **You Came Through:** another signature is on file. |
| Executive Legacy (pop-up) | ULTIMATE! 75 contracts. Came Through Audio came through for your legacy. | ULTIMATE! 75 contracts. **You Came Through for your legacy.** |
Unchanged (already about the user): Genesis Crown, Came Strong description, Doubled Up, Catalog Complete ("You came through for every song you own").

### 2.5 Embed and Catalog layout
- Your new upload icon on the Upload song fields, browser tab icon and app icon (you upload sizes to Lovable; I wire them in).
- In My Catalog, "Replace audio (optional)" becomes **Re-embed**: opens Embed Metadata with this song's details loaded, so
  they add identifiers or producer credits and download a fresh master, with a short note explaining it.
- Artist name in Embed and Catalog: locked; clicking it shows "Your artist name comes from your profile. Change it in Edit
  profile" with a button there.
- "Recorded in" added to Embed Defaults.
- Session area gets **Clear session** (with a confirm).

### 2.6 Royalty Health Hub layout
- Royalty Inspector header: **Royalty Inspector**, description: "Check a song that isn't in your catalog."
- Inspected songs shown clearly (own list with a count), each removable.
- Song Inspector: writer legal name on the same line as the other writer fields.
- **Inspector look:** a detective-gadget character (original, not the TV character) whose tools change with the score: magnifier
  and clues when low, doctor's tools as fields fill in, report treatments near 100%.
- **Celebration at 100%:** I recommend both: the report's score ring pulses and glows green for one beat (green = yes, a
  universal signal), then the CTA night sky fills with stars and shooting stars, some lining up into the song title, with a
  short "the stars aligned" message. Same moment in the Inspector. Respects reduced-motion settings.

### 2.7 AI Protection Hub layout
- "Create a certificate" becomes a dropdown section like My certificates.
- Simple protection symbols (shield-note, human-hand, timestamp) to show what they get.
- The old explainers come back as a step-by-step dropdown under the certificates, with visuals, plus "Are certificates legal
  proof?" in plain words (see 3.8).
- Check a proof manifest: "Your manifest is in AI Protection Hub → My certificates → Bitcoin proof (inside the ZIP)."
- Draft tip: "Drafts days or weeks apart are strong evidence."

### 2.8 Contracts layout
Above each contract's fields, a numbered how-it-works strip: 1 Read the contract · 2 Fill in your details (they fill the
contract) · 3 Adjust the wording if you need to · 4 Sign · 5 Send for signatures.

**Phase 2 answers (founder, 2026-10-25)**
2. The next badge sits in a **circle like the profile picture, on the left** of the artist name; when it's earned, the badge is
   revealed there (locked badges show dimmed/silhouetted until then).
3. Yes: free stock photos (Unsplash/Pexels) composited with our screenshots.

---

## PHASE 3 — Functions

### 3.1 Embed · ✅ BUILT 2026-10-25 (draft kept in the browser until submitted; Ctrl/⌘+Enter anywhere on the tab; album files ordered by tag track, file-name number, name)
- Details typed in Embed disappear when you leave the tab: keep the tab mounted and save a draft in the browser until saved.
- Ctrl+Enter: works on PC (Ctrl) and Mac (⌘) only while the cursor is inside the form; make it work anywhere on the tab and show
  "Ctrl+Enter (⌘+Enter on Mac)".
- Album/EP queue: sort dropped files by track number in the tags, then by number in the file name, then name; first song first.
- WAV ✅ (publish to see it in My Catalog).

### 3.2 Catalog · ✅ BUILT 2026-10-25 (delete pop-up already fits; founder kept anytime proration, so Profile and the plan pop-ups show "upgrades are prorated" plus the 30-day full refund countdown)
- Prorated upgrade countdown: "N days left to upgrade at the prorated price" in Profile, the plan banner and every upgrade pop-up;
  upgrade prompts wherever a higher-tier feature is tapped (already locked features show the pop-up; I'll add the countdown).
  *Question 4.*
- Delete-song pop-up sized to its message (global rule 2.1).

### 3.3 Royalty Health Hub · ✅ BUILT 2026-10-25 (MusicBrainz removed; one song no longer counted twice in a finding; delete reports; publisher PRO + duration required for 100%; Inspector already runs a check → report for free users; checklist labels Inspector vs My Catalog songs; BMI search by title + performer; SoundExchange public ISRC search at Confirm it shows up)
- Remove MusicBrainz from the checks and the score (most independent artists aren't listed).
- Bug: 1 song shows as 2. Reproduce and fix.
- Delete Royalty Health reports (My reports → Delete, with confirm).
- Writers and publishers must have a PRO (except BMI no-publisher rule and Self-published, which stay as built).
- Bug: Inspector reached 100% without a duration; duration becomes required for 100%.
- **Generate a Royalty Health Report** button in the Inspector too, so free users get reports.
- Song Health Checklist: covers catalog songs and inspected songs (I'll confirm and label each source).
- Copy section: BMI search by title and performer (not writer); SoundExchange public repertoire link at "confirm it shows up".

### 3.3b Every field counts toward 100%, and the BMI writer choice (founder, 2026-10-25) · ✅ BUILT
- A song reaches 100% only with every field the agencies require (read from the shared readiness check, BMI's list for
  performance plus The MLC and SoundExchange). Score per song: match fields 60% (ISRC, ISWC, title, writers + IPIs,
  streaming agrees), other required fields 35%, duration 5% (required, but it only helps tell similar songs apart).
- New choice wherever Self-published appears (song form, Catalog Profile, check-in, Inspector): **"I'm a BMI writer with
  no publishing company"**, with the explainer "BMI pays you both halves of your royalties, the writer share and the
  publisher share, so you don't need a publisher or a publisher IPI." Honored only when every writer is with BMI; a
  non-BMI co-writer gets a ⚠️ to add their publisher or Self-published. Field `bmiWriterPublishing`, catalog only.
- Inspector gained a Publisher PRO box (publishers need a PRO).

### 3.3c Per-agency scores, per-writer publishing, more profile defaults (founder, 2026-10-25) · ✅ BUILT
- **One score per agency** on every song (chips in the Song Health Checklist): each agency counts only its own fields
  (the writer's own PRO list, The MLC, SoundExchange), match fields 60% / other required 35% / duration 5% (PROs only).
  The song's details score is the average of the agencies that apply; SoundExchange waits until the release date.
  Hub and Royalty Health Report = half details, half registration. "How your score works" card in both + FAQ.
- **Publishing on this song** on every writer row: My publisher / Self-published / BMI pays me (BMI writers) / None: no
  publishing on this song. Usual answer per writer in the Catalog Profile. Shared rule: `publishingGaps` in readiness.ts.
- **Catalog Profile → Registration Defaults:** usual sample answer, written-for answer, master share, how you hold the
  master, regular performers and crew. They fill blanks only; the song form says "From your profile".

### 3.4 Calculators and converters · ✅ BUILT 2026-10-25 (BMI 200% / ASCAP + SESAC 100% converter with a song picker and a country setting; earnings by platform from sourced 2025 averages, editable, unsourced platforms start at 0; Terms §1 estimates line)
- Country setting switches the calculator to that country's society and split rules.
- Add SESAC to the formula converter.
- "Choose a song" picker above the Share-on-scale dropdown fills shares from the catalog; manual entry stays.
- Short instructions under it: why each agency counts shares differently, and that results are estimates (no liability for
  miscalculations; Terms already cover estimates, I'll add the line).
- Projected earnings by platform (Spotify, Apple Music, YouTube, YouTube Music, Amazon Music, Pandora, TIDAL, Deezer,
  SoundCloud, Audiomack, TikTok, Instagram/Facebook, plus SiriusXM/radio as performance) and by territory, using published
  per-stream averages with sources and a "rates vary" note.

### 3.5 Split sheets · ✅ BUILT 2026-10-25 (Not yet requested / Not signed; one trial per email per rolling year, migration 20261025130000; after a trial, split sheets stay viewable and downloadable)
- Status says **Not yet requested** until a request is sent; **Not signed** only after sending.
- Trial guard: one free Catalog & Collaborate trial per email per rolling year (today the limits are per account, per inviter
  and per network each month; I'll add the per-email yearly rule, which also stops a deleted-and-recreated account). After the trial: can view and download what they entered and still sign what they're sent, but can't add songs
  to split sheets or send new requests.

### 3.6 Personal branding add-on (contracts and split sheets) · ✅ BUILT 2026-10-25 (Profile → Brand kit: logo, name, tagline, unlimited colors (founder), 124 fonts in 5 groups (founder: as many as possible; src/lib/brand-fonts.ts), footer switch; $13.99 a year as its own subscription (founder, 2026-10-27; was $14.99; a yearly subscription since 2026-11-19); server checks the plan before a PDF gets the kit; migration 20261025140000; founder: create Stripe price `branding_yearly` in sandbox + live)
- Catalog Management: brand kit in Profile (logo, two colors, tagline, font from a short list); their header replaces CTA's on
  contracts they send.
- Footer: "Generated on camethroughaudio.com · YOUR FIRST STOP BEFORE DISTRIBUTION" (link). Management users and add-on buyers can
  turn it off in settings.
- Catalog & Collaborate add-on: **Personal Branding on split sheets, $13.99/year** (new Stripe price `branding_yearly`).

### 3.7 Badges
- Lyrics: every lyric earns First Lyric Entry ✅; the description counts: "Your 1st lyric", "your 2nd", … "your 100th".
- Same idea for: each album art uploaded, each completed catalog entry, each 100% healthy song, each AI-protected song (Time
  Witness already repeats), each signature (High Five already repeats).
- AI Protection Hub badges: ✅ BUILT 2026-10-25 from the serious art (founder): new **AI Protection** collection with Time Witness (every protected song), **Sound Sealed** (first certificate with a Bitcoin timestamp, locked sound wave art), Shield Up (10, every 10) and **Key Keeper** (25, every 25, gold key art, MEGA). Time Witness rotates Shield Up → Sound Sealed → Key Keeper art after each 10. No serious art was left for a "5 protected" badge, so it was skipped.
- Badge art: the code-drawn 4K bedazzled set (instruments, Unbreakable 2–5, Full EP/Album, Checkup Champ, 33 staff badges) is
  rendering now; you approve it before it goes live. New badges in this plan get art the same way.
- Share cards on Facebook: fixed links pushed today; after Publish, test one link in the Facebook Sharing Debugger.

### 3.7b Every task earns a badge, every time (founder, 2026-10-25) — ✅ BUILT 2026-10-25 (Embedded and Cover Story are new; Silver Crown now comes with every 100% healthy song; Sealed and Blueprints Checked with every fully signed split sheet / contract; Came Strong with every Ready song; art rotates after each 10; pop-ups count "your 12th")
"Each task is work within itself and each time deserves a badge… we celebrate your wins." One **main badge per task**,
awarded every single time; after every 10 of the same, the next art in that task's rotation takes over (the count and
dates keep showing as ×N). Milestone badges (10, 25, 50…) stay on top as they are. The 6-month badge drops in Admin → Badges
can swap a task's rotation.
| Task (each time) | Main badge | Rotates in after each 10 |
| --- | --- | --- |
| Embed a master | **Embedded** (new, bedazzled mic art) | bedazzled note → vinyl → band |
| Save a song Ready to register (catalog entry) | **Came Strong** | Doubled Up → Full Band → Vault art |
| Embed lyrics | **First Lyric Entry** (already every time; description counts "your 37th lyric") | Word Weaver → Lyrical Genius → Lyric Lover → Hook Keeper → Verse Vault art |
| Song reaches 100% royalty health | **Silver Crown** | Jeweled Crown → Gold Crown art |
| AI Protection certificate | **Time Witness** (already every time) | Shield Up art → (new AI set) |
| Split sheet fully signed | **Sealed** | Fist Bump → Three-Way → Studio Circle → Piggy Bank → Hands In art |
| Contract fully signed | **Blueprints Checked** | Secure Structure → Terms Architected → Crossin' Your T's → Dottin' Your I's art |
| Album art uploaded | **Cover Story** (new art, drawn in the CTA style) | 2 more new pieces |
Build: a `rotation` list on each badge (art only; the rules engine already counts every time via `every: 1`), the pop-up
says "You Came Through: your 12th signed split sheet", Badge Reference PDF lists the rotations. Files: `src/lib/badges.ts`,
`badge-rules.ts`, `Badges.tsx`, `badge-reference-pdf.ts`, tests. No migration (earnings already log each time).

### 3.8 AI Protection Hub · ✅ BUILT 2026-10-25 (Add date calendar list; manifest stamps the stored copy's fingerprint too, so the original and our 720p copy both verify (Question 5 unanswered: built the no-cost option, originals not kept); certificate QR/verify links always the published site + branded loading screen; manifest .txt and .ots download separately besides the ZIP; verify page has Open your certificate / Download proof files for the owner; legal-proof answer was already on the page)
- Draft dates: **Add dates** button with a calendar; add as many as the proof shows (you chose user-entered dates).
- **Fingerprint must match the copy we keep.** Today the certificate fingerprints the original; our backup is compressed
  (720p) so its fingerprint differs. Fix: the manifest stamps **both** fingerprints, the original (the user keeps it) and our
  stored copy, so either one verifies. Keeping every original up to 1 GB is the alternative (storage cost). *Question 5.*
- A Lovable link flashed before the certificate loaded: send certificate/QR links through the published site only (same fix
  as 185eb86) and check the loading screen.
- Verify on Bitcoin: download the .ots **and** the manifest .txt separately, not only as a ZIP.
- QR on the same phone: the certificate page shows "Open your certificate" and "Download proof files" buttons, so no QR scan is
  needed when they're already on their phone.
- Are certificates legal proof? Plain answer for the page (lawyer to review): "Your certificate is evidence, not a court
  ruling. It shows your files existed in this exact form by this date: the Bitcoin timestamp can be checked by anyone, and any
  change to a file changes its fingerprint. Courts decide how much weight evidence gets. Keep your originals."

### 3.9 Contracts and Admin · ✅ BUILT 2026-10-25 (company block in the editor and PDF: Company Name / By (legible cursive, Dancing Script) / Printed Name pre-filled Qui-Ona Peterson / Title; typed signatures on every contract PDF now use the same cursive; contract lists alphabetical, grouped by type, with type / date filters and a name-signer-email search, for Admin and customers)
- Company contract signature block (from Super Admin, every new agreement):
  Company Name: Came Through Audio, LLC · By: (signature, cursive-style but legible) · Printed Name: Qui-Ona Peterson ·
  Title: Founder & CEO. Pre-filled; you sign right before sending.
- Admin contracts: grouped by type, filters (type/name, date, signer, email), alphabetical.
- Signature links landing on the passcode page ✅ fixed today.

### 3.10 Help center
- Automatic chat that answers from our FAQ and docs (trained on our own content), hands over to a live agent when one is
  online, and offers a support ticket when none is. Needs an AI provider and a chat backend (cost to decide). *Question 6.*

### 3.11 Security · ✅ forms BUILT 2026-10-25 (12 minimum on sign-up and reset); founder: set Supabase minimum to 12
- Passwords: 12 characters minimum. Two places: our sign-up/reset forms (I change), and Supabase → Authentication → Providers →
  Email → Minimum password length = 12 (you change; it's the real lock).

**Phase 3 answers (founder, 2026-10-25)**
4. Prorated upgrade window: **30 days** (countdown from purchase).
5. Stamp both fingerprints. It's still **one certificate and the same proof download** (manifest .txt + .ots + how to verify):
   the one manifest simply lists two fingerprints (the original the user keeps, and the copy CTA stores), and the single Bitcoin
   timestamp covers that manifest. No extra certificates or files.
6. Help chat moves to Phase 4 (later).

---

### 3.3d Publisher-share pie + onboarding wording (founder, 2026-10-25) · ✅ BUILT
- The publisher half is one pie that must total exactly 100%: listed publishers' shares + each Self-published or
  BMI-paid writer's **Publisher share (%)** (starts at their writer split, editable, e.g. a BMI writer taking the
  remaining 20%). "None" writers add 0. Same treatment as writer splits: ⚠️ on exports, blocks registration, holds
  health below 100%. Running total in Publishers. Shared rule: `publisherPie` in readiness.ts. Exports unchanged.
- Onboarding Embed Defaults and Catalog Profile steps stress filling in as much as possible (add the rest later), with
  a "Profile N of 12 filled" progress line. Founder welcome message unchanged.

## After Phase 3 (founder, 2026-10-25) · ✅ BUILT
- Personal Branding add-on on every plan ($13.99/year): split sheets and the contracts they make; Catalog Management still includes it.
- Embed clarity: errors pop up and scroll into view (Ctrl+Enter always answers); checklists say exactly what happened (embedded, downloaded, stored in My Catalog); "Save to My Catalog"; ticking AI Protection opens its $2.99 checkout after saving.
- Disclaimers: one file (src/lib/disclaimers.ts) shown in every footer, under each workspace tab, beside exports, the Contract Generator, brand kit, split sheet signing, AI certificates (page, PDF, verify page) and badges; Terms of Service §7–15 added (no advice, no affiliation, contracts and generator, metadata/registrations/exports, AI certificates, branding materials, third parties, disputes between users, indemnification) and §16 liability excludes lost royalties. **Lawyer to review before launch.**
- Founder to-do list: PLAN-founder-todo.md (GitHub + Admin → Plans), since the Claude Doc shows "browser not supported" for the founder.

## NEXT (after Phase 3): Pre-distribution health analysis (founder idea, 2026-10-25) · ✅ BUILT 2026-10-25 (PLAN-pre-distribution.md); Phase 4 order: PLAN-phase4-order.md (awaiting approval)
A "This song isn't released yet" box on a song routes it to a **Release checklist** inside the Song Health Checklist,
and the Royalty Health Report gets a pre-distribution reading alongside it: what to have ready before distributing
(codes, credits, splits signed, metadata embedded, registrations that can happen before release) instead of marking
it down for things only a released song can have. Plan to write and approve before building.

---

## PHASE 4 — Admin, team and future plans (plans to write, then build)
- **Pre-launch milestone list** in Super Admin (Task Bank, super admin only), seeded with everything I've asked you to remember:
  switch SITE_URL to camethroughaudio.com · remove the passcode gate and `noindex` · Cloudflare move before Dec 11 (extended 2026-11-03; cron jobs,
  Stripe webhook URL, secrets) · Stripe live lookup keys + Terms/Privacy links in Checkout + support/receipt email = billing@ ·
  STRIPE_TAX on once Stripe Tax is active · turn off Stripe's own renewal emails · lawyer review (contracts, blueprints, AI
  certificate wording, authorisation agreement) · grant launch gifts · new app icon · SX Direct + MLC Portal rep logins ·
  re-run Lovable security scan · run db-check.sql and every missing migration · create billing@ mailbox.
- **The Terms wording still needs attorney sign-off** (2026-12-07): the section 7 and section 20 wording that badges,
  awards, status eagles, share cards, Royalty Health Checks, AI Protection Certificates, split sheets and every other
  tool, diagnostic and template are not literal promises of payment and not legal, financial or tax advice, and the
  all-caps operative sentences in sections 15, 16 and 20 now shipped for conspicuousness, are our own drafts. No lawyer
  has reviewed them, so none of it is settled: treat the limitation of liability as **undecided until that review is
  recorded here**, and change the copy the moment the review lands.
- **MLC composition data lookup:** part of the Super Admin plans once the company passes **$4,000 in earnings**
  (founder, 2026-12-05). The MLC's Data Access Hub membership is the only authority for a work's registration, so until
  it is active every song result is **Not yet verified** — never "check with The MLC" — and the field offers **Add your
  official catalog**, pointing at Confirm with your agency. A work on the member's own uploaded agency list reads **Verified
  in your agency list** in the meantime: that is the agency's own export, not our guess.
- **Company outreach kit:** contracts and email templates for labels, music-tech and music-creation companies (mutual NDA,
  partnership/referral agreement, co-marketing, data-sharing addendum, sponsored badge licence, pilot agreement, API/integration
  agreement, letter of intent) plus cold, follow-up and demo-invite emails. Signed from Super Admin with the block in 3.9.
- **Market Research team** (new department): weekly industry news digest, monthly society-policy review (ASCAP, BMI, SESAC,
  GMR, The MLC, SoundExchange, HFA, global PROs) with "what changes for us" notes, quarterly competitor and pricing review,
  milestones and owners; second plan for **AI protection research** (new tools, partners, standards like C2PA, legal updates).
- **Admin calendar:** private super-admin entries, department calendars shared within each department, leads see each other's,
  super admin sees all, and a new **Project Manager** role that sees every team.
- **First employees** (registrations + live chat): one queue where they can pause a registration, answer a chat, then resume;
  virtual handbook, tutorial videos, searchable answer library.
- **Beta testing:** 2 weeks, Mon–Thu 12–2 PM; lifetime membership as compensation; agreement sent from Super Admin; **Grant
  lifetime access** (any tier) for Super Admin and the Head of Marketing; a tester checklist page (worked / didn't / notes); a
  tier-by-tier test plan proving each tier sees only its features.
- **Department plan generator:** tasks → metric goals → milestone deadlines → progress bars; each 100% task earns a badge.
- **Task priority, alerts and sign-in celebrations (founder, 2026-10-25) — ✅ APPROVED and BUILT 2026-10-25** (migration 20261025120000; hourly cron POST /api/public/cron/task-reminders with the CRON_SECRET bearer):
  - Every Task Bank task gets an **importance level** (Top priority · High · Normal · Low), an optional **deadline**, an
    **owner** (one staff member) and a **completed** date (migration: additive columns on `department_tasks`).
  - **On sign-in to Admin**, in this order: (1) any **Top priority** task assigned to you (or your department) that isn't
    done opens a full-screen alert first: red bar, the task, its deadline and time left ("due in 3 hours" / "2 days
    overdue"), a short alarm tone, and **Open task** / **Snooze 1 hour** (snooze can't pass the deadline). (2) Otherwise a
    celebration card: your **last completed task** ("You Came Through: Closed the October books, 2 days ago") with a
    short cheer sound and confetti, then **your next task** with its deadline and importance.
  - **Reminders:** a bell in Admin with tasks due in 24 hours and overdue ones; Top priority deadlines also email the
    owner (from admin@) 24 hours and 1 hour before.
  - **Sounds:** short, original tones (no copyrighted audio), off by default for people who prefer reduced motion,
    with a mute switch in Admin; never autoplay before the first click (browsers block it), so the alert shows a
    "Tap to hear" first.
  - Completing a task can earn the department's staff badge (with the staff badge system, when it's switched on).
  - Files: migration, `TaskBankPanel.tsx`, new `AdminWelcome.tsx` (alert + celebration), `src/routes/admin.tsx`,
    a reminder cron route, tests.
- **Help chat (native, later):** our own chat window inside the site (no outside chat product), answering from our FAQ, docs,
  guides and plan pages (we feed it our content and it quotes it; nothing is trained from scratch), with live-agent handoff in
  the staff queue and, when no agent is online, an **Open a support ticket** option that links straight to the submission form
  (/contact?type=support, founder 2026-10-25). Needs an AI model API (e.g. a small, low-cost Claude model)
  for the answers; content updates go live as soon as the pages change.
  **Without an AI model (founder asked, 2026-10-25): yes, possible.** Version 1 can be a search-based answer bot: it matches the
  question's words against our FAQ and docs and replies with the best-matching answer and a link (plus "Was this helpful? /
  Talk to an agent"). Free to run and never makes things up, but it can't understand unusual wording or combine two answers.
  Start there; add the AI model later only if unanswered questions pile up (the staff queue shows which ones).
- **Contract Generator ✅ BUILT 2026-10-25 on Cloudflare Workers AI's free tier (founder: "we can just use cloudflare free").**
  Contracts tab (Catalog Management) and Admin → Company Contracts (super admins, company templates). Llama 3.3 70B in JSON
  mode picks one blueprint and fills its fields and party names; the wording is always the blueprint's own. Lists ⚠️ required
  fields still blank and "not covered by this blueprint" items. About 240 of the free 10,000 daily neurons per draft (≈40 a
  day for everyone), 10 per person per day (migration 20261025150000 logs drafts, never the description). Out of
  allowance or not set up → the 3 closest blueprints by keyword, never an error. Secrets: CLOUDFLARE_ACCOUNT_ID,
  CLOUDFLARE_AI_TOKEN (Lovable Cloud → Secrets now, Cloudflare Worker after the move).
  **Pricing (founder, 2026-10-25): $3.99 per contract on every plan, Catalog Management included** (not part of any plan,
  so everyone can get a contract at a low cost). Seeing the match is free; paying (Stripe lookup key `contract_generator`,
  one-time, Managed Payments) makes the webhook create that contract in My Contracts, marked paid (contracts.paid_purchase_id,
  service role only), which lets it be edited, sent for e-signature and kept on any plan (migration 20261025160000:
  send_contract + party insert policy + invite email accept paid contracts). Refunded before sending → locked again.
  Super admin company drafts stay free. Original plan notes below.
- **Contract Generator (founder, 2026-10-25): growth plan, no paid AI for now.** Catalog Management add-on, plus a free
  version for Super Admin (company signature block from 3.9, Georgia law). They describe their situation and a new contract
  opens in the normal contract editor (sign at the bottom, then Send), with the lawyer-review disclaimer on every draft.
  - **Version 1, no AI (free to run):** a guided **Contract Wizard**. Plain questions (Who are you? Who's the other side?
    What's being exchanged: a flat fee, a percentage, rights, a credit? For how long? Which state?) pick the right blueprint
    from the 77 and fill its fields; extra answers switch on optional clauses from a clause library built from the existing
    blueprints (producer royalty after recoup, sample clearance, work for hire, exclusivity…). Never makes up terms; it
    can't handle a situation no blueprint covers, so it says so and suggests the closest one.
  - **Version 2, AI (later, when revenue covers it):** the same flow, but they can type their situation in their own words.
    The AI gets our blueprints, guides, FAQ and glossary as reference every time (no training needed; edits go live at once),
    is told never to invent terms and to ask when something is missing. Same provider and key as the help chat. Pay per use,
    no monthly fee: about $0.15–0.30 per contract on Claude Opus 5.5 (Sonnet 5.5 about half). Suggested price **$3.99 per
    contract** (about $3.40 after fees); a $3.99/year unlimited plan would lose money on busy users.
- **Employee badges:** the 33 staff badges rendering now, then milestone badges per department.
- **Backups and rebuilding:** the code is safe in GitHub (rebuild = clone, `bun install`, set secrets, deploy to Cloudflare per
  PLAN-cloudflare-hosting). What isn't safe yet: the database and stored files. Plan: a weekly automatic database dump and
  storage copy to a private backup (GitHub Action + a storage bucket you own), a written list of every secret in a password
  manager, and a tested restore drill once before launch.

---

## Answers to direct questions in the notes
- **Representative email on the homepage?** One FAQ line, details after purchase (2.2).
- **Ctrl+Enter on Mac vs PC?** Mac uses ⌘+Enter; both already work inside the form; 3.1 makes it work anywhere and shows both.
- **Stars or green?** Both: one green pulse for "yes", then the stars (2.6).
- **Are certificates legal?** They're evidence of existence and timing, not proof of ownership by themselves (3.8).
- **Rebuild from source code?** Yes, plus the database and files backups in Phase 4.
- **Password length?** 3.11.
