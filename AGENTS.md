<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Change Only What Was Asked (always follow)

- **A message is a brief, not a rewrite** (founder, 2026-12-08): change the files the request names and the few that
  must move with them. Never regenerate, re-format, re-order or "tidy" a file nobody asked about, never run a formatter
  over the repo, never bump a dependency, and never rewrite a `PLAN-*.md`, a migration or `db-check.sql` because a
  change of your own made it look stale. A diff that touches files the request never mentioned is the bug.
- **`.env` and its siblings belong to the founder** (founder, 2026-12-08): `.env`, `.env.development`,
  `.env.production` and `.env.local` are written by the founder and the providers. Never regenerate them, never reorder
  their lines, never add, swap or "fix" a Supabase key (`sb_publishable_…`, `sb_secret_…` or a legacy `eyJ…` JWT). A key
  that comes back as a legacy JWT is an outage, so leave the file exactly as found.
- **When a change really does reach further**, say which extra files and why in the reply, and make the smallest diff
  that keeps the branch working. A "Work in progress" commit that carries files the request never mentioned is the
  thing to stop, not a side effect to accept.

## Every Signature Is One Cursive (always follow)

- **Every signature is set in Dancing Script** (founder, 2026-11-16): the legible cursive approved for the company
  block on 2026-10-25 is the signature font everywhere it appears — a typed name in an input, the name shown after it
  is given, the company block, a member's contract, a split sheet, a block agreement built from a template, and a form
  signed in PDF Fill & Sign. Never Times italic, never a serif, never a second script, in a PDF or on screen.
- **One constant names it** (`src/lib/signature-font.ts`): `SIGNATURE_FONT` for a PDF that sets a family (`"Dancing
Script"`), `SIGNATURE_CSS` for the screen, `SIGNATURE_FILE` for the `.ttf` a PDF embeds. `contract-blueprints.ts`
  re-exports `SIGNATURE_FONT` for the code that already imported it there. Use the constant; never type the family name
  into a component, a template or a PDF helper.
- **Fallbacks keep working, they never stand in** (founder, 2026-11-16): if the font file cannot be loaded, a PDF finishes
  in Times italic rather than failing the download, and a document with no signature is unchanged. That fallback is an
  accident, not a choice: a surface that prints Times italic while the file is present is a bug.
- **The signature has to stay readable**: it signs a legal document, so the approved hand is the legible script, not a
  decorative one. Don't swap it for Great Vibes, Allura, Sacramento or a drawn PNG style without the founder asking.

## Nothing Is Official Until It's Approved (always follow)

- Never write a number, allowance, limit, price, date or promise into the product, the plan chart, a Stripe product
  description, a policy document, an email or a support script as if it were settled unless the founder has approved
  that exact value (founder, 2026-11-05). Propose it in a plan document, mark it **undecided**, and wait.
- Anything shipped that the founder has not confirmed is a **draft, not an entitlement**: say so plainly, keep the copy
  free of the unapproved value, and change it the moment the decision lands. Where a value is approved, keep it in one
  constant and quote it everywhere; where it is not, the copy does not carry it at all.
- Current example: **WAV master storage**. Embedding and downloading a WAV is unlimited; how much we store, and whether
  we charge for it, is not decided. No GB figure and no "unlimited WAV storage" claim is official yet.

- Keep metadata embedding in a browser-safe utility using browser-id3-writer; the uploader creates local MP3 downloads without changing catalog persistence or database permissions.
- Embeds never carry publisher information (no TPUB or publisher tags), nor the ℗ line or language: those stay catalog-only. PRO affiliations, IPI numbers and splits are never embedded either.
- Catalog entries fill their blanks from the profile (Embed Defaults + Catalog Profile, incl. writer PRO/IPI/share matched by name) via withProfileFilled in src/lib/artist-profile.ts; never overwrite what a song already has.
- Use shared semantic primary, accent and ring tokens for brand accents, so all controls follow the global theme.

- Paid access comes from payment-provider webhook rows (Stripe; subscriptions for yearly tiers, purchases for one-time buys) keyed by human-readable price IDs in src/lib/plans.ts (Stripe lookup keys); the client never writes them, so payment state cannot be forged.
- **A checkout return opens what was bought, once** (founder, 2026-11-07): `?checkout=success` may open the seat invite
  form, but only for an unclaimed seat on the buyer's own account and only the first time the page settles
  (`seatPrompted` in Profile and Workspace). It never re-opens after being closed, whatever causes a re-render, and a
  branding kit's return never opens it at all.
- **The owner works as each artist on their seats** (founder, 2026-11-08): the workspace switcher lists the account and
  every accepted artist on a live seat, and Embed Metadata + My Catalog follow the pick (`profile-switch.ts`, and
  `listTracks(ownerId)`); work happens at the seat's own tier, never the owner's plan. The database decides the writes
  (`20261108130000_seat-owner-catalog-writes.sql`). Every catalog read is scoped to a user id — the seat policies let an
  owner read their artists' songs too, so an unfiltered query mixes every seat into My Catalog.
- **A profile correction reaches the catalog only with a yes** (founder, 2026-11-08): `propagationPlan` counts the songs
  that gain a PRO or IPI and the ones holding a different one, and nothing is written until the member confirms; only
  those two fields move (`profile-propagation.ts`). Never turn that into a silent rewrite on profile save.
- **A buyer's plan survives the confirmation email** (founder, 2026-11-05, corrected 2026-12-05): someone who picks a plan signs up and the plan is kept for them, so nothing about the purchase reads as lost. **This project does refuse unverified sign-ins** (checked against the live project 2026-12-05): "Confirm email" is on (`mailer_autoconfirm: false`) and the provider answers a password sign-in from an unconfirmed address with "Email not confirmed", so `SignupCard` cannot sign the brand-new account in and shows the inbox screen instead — which says plainly that the plan is saved, that nothing has been charged, and that checkout opens once the address is confirmed. The confirmation link signs them in, carries `next` to the workspace, and `PlanPendingBanner` resumes the checkout there. Never put a second confirmation check in front of checkout, never ask them to pay twice, and never describe the plan or the payment as lost or failed. Turning that gate off is a Supabase dashboard decision (Authentication → Providers → Email → "Confirm email"), not a code change, and it would make the confirmation email a courtesy rather than a step. `EmailConfirmBanner` stays in the workspace as the resend and "I've confirmed" re-check; a session only exists once the address is confirmed, so it is a reminder, never a step.
- Staff roles live in public.user_roles (checked via is_staff/has_role); profile role/tier are trigger-protected from self-edits, so admin access cannot be self-granted. Admin reads go through staff-verified server functions.
- All outgoing email HTML must be wrapped with emailLayout() from src/lib/email-layout.ts — keeps branding and legal-footer compliance in one place. **Support and Help Center mail names the company, not the street address** (founder, 2026-11-10): a ticket receipt, a staff reply, a member-reply notice and the ticket pages carry `hideAddress: true`, because those are transactional messages answering something the member started, which the postal-address rule for marketing mail does not cover. Marketing mail (and every other kind) keeps the address, so nothing else changes.
- Badge artwork is served from the Cloudflare R2 bucket (founder, 2026-11-04): the 512px web-ready copies mirror public/icons/<serious|playful>/<set>/ and public/art/clinic/ at the bucket root, and the original 4K masters stay in the bucket's separate 4k/ folder, which the app never requests. Paths stay literal in the data (badges.ts, eagle-status.ts, ClinicArt.tsx); they become a URL in exactly one place, `artUrl()` in src/lib/art-url.ts, which adds `VITE_ART_BASE` and swaps .png/.jpg for the .webp copy. Never hard-code the bucket address anywhere else and never render a raw art path, so the art can move again without a sweep. With `VITE_ART_BASE` unset (local dev, tests) the same paths load from public/, which is the fallback copy. The 4K masters under `art/badges-4k/` are NOT tracked in git (founder, 2026-11-04): they live only in the bucket's `4k/icons/` folder, because they are print archives that the site never loads and they bloat every clone and deploy. Re-rendering them writes to the local folder, which stays ignored. A build with `VITE_ART_BASE` set also drops `public/icons` from `.output` (`scripts/prune-served-art.mjs`, run by `npm run build`), because a deploy that reads the bucket should not ship 179 MB of unused copies; without the variable the folder ships as the fallback.

## Journal Stickers, Not Badges (always follow)

- **The Songwriter Journal art is a sticker set, not a badge set** (founder, 2026-11-29): the bucket's drops held 129
  files and 123 pictures. The first 21 held 17 (five `IMG_*.webp` copies were the same art as five `cta_*.png` masters),
  the second drop added 107, and one of the 124 was the same microphone badge as `lyrics-embedded` filed under
  `crowned-soundproof`, so it is gone. All 123 are listed in `src/lib/journal-stickers.ts`, joined by the eleven
  songwriter badge pictures held in `public/icons/playful/singe songwriter png/` with no `BadgeDef` (the bedazzled
  journal, the journal with headphones, the two sofa sessions, the voice memo, the guitar, playlist placement, placement
  locked, the gramophone, the vintage radio and the diamond songbook), which are stickers now too — 134 in all — and served at
  `/journal stickers/<slug>.webp` — one folder name in the bucket and in `public/journal stickers/`, which is what a
  preview serves when `VITE_ART_BASE` is unset. `scripts/upload-journal-stickers-r2.mjs` (run by the founder, like the
  royalty health rename) puts them there and deletes the older `songwriter journal/` and
  `icons/playful/songwriter journal/` folders once the new one verifies, so the art lives in one place.
- **A name describes the picture, not the file it arrived as** (founder, 2026-11-29): several dropped filenames named a
  different object than the art — `03_iced_private_jet_airplane.webp` held headphones, `02_floating_gold_crown.webp` a
  money bag, `03_platinum_vinyl_diamond_center` an hourglass. Twenty-one pictures were renamed after what they show
  (`iced-private-jet`, `gold-watch`, `diamond-vinyl`, `crystal-butterfly`, `gold-microphone`, …), so a sticker is never
  listed under a word its own picture does not show. Read the picture before naming one.
- **Nothing awards a sticker**: no `BadgeDef`, no `metric`, no `goal`, no `every`, no pop-up, no shelf. A journal sticker
  is something a member places on a cover or a page in the Songwriter's Journal. Never wire one into badges.ts,
  badge-rules.ts or the Badge Protocol queue to make it "live" — a picture being in the bucket is not a badge.
- **Every sticker is transparent, 512 × 512 and under 120 KB**, the same file rule as badge art. The ten `image_*` files
  that arrived as square RGB JPEG-style renders with a white box behind them were un-matted from their edges (the white
  lettering inside the art is untouched) before they shipped.
- **The pink/magenta fringe is recoloured, not cut away** (founder, 2026-11-29): 72 of the 107 second-drop pictures arrived
  with a pink or magenta rim sitting _inside_ the white sticker outline, and a few carried pink sparkles too. Pink is part
  of no palette here (gold, silver, cobalt, black, white), so those pixels became white — the sticker's own edge — and the
  outline stays whole. Never delete the fringe instead: that punches a ragged hole in the border.
- **One path rule**: `journal-stickers.ts` holds the literal `/journal stickers/<slug>.webp` and `artUrl()` is still the
  only place that knows the bucket. Never hard-code the bucket address, and keep the repo copy so local dev and tests
  render.

## Songwriter's Journal (always follow)

- **The Journal is free and it has its own workspace tab, fourth and before Split Sheets** (founder, 2026-12-07,
  replacing the earlier rule that kept it inside Contracts & Blueprints): one book per member, four themes, a table of
  contents and a page per song. **The book is named `"<Artist name> Hits"` by default** (founder, 2026-12-07, e.g.
  "Karma Came Hits", or "My Hits" with no artist name) and the member can rename it with the pencil; `journalTitle()`
  owns the default, `legacyJournalTitle()` is only for the one-time rename of a book created as "<Name>'s Songwriting
  Journal" in `ensureBook`, and a member's own rename is never overwritten again. Never put it behind a tier — it is a Free
  feature in the plan chart (`PLAN_FEATURES`) and opens for a Free account like any other tab. Deep links that still
  say `?tab=learn&journal=…` open the Journal tab, and the Journal's own addresses use `?tab=journal`.
- **The profile setup opens for every plan, Free first** (founder, 2026-12-09): the walkthrough in the workspace is no
  longer gated on `hasTier(tier, "plus")`, because the Genesis Crown is claimed on its last step and a Free account that
  never saw it held no badge at all. It opens on the first visit with no saved setup, before `FreeStartChooser`, which
  waits (`!onboard?.done`) instead of stacking over it. Its last button says "Save & finish setup" where the plan cannot
  embed (`canEmbed`).
- **A free member picks their first door** (founder, 2026-12-07): the first time a Free account opens the workspace,
  `FreeStartChooser` names what is actually free — the Journal (with "Write a new song"), a Royalty Health Check and
  signing a split sheet — and nothing moves until they click their choice. The choice is remembered per account in that
  browser (`cta.freeStart.<id>`), so it is a welcome, not a recurring prompt. When a free member's Royalty Health Check
  finishes, the workspace opens the Journal once and says the report is saved; never auto-open a paid tab or a checkout
  from either path.
- **The circled day is saved by its index** ("0"–"6"), never the letter (founder, 2026-12-07): the first build stored
  the letter, so tapping T lit Tuesday and Thursday together and the column's check allowed only one of `'M','T','W','F','S'`.
  `weekdayIndexFromStored` reads both and `saveSong` falls back to the letter only where the widening migration is
  missing. `20261207150000_journal-day-circles.sql` was applied to this project on 2026-12-07 (the constraint accepts
  `'0'`–`'6'` and the old letters), and a Thursday saved as `'3'` now comes back selected after a reload; a new
  environment still needs that migration before Tuesday and Thursday can be stored apart.
- **Sticker decals sit above the cover and page** (founder, 2026-12-07): the layer is always `pointer-events-none` with
  each sticker and its toolbar `pointer-events-auto`, so a decal can be picked up wherever it was left and drag, resize
  and rotate still reach it. Keep the cover's tall empty space (`min-h-[440px]`, `sm:min-h-[560px]`) for them. **A page
  decal decorates the lyric page itself, not a box beside it** (founder, 2026-12-07, replacing the `h-64` sticker area):
  the page layer covers the lyrics column and passes `overlay={false}`, because the words must stay clickable — its bar's
  × or Escape deselects. The sticker bar is **movable (grip) and minimizable** (its folded state is remembered in
  `cta.stickerBar`), so it never parks over the same lyric twice. A member's own cover colour is saved in their account
  metadata (`journal_cover_custom`, plus   `journal_cover_saved` for three), and the swatch row stays one line on the cover view. **The picker saves only the
  colour the member settles on**: the native input hands over a colour on every frame of a drag, so `applyCustom`
  previews each step on the cover and writes the account 600 ms after the last one (`saveCustom`). Saving every frame
  filled all three saved swatches with three shades of one colour (founder, 2026-12-07). A colour already in the row
  keeps its place instead of being duplicated, and choosing a preset clears any save still pending.
- **Every entry has a demo room: a beat or a piano loop, and up to twelve stems** (founder, 2026-12-07): a page's demo
  lives beside the piano in the same `lyrics_json` (`lyrics_json.demo`, normalized by `normalizeDemo`), so one save
  carries words, ideas and the demo together. The bed is either an uploaded instrumental (the writer downloads it back
  with its signed URL) or a saved piano idea looping for 1–15 minutes (`MAX_PIANO_LOOP_MINUTES`); stems are microphone
  takes or the loop bounced to a stem, capped at 12 (`MAX_DEMO_STEMS`). Audio never travels through a server function:
  `createJournalMemoUpload` issues a signed upload into the private `journal-memos` bucket for an editor, and `readPage`
  hands every accepted co-writer and producer a short-lived signed URL, so they hear the whole idea. **The bed is swapped
  in place** (founder, 2026-12-07): with a bed set, an editor gets "Change the bed", which opens the same beat/piano
  chooser and replaces the bed on save — never make them Remove first, and never touch the stems, which stay on the page
  through the swap. Stems are microphone takes recorded through `MediaRecorder` and stored beside the words; a
  hollow-looking stem card means its signed URL did not come back. The save validator
  in `journal.functions.ts` must carry `demo` (a plain `z.object` strips it); the bucket's allowed MIME types must keep
  `audio/wav` and `audio/x-wav` or a WAV beat fails the signed upload with a bare 400.
- **The demo room is the Pocket Studio Session console** (founder, 2026-12-07): layered smoked glass
  (`rgba(15,17,22,0.78)` with a 16px blur, a Platinum hairline at 14% and the inset top highlight), a gold-rimmed bed
  lane, a deeper `rgba(11,11,11,0.65)` Booth & Mic Rack drawer with metallic corner accents, and the rack's status LED —
  gold *Standby · ready to track*, a pulsing gold *Count-in · get ready* and a red glowing *On air · recording* with a
  segment meter. Rack settings fold into that drawer, summarized as `1.8× · 140 MS · STUDIO`. Lane waveforms are
  `waveformPeaks` of the decoded buffer drawn as one SVG strip with a single white playhead; that strip only reads
  `buffersRef`, so playback, sync offsets, the export and the memo bucket stay exactly as they were. Interactive pills
  are frosted white with Cobalt text; cobalt is never painted as a fill on the black console.
- **The demo room is a small studio desk, and its numbers live in `src/lib/demo-studio.ts`** (founder, 2026-12-07):
  a take is captured dry — `vocalConstraints(false)` turns echo cancellation, noise suppression and auto gain **off**,
  because the browser's call-processing chain is what made vocals thin and quiet — and it runs through the vocal chain
  in `buildVocalChain`: input gain 1.8× (a *Mic gain* slider, 1–4×), an 85 Hz high-pass, a 3.5 kHz presence peak
  (+2.5 dB, Q 1.2) and a compressor at −18 dB / 12 knee / ratio 4 / 3 ms / 150 ms. `MediaRecorder` records that
  processed stream at 256 kbps (`VOCAL_BITRATE`), never the browser's 32–64 kbps default. **Speaker mode · echo guard**
  is the one switch that turns `echoCancellation` back on, for a writer recording without headphones; the badge beside
  *Record a stem* recommends headphones. Never record `getUserMedia({ audio: true })` here again.
- **A take is aligned by its offset, and the export is offline** (founder, 2026-12-07): the *Sync* control sets 0–300 ms
  (`MAX_LATENCY_MS`, with a 140 ms Bluetooth preset and *Auto-calibrate* reading the device's own reported output
  latency), the chosen value is saved on the stem as `offsetMs`, and every playback and render starts that track that
  many milliseconds in, so the vocal lands on the beat. **Export Full Demo** replaces the old real-time bounce: it
  renders the bed and every audible stem through `OfflineAudioContext` (`renderMix`, honouring each fader, mute, solo,
  latency offset and FX) and writes a 16-bit 48 kHz stereo WAV named after the song (`demoTakeName`). Never bounce in
  real time, and never export the stems as separate files from this button. **The unsaved take is in the mix
  before it is saved** (founder, 2026-12-07): the card's own Play button plays the bed and the take together from 00:00,
  *Play the idea* and *Export Full Demo* include it (`PENDING_ID` is pushed through `mixTracks` and `mixLength` exactly
  like a stem), and the *Save stem* button pulses gold until the take joins the twelve. **Recording unlocks audio inside
  the tap**: `beginRecording` calls `ensureCtx()`, resumes it, plays a silent buffer and starts `loadAll()` before the
  count-in, because iOS refuses an AudioContext started after the countdown and the bed must already be decoded, or the
  take records over silence.
- **The mixer is per card: a 0–125% fader, M and S, and an FX preset on vocals** (founder, 2026-12-07): the bed opens at
  80% (`BED_DEFAULT_VOLUME`) and stems at 100%, so the voice sits on top. `audibleTrackIds` owns solo/mute (a soloed
  track silences the rest, and a muted solo silences everything) and `buildStemChain` owns the presets — Raw, Clean
  Studio, Warm Rap/Vocal and Wide Chorus (delays plus a generated room in `reverbImpulse`). Faders apply to the running
  graph; they are session state, not saved with the page. The take's `offsetMs` is the only mixer value that persists.
- **A piano idea loops on request** (founder, 2026-12-07): the idea row carries a loop control and a shared 1–15 minute
  choice. `JournalPiano` repeats its own engine, and the demo room renders its bed from `renderPianoIdea` (the same
  voice, offline) so a loop can sit in the same mix as a beat and the vocals.
- **The reference piano is a full 88 keys and it remembers what it hears** (founder, 2026-12-07): A0–C8
  (`pianoKeys()`), scrolling sideways and opening on middle C. It is played with a pointer only — the QWERTY letters on
  the keys and the hidden computer-keyboard shortcuts were removed (founder, 2026-12-07: they were confusing). The keys
  of the chosen root and mode are darkened on the white keys and gold-edged on the black ones, and a gold dot marks the
  root in every octave, so the scale and the tonic both read at a glance. **A key with no accidentals is handled
  separately** (founder, 2026-12-07): C major, A natural minor and the modes on those seven notes use every white key,
  so darkening all of them says nothing — there the keybed stays bright and the legend reads "No sharps or flats".
  `keySignature()` decides it, `rootPitchClass()` places the dot, and both live in `journal.ts`. The octave arrows move
  exactly one octave (`WHITE_PX * 7`, never 12 white keys), and **the chord pads follow the octave in the middle of the
  keybed** (`transposeChordPads`, folding any note that would leave A0–C8 back inside it), so a progression plays in
  whatever octave the member has scrolled to; the pads header shows that octave. **Keys light when they sound** (founder,
  2026-12-07): pad chords and played ideas fill their keys gold through `activeNotes`, so the progression is visible under
  the hands. **Key labels are a choice** (founder, 2026-12-07): *Root only* is the default and names the chosen root with
  its octave on every root key (D1…D7 in D major), never C on every octave; *Note names* names every key as the key spells
  it (`keyNoteNames` — Bb in F major, C# in D major), and the chord pads take their names from that same array, so the
  pads and the keys always agree. **A key is spelled by degree** (founder, 2026-12-07): `scaleSpelling` names the seven
  notes on their own letters, so F# major's seventh is E# and C# major's seventh is B# — its pads read E#° and B#°, not
  F° and C°. The root picker offers the twelve keys as they are written (Eb, Ab, Bb, never D#, G# or A#), `normalizeRoot`
  maps an old page's sharp name onto its flat equivalent on load, and every spelling the speller can produce has a
  `PITCH_CLASS` entry. **A piano
  loop stops for real**: the visible *Stop loop* pill (and the row toggle) clears the loop timer, cancels every pending
  note start in `ideaTimersRef` and silences the player, so a stop is not just "no next pass". Record captures the
  notes played on the keys and the chord pads into a named idea that replays, and ideas are stored in the page's own
  document (`lyrics_json.piano`, normalized by `normalizePianoIdeas`, max 12 ideas / 160 notes), so one save keeps the
  words and the progression together. The save validator in `journal.functions.ts` must carry `piano` and each idea's
  `tone` — a plain `z.object` strips them and the idea or its sound is silently lost. The vocal memo strip sits above
  the piano, kept slim.
- **The piano is one sampled grand with four studio tones** (founder, 2026-12-07): `piano-audio.ts` is the only piano
  engine — the Reference Piano, the demo's piano bed and the offline render all play it. Notes come from the FluidR3
  acoustic grand on jsDelivr (`piano-samples.ts`), one sample every three semitones, decoded into a shared cache and
  preloaded in the background, so the first note is never kept waiting. The soundfont names black keys by their flat
  (`Db4`, `Gb1`), never their sharp — a `Cs4` request is a 404. Tone presets live in `piano-tone.ts`: Steinway Grand
  (default), Warm Felt / Soul, Dark Trap / Melodic and Bright Pop / Gospel, each its own EQ, filter, width and room,
  all through one glue compressor at −16 dB / 2.5 / 15 ms / 200 ms. The chosen tone is saved on the idea and replayed
  with it, so a loop opens sounding the way it was written; *Piano Tone* pills sit in the piano's own controls.
  Pianist perspective is `panForMidi` (−0.25 at the bass to +0.25 at the treble, middle C centred) and a note is
  released over a 0.42 s damper (`DAMPER_RELEASE_SEC`), never cut off. **The piano must always sound**: if the CDN is
  unreachable or a sample has not arrived,   `modelVoice` plays layered harmonics plus a hammer thump through the same
  tone chain, so no network state leaves a silent keyboard. **The chord pads are
  that same instrument**: `playPad` calls the piano's own `startNote`/`releaseNote`, so a pad
  plays in the selected tone, records into an idea exactly like keys, and must never grow a
  second voice. Every voicing, and its root an octave down, stays inside A0–C8 (a test pins this). Never replace the scheduler with the sampler's own clock:
  `playIdea` still fires every note at its saved millisecond offset, which is what keeps tempo and sequencing exact.
- **The count-in starts inside the tap, from one shared hook** (founder, 2026-12-07, fixing silent clicks in Safari and on
  iOS): `useCountIn` (`src/hooks/useCountIn.ts`) is the only count-in the piano idea, the voice memo and the demo stems
  use. `begin()` is called synchronously in the click, before any `await` — Safari only lets an AudioContext start from
  a user gesture, and a context built after the microphone permission stays suspended. The caller awaits `finished`
  after the mic or engine work; `cancel()` aborts before capture. Never create the audio graph in `playCountIn` after an
  await, and never copy the count-in block into a fourth recorder.
- **A beat uploads at up to 50 MB, and the picker names MP3 and WAV** (founder, 2026-12-07): `MAX_BEAT_BYTES` with
  `createJournalBeatUpload` (the memo upload keeps its 10 MB cap), and the `journal-memos` bucket's own limit is 50 MB
  (`20261207200000_journal-beat-uploads.sql`, applied 2026-12-07) — a three-minute WAV is ~30 MB, and storage refused it
  with a bare 400. The file input reads the `File` before clearing its value (Safari drops a blob whose input was reset
  in the same tick).
- **A preset cover is drawn in the cover's own ink** (founder, 2026-12-07): `COVER_ART` in `src/lib/journal-cover-art.ts`
  holds three sets — Awards (trophy, laurel, medal, spotlight), Studio (microphone, faders, cables, headphones) and
  Doodles (swirls, sparkles, hearts, notes) — chosen from the Decorate bar beside Stickers, with *Plain* for none. The
  art is drawn as SVG in `theme.ink`/`theme.accent` (`JournalCoverArt.tsx`), never a picture with its own colours, so
  changing the cover colour recolours it. Keep it a ceremony's *shape*, not a show's logo. The pick is saved with the
  account in `journal_cover_art` beside the colour; an unknown id reads as a plain cover.
- **The journal names itself above the book, and the title sits at the top of the cover** (founder, 2026-12-07):
  "Came Through Audio · Songwriter's Journal" is a line above the cover card, the book title is the first thing on the
  cover (no tagline under it), *New song* is a single round **+** at the right of the title, and the book title +
  *Index* label open the index section below (the *Open the index* button is gone: the heading is the way in). The cover colour picker is a `<label>` wrapping the real colour input (a hidden input clicked from
  script does not open the system picker in every browser). The sticker drawer is a row under the colour swatches
  (`JournalStickerLayer` gets `hideBar` + a controlled `drawerOpen`), so nothing floats over the journal.
- **Every beat can have its own public page** (founder, 2026-12-07): `producer_beats.public_slug` is made once at listing
  (`beatSlugFrom`) and never regenerated, `cover_r2_key` holds its art in the private `producer-beats` bucket, and
  `is_public` is the producer's switch. `/beat/$slug` is signed-out (`getPublicBeat`, no auth middleware, service-role
  read) and shows only a beat that is **both** `is_published` and `is_public`; it exposes the signed preview and cover
  links, the three prices and a sign-in CTA — never a storage key or the store around it. The share link is
  `SITE_URL/beat/<slug>` (`beatShareUrl`), shown on the producer's own card with a copy button. **`/beat/` is on the
  staging passcode's open list** (`__root.tsx`, beside `/share/`): a stranger pasting that link has no passcode, so
  leaving it out dead-ends the one page built to be shared. The gate is `/beat/<slug>` alone — the server read still
  returns `null` for anything not both published and public, so opening the path shares nothing else.
- **A beat's cover can be a sticker, and the producer still chooses** (founder, 2026-12-09): the cover in "List a
  beat" stays optional. The producer uploads their own picture, picks any journal sticker (`BeatCoverPicker`), or leaves
  the beat with no cover, and an edit can remove the one it had. A sticker choice is stored as `~sticker:<art>~` in
  `cover_r2_key` (`stickerCoverValue` in `src/lib/beat-cover.ts`), never as a bucket key, because the database checks
  that a cover sits under the owner's own folder; only a path in the sticker set is read back (`stickerCoverArt`). The
  beat page, the store cards and the form draw it through `ArtImage`, and `/beat/<slug>/cover` redirects to the
  sticker's own art so a link preview still shows a picture. Never make a sticker cover a badge, a count or a paid
  feature.
- **A beat link previews as the beat** (founder, 2026-12-07): the page's `loader` reads the beat before render, so
  `head` (`src/lib/beat-preview.ts`) writes its own `<title>`, `og:`/`twitter:` title, description and cover image —
  a crawler never runs the page's JavaScript. The preview picture is `/beat/<slug>/cover`, a server route that streams
  the cover from the private bucket only for a published *and* public beat (404 otherwise), because a signed storage
  link expires and leaves a broken card behind. A beat with no cover art gets no picture at all. The signed-in CTA
  deep-links to `/workspace?tab=journal&journal=beats&beat=<id>`, and `BeatHub` scrolls that card into view and opens
  its license sheet (never on the producer's own listing).
- **Every recording tool counts in, and the count-in is one small pill** (founder, 2026-12-07): four clicks, two clicks
  or off, cycled with one tap (`CountInBadge`) and remembered in `cta.countIn`; the clicks and the visual 4-3-2-1 come
  from `playCountIn` in `src/lib/count-in.ts`, so the demo stems, the voice memos and the piano idea all start on the
  same clock and a take never catches the breath before it. The capture starts after the last click; cancelling the count
  stops the take before it begins and closes the mic.
- **A beat picker names MP3 by extension as well as by type** (founder, 2026-12-07): `accept="audio/*"` greyed an MP3 out
  in the founder's picker, so the "Add a beat" and "List a beat" inputs use `BEAT_FILE_ACCEPT` and validate with
  `BEAT_FILE_EXTENSION` (both in `src/lib/journal.ts`). The private `journal-memos` bucket accepts the matching types —
  `audio/mp3`, `audio/x-mpeg`, `audio/flac`, `audio/aiff`, `audio/opus` and the WAV aliases — added by
  `20261207190000_journal-memo-more-audio-types.sql` (applied 2026-12-07), because a type the bucket refuses fails the
  signed upload with a bare 400.
- **The demo bed starts with every take, and it stops with the take** (founder, 2026-12-07): recording a vocal stem over
  a *piano loop* used to play nothing, because only a `beat` bed was started; `beginRecording` now calls `startBed()` for
  any bed, and `stopRecording` calls `stopBed()` so the take ends in silence. The bed is the floor of the performance —
  never mute or skip it while a stem records.
- **A "comment only" co-writer is read-only everywhere on the page** (founder, 2026-12-07 co-writer pass): they read
  the words, play the piano ideas, hear the bed and every stem, and leave margin notes — and the page never offers them
  a pencil. `page.canEdit` (owner or `edit`) hides *Save page* (replaced by "Read-only · you can leave notes"), the
  add-block and remove-block buttons, *Record idea* and the idea deletes, the voice-memo mic, the demo's record/bounce
  and *Change the bed*, and the page sticker bar (`readOnly` on `JournalStickerLayer` keeps the decals visible but drops
  the toolbar). The server checks are still the lock; a disabled control is only the honest face of that check.
  An `edit` co-writer gets the whole editor, and saving a lyric line writes the owner's page.
- **A long email in the writers list must not widen the page** (founder, 2026-12-07): the collaborator rows use
  `truncate` (`white-space: nowrap`), whose min-content widened the single-column journal grid to ~472px on a 392px
  phone and clipped the lyrics. Both columns of `grid lg:grid-cols-[1fr_280px]` keep `min-w-0`; any new grid holding a
  truncated string needs the same.
- **The free-start welcome never opens over the Journal** (founder, 2026-12-07): a member who arrives on
  `?tab=journal` or a shared `entry=` has already picked a door, so `workspace.tsx` marks the welcome seen instead of
  dropping it over the song they came to read. It still shows to a Free member who lands on a locked tab.
- **A song is private until an invite is accepted.** An invite names one song, carries an email, a proposed share and a
  permission (`edit` or `comment`), and grants nothing until the invited account accepts it. Shares on a song must sum to
  100 or less. The owner and accepted co-writers can listen to shared memos and read margin notes; only `edit` lets a
  co-writer change lyrics. The server checks every call (`journal.server.ts`) and RLS is the second lock — never rely on
  the UI's read-only state for privacy.
- **Versions are snapshots and cannot be rewritten** (`journal_song_versions`), and a song keeps at most **three memos**
  (`journal-memos` bucket, private signed URLs). Both are database triggers, so a new write path must not try to bypass
  them. The pure rules — themes, title, syllable count, rhyme engine, chord pads, prices, licenses — live in
  `src/lib/journal.ts` and are tested there; do not duplicate them in the UI.
- **The deal room holds the money on the platform, not with the producer.** Stripe Checkout funds the deal, the agreed
  amount and the 10% platform fee (`platform_fee_bps`) are recorded, and stems unlock for the writer. There is no
  marketplace Connect payout and no purchase download yet; a hosted-checkout return is what confirms payment (there is
  no webhook), so never describe a pending order or deal as paid or delivered.
- **Journal invite mail is invite mail** (founder, 2026-12-07): the co-writer invite and the producer-deal invite apply
  the same limits as the split sheet — 25 a day per sender, 6 a day per recipient, 3 per invite, `cleanInviteText` on
  sender-typed names and titles, `invite_blocklist`, and the signed opt-out footer — and are counted in `invite_sends`
  before the screen says a send went out. A blocked send creates no invite row.
- **Producer payouts are Stripe Express transfers of the recorded share** (founder, 2026-12-07): one account per
  producer, gross less the row's `platform_fee_bps` (`src/lib/payouts.ts`), released on the approved deal or the paid
  beat order with an idempotency key per row. A row never reads `paid` without a `stripe_transfer_id`, and a producer
  with no connected account leaves the money `pending` rather than failing the approval or the order.
- **The split-sheet bridge is a gate, not a generator.** The Journal shows the accepted writers and shares and sends the
  member to the existing Catalog split-sheet flow; it does not write split-sheet rows itself, because those are tied to
  a catalog track. Keep it that way until catalog songs and journal songs are deliberately linked.
- **A producer can list an instrumental already in My Catalog** (founder, 2026-12-07): "List a beat" offers "Upload a
  file" or "Use a catalog instrumental", which lists the songs whose `details.audioPath` is set. Listing reads that master
  from the private `catalog-files` bucket in the browser and copies it into the producer's own `producer-beats` preview
  path under a signed upload, so nothing big travels through a server function and the catalog entry is never changed.
  The catalog entry keeps its own master; removing the beat never removes the song.
- **Beat buyers must have a PRO and an IPI** (or none at all only when the producer leaves both blank). A preview is a
  private signed URL; the price always comes from the tier column on the beat, never from the client.

## Launch Gift (always follow)

- **The gift a release promises is the gift that signer gets** (founder, 2026-12-07): three months of Catalog Management
  is the standard, and a release that names its own terms gets those instead — the release signed by
  DrewStarproductions@gmail.com promises 30 days of Catalog Plus, so `launchGiftTerms(email)` returns it and the gift row
  carries `catalog_plus_yearly` (which `user_tier` reads as Plus). The terms live in `src/lib/launch-gift.ts`; never
  type a plan or a length into an email, `/launch-gift`, the admin panel or the row itself.
- **Launch day emails it; the signer starts it** (founder, 2026-12-04): signing and the launch send only reserve the
  gift. `launchGiftEnd` counts from the redemption, never from the signature, the email or launch day; a release's §11
  wording says the gift "start[s] on the day Participant starts the gift, which may be launch day or any day after
  it" (the earlier release signed by DrewStarproductions@gmail.com was corrected to that wording on 2026-12-07 while it
  was still unsigned).
- **`/launch-gift` stays generic until the signer's terms load** (founder, 2026-12-07): while the lookup is running, or
  for a signed-out visitor, the page names no plan and no length ("Your free launch gift", "free catalog access", "after
  its term") — the plan and length appear only from `MyLaunchGift.plan`/`.label`. Never put a default like "3 months" in
  the copy, or the 30-day signer reads the wrong gift.

## Badge Art Protocol (always follow)

- Only the founder uploads badge art to the R2 bucket (founder, 2026-11-05). No other person, and no script, puts an
  object in the bucket: staff file ideas, the founder or the Branding lead approves, the founder copies the file to the
  key the queue prints.
- **`scripts/rename-royalty-health-r2.mjs` is a one-off folder rename, and the founder runs it herself** (founder,
  2026-11-29): it puts the twelve Royalty Health WebPs in `icons/serious/royalty health badges/` under their clean names
  and deletes the `IMG_*.webp` keys they arrived as, so the folder stops carrying iPhone names. That is the founder
  moving her own files, not an exception to the rule above: she runs it with her own token, it covers this folder alone,
  and no other script may upload badge art.
- Every new badge goes through Admin → Badges → Badge Protocol (`BadgeProtocolPanel` + `badge-submissions.functions.ts`).
  Branding, Marketing & Social Media and Support submit (public.can_manage_badges); the FOUNDER or the **Branding
  department lead** approves or rejects (founder, 2026-11-08 — one named lead of one department, never a whole department
  and never another department's lead), and the rule lives in `mayApproveBadgeArt` in `src/lib/badge-protocol.ts` with
  its test. Marking the art uploaded in R2 is still the founder's alone, because the upload is: nothing uploads itself.
  Until the founder seat is claimed the first super admin may decide, so a fresh environment is never locked out. Never
  let the submitter approve their own idea.
- **Every badge picture is drawn through `artUrl()`** (founder, 2026-12-09): the profile-image choices, the welcome
  badge, the header avatar and the staff shelf in `MyRecognition` rendered their literal `/icons/...png` paths, so with
  `VITE_ART_BASE` set they asked the site for files the build prunes and drew as broken images. A badge saved as an
  avatar is stored as the literal path and becomes a URL only in `artUrl()` — never render one raw.
- **A share card never comes out without its badge** (founder, 2026-12-09): the share card loaded the badge into a
  canvas, and the bucket only answers the site's and the founder's address, so on a preview the picture was refused and
  every card was drawn blank — for any plan. Two rules now stop it. First, art is drawn with `<ArtImage>`, never a raw
  `<img>` and never a finished URL: it asks every address the picture has (`artCandidates`) — the preview's copy, the
  bucket, then the repo's originals — so the right art shows whatever the account and whatever the page. Saving a
  badge as an avatar keeps the address it was drawn from, and `artFor`/`shelfArt`/`rotationArt` return that path, not a
  `artUrl()` result. Second, on a chat preview `artUrl()` points at the page's own `/art-cdn/...` (`preview-art-proxy`,
  a server route that fetches the bucket's file), and `loadArt` asks in CORS mode — an image drawn without it taints the
  canvas and `toBlob` throws. The panel redraws once the badge has loaded and says so plainly if it could not. Never
  put a bucket address into a share-card image or draw one before it loads.
- **A picture that cannot load shows a clean plaque** (founder, 2026-12-09): `installArtFallback` tries the local copies,
  then swaps in a soft grey SVG plaque (`data:image/svg+xml`), so a missing upload never shows the browser's
  broken-picture mark. A badge's art still belongs in the bucket; the plaque is the safety net, not the fix.
- **Every badge upload has a transparent background** (founder, 2026-11-05): no white box, no solid plate, no baked
  shadow or gradient behind the art, and no cropping the glyph to fill the canvas. A badge sits on the app's dark
  surface, so anything opaque reads as a square behind it. The same rule covers badge art on the homepage and in emails.
- Naming is fixed by `src/lib/badge-protocol.ts` and enforced in the database too: lowercase words joined by single
  hyphens, starting with a letter, 48 characters at most. The web copy is 512×512 transparent WebP under 120 KB at
  `icons/<serious|playful>/[<set>/]<slug>.webp`; the 4K master is a transparent PNG at `4k/icons/…/<slug>.png`. The
  badge's `src` in badges.ts uses the same slug, and the picture is only ever a URL through `artUrl()`.
- **The founder can point a badge at different art from Admin → Badges** (founder, 2026-11-06): the row saves the bucket
  key in `public.badge_art` (`setBadgeArt`, founder-only) and every surface reads it through `checkBadges` /
  `listBadgeSettings` before falling back to the path in `badges.ts`. The file itself still goes into R2 by hand (the
  upload rule above is unchanged); the panel only records which key to request. The list also has its own "Repeatable
  badges" section, so every `every` badge, its interval and its art sit together. Every badge picture in that panel opens
  full size when clicked (`PeekDialog`, founder, 2026-11-06), so the art can be judged, approved or replaced before it
  goes near a member's shelf.
- **Some pictures live only in the bucket** (founder, 2026-11-07): `artInBucket` on a `BadgeDef` says the founder uploaded
  that picture to R2 by hand and the repo keeps no fallback copy. **No badge uses it today** (founder, 2026-11-08):
  Embedded, Lyric Locked Gold, Fully Matched and Kit On File got their 512px repo copies, pulled from the bucket into
  `public/` at the exact path their `src` names, and Double Protection turned out to be `came_double_trophy_gold.png`,
  which the repo already had. The three crown
  pictures are no longer a badge at all (founder, 2026-11-08). First Lyric Entry
  is the once-only lyric badge and keeps its own copy at `public/icons/playful/lyrics/1_first_lyric_entry_alt.webp`, so it
  draws everywhere, bucket base or not. A bucket-only tile is blank wherever `VITE_ART_BASE` is unset, which is
  local dev, the tests and any preview that leaves the variable off — the fix is a 512px copy in `public/`, which is why
  those four got one. AI Slayer used the exemption once and went blank that way, so it keeps its own copy in
  `public/icons/serious/`. A badge goes live the moment its
  file is in the bucket (drop `artPending`, never leave both), and the served copy must be the `.webp` at the same path,
  because `artUrl` rewrites `.png`/`.jpg` to `.webp`; without it the shelf shows a blank tile. `badge-rules.test.ts` names
  every bucket-only picture, so a mistyped path can't hide behind the exemption.
- Art is submitted to the private `badge-submissions` bucket and read through a signed link a super admin asks for, so a
  rejected badge is never a public picture. Art in the bucket is not a live badge: the badge still needs its `BadgeDef`,
  a real `metric` in badge-rules.ts, and one earned run before it ships (see the engineering steps in the panel).

## Founder Badges (always follow)

- **The four founder badges are a super admin's alone** (founder, 2026-11-28): Karma Came Songwriter, Lyricist, Hitmaker
  and Founder, the 512px art in the bucket's `icons/serious/CTA FOUNDERS BADGES/Founders Badges Webp/` folder, mirrored
  into `public/` at the same keys. They are declared `founderOnly` in `src/lib/badges.ts` and live in `FOUNDER_BADGES` /
  `ALL_BADGES` only — never in `BADGES` — so no metric, support badge grant or badge switch can award one. Never move
  them into `BADGES`, `BADGE_TAB`, `COLLECTIONS` or the staff Badge Reference.
- **A report claims one, and that is the only way in** (founder, 2026-11-28): Admin → Badges shows the four to a super
  admin with one text box; `reportFounderBadge` (`src/lib/badges.functions.ts`) checks `has_role(…, 'super_admin')`,
  matches the typed words through `founderBadgeForReport` (case, punctuation and spacing ignored), writes the report in
  `badge_grants`, and only then writes `user_badges`. Opening the page grants nothing, a second report changes nothing,
  and the phrase list lives beside each badge's `report` field — never inline in the panel. The panel and the shelf are
  shown from the server's `founder` flag; do not let the browser decide who is a super admin.

## Staff Panels: The HR Admin Is Staff (always follow)

- **Ask `resolveAccess`, never `public.is_staff`, before handing a staff panel to its own seat** (founder, 2026-11-23):
  `is_staff` is `super_admin`, `employee` and `department_lead` only, so an HR Admin fell through the Idea Box
  (`staff-submissions.functions.ts`), Support Scripts (`support-scripts.functions.ts`) and the Task Bank's owner list
  (`listTaskOwners` in `tasks.functions.ts`). `resolveAccess` in `src/lib/departments.ts` is the one check; never add a
  second role list beside it.
- **The database policies name the HR seat too** (`20261123120000_hr-staff-panels.sql`): the Idea Box insert,
  `team_notices` and `staff_wins` reads are `is_staff OR in_department(…, 'hr')`, and `public.user_tier` maps an HR Admin
  to `management` like every other staff role, so the workspace never shows the seat as Free.

## Staff Idea Box (always follow)

- Admin → Idea Box (`StaffSubmissionsPanel` + `staff-submissions.functions.ts`) is where any staff member sends an idea,
  paperwork, a video, music, a photo or a project to a super admin (founder, 2026-11-05). Every staff member gets the
  tab because `visibleTabs` appends it to whatever departments they hold; don't gate it to a department.
- Files never travel through a server function's payload: the server issues a signed upload URL for the submitter's own
  folder in the private `staff-submissions` bucket, and the browser uploads straight to it. Keep the path check in
  `submitStaffIdea` (`startsWith(userId)`) — it is what stops a row pointing at someone else's file.
- Limits live in `src/lib/staff-submissions.ts` and are enforced in the database too: 25 MB for ideas, photos and other,
  50 MB for paperwork, video, music and projects (Supabase's own project limit). Bigger files go as a link. A new kind
  needs its label, hint, limit, accepted types and an entry in the table's `kind` check constraint.
- Only a super admin reads other people's submissions or downloads a file; the submitter sees their own rows and the
  note left on them. Never make the bucket public.

## Billing Console (always follow)

- Refunds and plan cancellations are done in Admin → Billing (`BillingConsolePanel` + `billing.functions.ts`), not in
  the Stripe dashboard (founder, 2026-11-05). Billing, Finance and super admins only; the browser names the target and
  nothing else. Never add a second refund path.
- The server decides, every time: `requireBilling` (super_admin, or the billing or finance department, mirroring
  `public.can_see_billing`) and never more than was paid minus what already came back. **There is no fixed per-refund
  ceiling** (founder, 2026-11-05): the payment is the ceiling, because a $500-style cap blocked legitimate refunds on
  the largest orders while doing nothing about the real risk. The rules live in `refundVerdict` in
  `src/lib/billing-console.ts` with its test — never inline in a component.
- The 30-day Refund Policy window is not a wall (founder, 2026-11-05): past it a refund is still allowed and needs a
  written note, because a chargeback costs more than most refunds. **A plan cancelled past the window refunds the unused
  time only** — `proratedRefundCents` in `src/lib/billing-console.ts`, and the server refuses more than that. One-time
  purchases stay a judgement call. `refundVerdict` returns `discretionary: true` for those and the server refuses one
  without a note. Never turn that back into a hard block.
- Paid-for time is capped at five years (`MAX_PREPAID_YEARS` in `src/lib/retention.ts`, enforced by
  `withinPrepayCap`). Today every payment buys one year and early renewal only reaches a renewal inside a year, so the
  cap is a guard for a future multi-year product, not a limit anyone meets now.
- The company policy staff are trained on is `BILLING-POLICY.md`; change it in the same commit as any rule here.
- The card statement descriptor and its card prefix live in `src/lib/plans.ts` (`STATEMENT_DESCRIPTOR`,
  `STATEMENT_DESCRIPTOR_PREFIX`) and are shown in Admin → Price List (founder, 2026-11-05). Stripe keeps only the first
  ten characters as the card prefix unless a shortened descriptor is set, so the prefix is what stops the name printing
  as `CAME THROU`. Keep both an exact substring of the business name — never invent a DBA, never put a service
  description there — and keep every Stripe product name and description in `STRIPE-PRODUCTS.md`.
- Pausing is never presented as cancelling (founder, 2026-11-05): the pause dialog says the plan renews when they
  resume, Resume now says it ends the pause rather than the plan, and a member who thought a pause cancelled gets the
  prorated refund. The renewal reminder email always carries the Cancel-or-change link and that same warning.
- **A pause lasts as long as the member needs** (founder, 2026-11-21, replacing the 1–3 month pause of 2026-11-20): $1.99
  a month while it runs, billed once per month with **no end date**; resuming cancels the Vault subscription and charges a
  fresh year from that day. Pause stays once every 12 months, and only one pause is live at a time. Because there is no
  sold end date, the plan's own charge is held by pushing its trial forward (`PAUSE_TRIAL_DAYS`), topped up by the daily
  job before it gets close; never set `cancel_at` on the Vault subscription, and never let an open-ended pause be closed
  by the daily pass. The rules live in `src/lib/vault-subscription.ts` with their test — one `purchases` row per paid
  month, keyed `vault:<invoice id>` — and a Vault subscription is never a plan (no `subscriptions` row, no "your plan
  ends" email). A month Stripe cannot collect after its retries ends the pause and moves the account to the Free plan,
  never a free pause. **Cancelling the plan while paused ends the pause and cancels the Vault subscription in the same
  call** (`setCancelling`); a pause that has started cancels the plan immediately rather than at a period end, because
  ending the pause would otherwise hand back a paid tier from the trial holding it (a pause still scheduled for the
  renewal keeps the normal end-of-period cancellation, but the pause and Vault fee end now). A plan deleted in Stripe
  does the same through the webhook
  (`endPauseWithoutPlan`), and the daily pass ends a pause whose plan trial has lapsed instead of billing $1.99 for a
  pause that is not pausing. All three close through `closePause`, which ends the row **only after Stripe confirms the
  Vault subscription is stopped**: if Stripe refuses, the pause stays open (never closed with the $1.99 still billing),
  an `ALERT` is logged **and recorded as a failed `billing_actions` row** (`action: pause_alert`,
  `reason: pause_vault_cancel_refused`) so it shows in Admin → Billing as its own alert, and the webhook returns 500 /
  the daily pass retries — a subscription Stripe already reports as
  cancelled counts as stopped, so a retry finishes cleanly. A pause closed this way sends the `pause-ended` email, keyed
  `pause-ended:<pause id>` so the app and the webhook can't send it twice. The rolling trial is guarded by `pauseTrialAction` / `resumeChargesFreshYear` in
  `src/lib/vault-subscription.ts` with their test: never set `trial_end` on a plan Stripe no longer treats as trialing,
  and never charge a second year on Resume when the trial already lapsed.
- **While paused the account is Free, seats included** (founder, 2026-11-21): the catalog is read-only and every file
  still downloads — masters, artwork, lyrics, the catalog PDF and release ZIPs — while embedding, uploads, new or edited
  catalog entries, split sheets, contracts, exports, branding and AI packages are off, because `user_tier` returns
  `free` for a paused account (`20261121163000_pause-free-only.sql`, superseding the seat exception). Staff roles and
  staff plans are not the member's own plan and keep their tier. Never give a paused account a paid feature back on the
  side, and never gate a download on the tier.
- Money must be idempotent: the panel sends a fresh `requestId` per confirmed action and the server uses it as Stripe's
  idempotency key, so a double click or a retry never refunds twice. Keep that when adding an action.
- Every attempt writes a `billing_actions` row — refusals and Stripe errors included — with the actor's email. Never
  edit or delete those rows: that log is the audit trail that replaces Stripe's dashboard history.
- Stripe is called through `createBillingStripeClient`, which prefers `STRIPE_BILLING_LIVE_SECRET_KEY` /
  `STRIPE_BILLING_SANDBOX_SECRET_KEY` (restricted key: Refunds write, Charges and Subscriptions read) and falls back to
  the account key. Never widen that key to Payouts, and never put it in the browser.
- A "duplicate" refund is **verified, never taken from a screenshot** (founder, 2026-11-05): `src/lib/duplicate-charges.ts`
  reads a payment as settled, a hold, a refund or nothing, groups same-amount payments within 72 hours, and tells staff
  which one (if any) to refund. The server refuses a `duplicate` refund unless all four `DUPLICATE_CHECKS` are ticked and
  Stripe says the payment settled; a hold that never captured clears by itself (7 days typical, 30 at the outside), so
  never refund it and never tell the member to dispute it. Keep the rules and their test there, not in a component.

## Support Scripts & Ticket Routing (always follow)

- Support is its own department and owns the ticket queue (founder, 2026-11-05). `TICKET_DEPARTMENTS` in
  `src/lib/departments.ts` gives Admin → Support Tickets to Support and Billing; a **billing ticket** is one whose category
  starts with `BILLING_AREA` ("Account & billing"), the same prefix the inbox routing uses. Support sees every ticket,
  Billing only its own — enforced in `ticketScope` (`src/lib/support.functions.ts`) and again by RLS
  (`20261105170000_support-ticket-routing.sql`). Never widen Billing to the whole queue.
- The words staff send live in `src/lib/support-scripts.ts`: one catalog for every department, readable by **every** staff
  member from Admin → Support Scripts (`SupportScriptsPanel`), whatever department they hold. A new script needs its
  department, a "when to use" line and placeholders from `SCRIPT_VARIABLES`; a change to what we promise (refund window,
  proration, seats) changes `BILLING-POLICY.md` in the same commit. Staff-only wording sets `internal: true` and must
  never be sent to a member. A ticket carries its own copy of them (`TicketScripts` in `SupportTicketsPanel`): one click
  opens the queue owner's scripts — Billing's on a `BILLING_AREA` ticket, Support's otherwise — with the member's first
  name and the subject filled in. That is the shortcut, not a second catalog: the words still live in
  `src/lib/support-scripts.ts`.
- **Reply time is a typical wait, not a promise** (founder, 2026-11-05): member-facing copy says most replies go out in
  about 48 hours and that high-volume days and holidays take longer. Never turn that into "we will reply within …", a
  fixed date or a service-level guarantee, in a script, an email, the handbook or a policy page. The scorecards may keep
  an internal 48-hour target; the copy members read never promises one.
- **Holiday breaks are announced, not silent** (founder, 2026-11-05): the team takes Christmas and New Year, Thanksgiving
  and spring break off. `support-holiday-break` and `support-holiday-open-ticket` in `src/lib/support-scripts.ts` tell a
  member we are away, name the day we reopen (`{{date}}`, never a date the founder hasn't set) and give a typical wait
  of about 30 days after reopening, saying a busy week can take longer. That is timing, not a guarantee.
  `support-holiday-internal` is the staff checklist to run before each break: post it on every open ticket, switch on
  the auto-reply, and hand anything urgent to the founder before closing.

- **A reply is written on the ticket, not in a mailbox** (founder, 2026-11-08): `support_ticket_messages` holds the
  conversation (author kind, name, body, `internal`, `emailed_at`), and `replyToTicket` stores the reply, sets the
  ticket's next state in the same click (`stay` → in_progress, `waiting`, `resolved`) and emails the member the words plus
  a button that opens their own thread with the message box ready (`ticketLink`, `SupportCenter` in the workspace's
  Support tab). `resolved` is closed: the member reads the thread and opens a new ticket instead of replying. An
  `internal` note is staff-only everywhere — never emailed, never in the member's thread rows, never in the member branch
  of an RLS policy. The old `mailto:` reply link is gone; the address lives under Actions.
- **The scripts sit to the right of the message box** (founder, 2026-11-08): `ScriptRail` in `SupportTicketDetail` shows
  the queue owner's wording beside the reply in its own scroll, `suggestedScripts` opens on the three likely ones for the
  ticket's area, and inserting fills the first name and subject (`ticketScriptValues`) — the catalog is still only
  `src/lib/support-scripts.ts`. A member-facing reply may not carry a placeholder (`canSendReply` refuses `{{…}}`); an
  internal note may keep them.
- **`waiting` is a status of its own** (founder, 2026-11-08): parked on the member without pretending to be open or
  resolved. The three that shipped stay; labels live in `src/lib/support-replies.ts`, and the member sees `waiting` as
  "Waiting on you".
- **Contact Us has its own page, and Support is tickets only** (founder, 2026-11-10): `/contact` is the Help Center and
  the ticket form; the general inquiry lives at `/contact-us` and is reached from the homepage's Contact us link (and the
  email footer's Contact Us) alone. It asks name, email, one topic from `GENERAL_INQUIRIES` and the message — never the
  ticket's "Where is it?" and "What's happening?" pair or a subject of its own, because nothing is going wrong in a tab.
  It is still stored as `kind: "contact"` under `GENERAL_AREA`, so it lands in the same Admin → Support Tickets queue and
  is labelled Contact there, with the subject reading "General inquiry · <topic>". Old `/contact?type=contact` links
  redirect to it, and the workspace Support tab offers tickets only.
- **The Help Center answers before it asks** (founder, 2026-11-10): hero search over `searchHelp`, then the four
  `HELP_CATEGORIES` cards — Audio & Mastered Files, Metadata & Distribution, Account & Billing, Royalties & Payouts —
  whose answers come from `src/lib/faq.ts` and `src/lib/support-faq.ts`, never a second body of copy with its own facts.
  The ticket form sits below the answers, and once "Where is it?" is picked, up to three `deflectionFor` answers appear
  above the Subject line. A signed-out visitor still gets every answer, then the sign-in card instead of the form.
- **Neither Help Center page prints the street address** (founder, 2026-11-10): `/contact` and `/contact-us` close with the
  company name only. Import `BUSINESS_ADDRESS` for mail and legal documents, never for these two pages, so a move doesn't
  mean editing the site as well as the mailbox.
- **An escalated thread is the receiving department lead's, and a super admin's, alone** (founder, 2026-11-19): a thread
  handed to Marketing is read by that department's lead, never by its employees. `ESCALATION_DEPARTMENT`,
  `escalationDepartments` and `leadTagsFor` in `src/lib/support-escalation-routing.ts` decide who; the escalation row
  itself is the lead's notice in My Queue (`LeadEscalations`), and opening the thread marks it read. The lead's queue and
  the founder's (`FounderEscalations`) read the same rows through different tags, so one handoff is never two copies.
  `ESCALATED_TICKET_DEPARTMENTS` gives that lead the Support Tickets tab — its employees never get it — the server's
  `escalated` scope and `escalationLead` narrow it to the flagged threads, and `20261119180000_escalations-lead-only.sql`
  enforces the same split in the database. Never widen it to the department or the queue, and the member's reply stays
  Support's. The founder leads no department, so her own tag routes to no lead.

## Help Desk Answer Order: Groq First, The Native System Second (always follow)

- **Groq is the first tier** (founder, 2026-11-29): the `cta-help-desk` Worker asks `openai/gpt-oss-120b` on Groq's free
  plan with the Help Desk's own instructions and the company answers that fit the question (`buildMessages` +
  `faqContext`). Nothing local answers before it, and when Groq replies the widget asks no other layer.
- **The native system is the second tier**: `localAnswer` in `src/lib/help-desk.ts` — first the `KNOWLEDGE` list, then
  `searchHelp` from `src/lib/help-search.ts` (our FAQ, glossary, Help Center, guides, then the Help Desk's attempted
  searches). It answers only when the worker could not (no URL, 429, a timeout, a 4xx/5xx), never ahead of Groq, and the
  widget says plainly that a help-centre answer came from the help center.
- **Workers AI is retired, and nothing replaced it** (founder, 2026-11-29): the Worker has no `AI` binding, no
  `workers-ai` stage and no `stage` field in its request body; `HELP_DESK_MODEL` and
  `CLOUDFLARE_FALLBACK_LIMIT_PER_HOUR` are gone. Cloudflare's neurons stay for contract generation. Never put a third
  brain behind the help centre: a question the two tiers cannot answer ends at the ticket.
- **The desk is public**: it is mounted on every page except `/admin`, `/verify/`, `/contract/` and `/sign/`, for a
  signed-out visitor as well as a member. The Worker's own limits stay — origin lock, POST only, 500 characters and 20
  messages an hour per visitor IP, counted in the Cache API — because they protect Groq's free allowance, not
  membership. A visitor over the cap reads the help centre, not an error.
- **The answers are three sets, read by the Worker and by the fallback** (founder, 2026-11-29): the product questions
  (`help-desk-faqs.ts`, a hundred and one — the googled product set plus the © / ℗ pair, which has to be on the page
  because the chat is asked it with no matchable words), the hundred distribution searches
  (`help-desk-distribution-faqs.ts`) and the hundred streaming searches (`help-desk-streaming-faqs.ts`).
  `help-desk-context.ts` joins all three for the Worker, `deskIndex()` in `help-search.ts` indexes all three for the
  fallback, and `/faq` lists all three, because the fallback's "See all questions" link lands there. A streaming answer
  that has a next step in the app closes with a `STREAM_PLAN_OFFERS` line naming the tier that holds it, so the plans
  are offered inside the answer instead of in a price list; every one of them has to stay a fact from `plans.ts`.
  `help-desk-fallback.test.ts` runs every desk question through `localAnswer` and fails if any of them is told
  "I couldn't find that".
- `help-desk-worker.ts` holds the Worker's rules (origin lock, per-IP window, prompt, Groq model); `allowedOrigin` is
  also the tax-tables Worker's origin lock, so that file outlives any one Worker.
- **The order is code, not preference**: `askHelpDesk` in `src/lib/help-desk.ts` runs it and "the answer order" block in
  `src/lib/help-desk.test.ts` pins it — Groq's reply ends the turn, and the help centre is reached only after the worker
  fails. Never reorder those, and never let a native answer stand in front of one Groq already gave.

## Company Mail: Who Sends, Who Reads (always follow)

- **No third-party address in member-facing mail, ever** (founder, 2026-12-04): every link a reader can see or click is
  on `camethroughaudio.com` (`SITE_URL`), and so is every image. A reset mail was printing the auth provider's own
  verify address — `https://<project-ref>.supabase.co/auth/v1/verify?token=…&redirect_to=…` — under the button, so the
  one address we asked a member to trust named a company they had never heard of and carried a live token. Auth links
  now go through `authLink()` in `src/lib/auth-links.ts` to our own `/auth/verify` page, which exchanges the token for a
  session and hands over to `/reset-password`; never use the provider's `action_link`, a storage bucket address, a Stripe
  URL or any other vendor host in mail. `src/lib/auth-links.test.ts` fails if `action_link` comes back anywhere in `src`.
  A new email that needs a provider's link is a bug in the email, not a reason to print one.
- **A company letter is a super admin's or a department lead's** (founder, 2026-11-19): `companyMailboxesFor` in
  `src/lib/company-email.ts` is the one rule — a super admin writes as any mailbox, a department lead as the boxes their
  department owns (`COMPANY_MAILBOX_OWNERS`), and general staff send no outbound company mail at all. They answer inside
  the tool they already work in, a member's own support ticket above all. Admin → Email, Admin → PDF Tools and both
  servers read that list; never add a second permission check.
- **No cross-department reading** (founder, 2026-11-19): `companyMailReadScope` narrows the sent-letter log and the PDF
  email log — a super admin sees every mailbox, a lead only their department's boxes, everyone else only their own sends.
  The company inbox already works this way per department, so a Support lead sees Support mail and never Legal's or
  Finance's. A lead's own mailbox never widens to another department's.
- **Every letter records its mailbox** (founder, 2026-11-19): `outreach_emails.mailbox` sits beside `sent_by`, `sent_at`
  and `to_email` (migration 20261119200000), and `pdf_email_sends` already carries all four. The row is the audit trail:
  a failed insert is logged loudly, never a reason to say the letter wasn't sent.
- **Both caps stay on, before the send** (founder, 2026-11-19): `COMPANY_MAIL_DAILY_LIMIT` company-wide and
  `COMPANY_MAIL_SENDER_DAILY_LIMIT` per account are checked in `sendCompanyEmail` before `sendMail` runs. They are the
  domain's protection, so never move a cap after the send or into a component.
- **A super admin works packets; HR sends one and receives what comes back** (founder, 2026-11-22, narrowing the earlier
  same-day pass): in `src/lib/pdf-packets.functions.ts`, `requirePacketAccess` (a super admin) gates building a packet,
  setting the reply inbox and counter-signing; `requirePacketReader` (a super admin or HR) gates the sent list, one
  packet and its locked PDF; `requirePacketSender` (a super admin or HR) gates the three sending calls — `sendPacket`,
  `emailPacketLink` and `emailPacketCopy`. The rules are `canWorkPackets`, `canReceivePackets` and `canSendPackets` in
  `src/lib/departments.ts`. HR gets `PdfPacketCenter mode="hr"`: the send form and Sent & Inbox with no reply-inbox
  setting, no pre-signature and no counter-signature. Migration 20261122200000 enforces the same split in the database
  (HR may read and insert, never update). The template library is read by those two seats only, because a send picks
  from it.

## PDF Tools: Saved PDFs (always follow)

- **Every staff member uses the shared shelf, an HR Admin included** (founder, 2026-11-23): Saved PDFs carries no
  permission of its own. `requireStaff` in `src/lib/pdf-shelf.functions.ts` asks `resolveAccess`, not `public.is_staff`
  (which leaves `hr_admin` out), so the shelf under Admin → PDF Tools never tells an HR Admin "Only staff can use Saved
  PDFs." The table and bucket policies in `20261122230000_saved-pdfs-hr.sql` name the HR seat too. A folder records its
  creator, a save is the saver's own row, a delete is the team's, and the `saved-pdfs` bucket stays private.

## Signature & Invite Mail: Approved, With Limits (always follow)

The security scanner raised signature mail and split-sheet invite mail as risky. Both were reviewed on 2026-11-19 and
**approved as business-essential**, with the limits in `SECURITY-FINDINGS.md` as the condition of that approval. Never
raise, remove or route around one of those limits to move a release along: changing a limit means changing that file in
the same commit, and any new number needs founder approval first. Neither kind of mail may be reused for a list, an
announcement or anything a named recipient did not ask for.

## A Terms Update Reaches Every Member (always follow)

- **Every Terms of Service change is emailed, not just posted** (founder, 2026-12-10): after launch, each update to the
  Terms sends one email to every member with a confirmed address. The email carries the updated wording and a link to
  `/terms-of-service`, where the new text and its date already show. Posting the new text alone is not an update.
- **The page's own date is the version** (founder, 2026-12-10): the update is the newest `updated_at` in
  `legal_overrides` for `doc: "terms"` (`src/lib/legal-overrides.ts`), or `TERMS.updated` in `src/lib/legal-docs.tsx`
  when the built-in text changed. Build the idempotency key from that date with `mailKey("terms-update", …)` and send
  through `sendMail` in `src/lib/mailer.ts` from the `legal` mailbox, so a retry or a double click never sends the same
  update twice.
- **The founder approves the wording first** (founder, 2026-12-10): the summary of what changed and the subject line are
  approved before the send. No notice period, acceptance deadline or "by continuing you agree" line goes in until the
  founder approves that exact value.
- **A legal notice is its own kind of mail** (founder, 2026-12-10): it is not a marketing list and not a reuse of
  signature or invite mail. It goes to members who signed up, never to a bought or imported address, and it carries no
  promotion.

## Account Help & Holiday Cover (always follow)

- **Who may touch a member's account** (founder, 2026-11-05): Support and super admins correct the person (stage name and
  legal name via Admin → Accounts, `src/lib/member-account.ts` + `member-account.functions.ts`); Billing and super admins
  handle payment details. Never a plan change, a tier or a role from here: plans come from Stripe, roles from Admin →
  Staff. PRO, IPI numbers and splits stay the member's own to edit. The rules live in `accountScope` with their test.
- **Staff never type a card number** (founder, 2026-11-05): the card is changed on Stripe's own page, opened either by the
  member in Profile → Manage billing or through a card-update link Billing sends from Admin → Accounts. The steps are one
  constant (`CARD_UPDATE_STEPS`) and appear in the renewal reminder email too. Never build a card form in the app.
- **Holiday cover is a rota with undecided pay** (founder, 2026-11-05): one or two department leads work each break, and
  any employee who wants the extra earnings can ask; overtime and holiday work are approved on a need basis. The plan in
  `src/lib/holiday-coverage.ts` (Admin → Holiday Cover, super admins and department leads only) carries **no rate, no
  hours and no bonus** until the founder approves them. Never write a holiday figure into the plan, a script or an email.

## Staff Invites & Benefits (always follow)

- **One email, one identity** (founder, 2026-11-05): staff sign in with their own address, never the member account they
  may already have. `inviteStaff` refuses an address that already belongs to an account (`billing_find_user`) and one
  already on the team; the rule and the wording live in `src/lib/staff-invites.ts` with its test. Do not add a bypass —
  this is what stops an employee answering their own ticket or refunding themselves.
- **The invite lands on our page, not a sign-up form** (founder, 2026-11-05): `generateLink` redirects to
  `/reset-password?invite=1`, which asks for a password and says what happens next. The invite email repeats the same
  steps (`ACCEPT_STEPS`) and states that the staff login is separate from any member account.
- **Every account email is branded and sent by us** (founder, 2026-11-05): password resets go through
  `sendPasswordResetEmail` in `src/lib/auth-emails.functions.ts` (our link, `emailLayout`, admin@ as the sender), never
  the provider's default template and never `supabase.auth.resetPasswordForEmail` from a component. The same applies to
  invites, which are already ours. The **sign-up confirmation joined them** (founder, 2026-12-05):
  `sendSignupConfirmation` creates the account, mints the token and sends our own email, so no new member ever receives
  the provider's hosted template — `supabase.auth.signUp` / `supabase.auth.resend` from a component is now a bug, and
  `auth-links.test.ts` fails on all three. Its link lands on `/verified`, carried by the same `/auth/verify` page; a
  dead confirmation link offers a fresh one from `/login` rather than the password page. A **change of sign-in email**
  is ours too (founder, 2026-12-05): `requestEmailChange` mints the links and emails them — one to the new address, and
  one to the address in use when the project asks for both sides — so the provider's own change mail is gone as well,
  and `supabase.auth.updateUser` must never be used for an address change. Any new auth mail follows that pattern.
- **An inbox preview says what the email is, never the logo** (founder, 2026-12-02): `emailLayout()` writes a hidden
  preheader built from the email's own first heading, so the notification and the list preview read "Confirm your email
  address" or "Choose a new password" instead of starting with the brand header. The header's images are decorative and
  carry `alt=""` — never put "Came Through Audio" or "logo" in a mail image's alt text, and never remove the preheader.
  An email with no heading of its own (a company letter, an outreach note, an inbox reply) passes `preheader:` with its
  subject. Every new email gets a heading or a `preheader`, so no preview falls back to the header.
- **The email header is smaller than it was** (founder, 2026-11-05): `EMAIL_LOGO_WIDTH`, `WORDMARK_FONT_PX` and
  `WORDMARK_MARK_PX` in `src/lib/email-layout.ts` are the only sizes; change them there, never inline in a template.
  The CTA script logo is width-matched to the word "Through" (founder, 2026-11-10), so the centred signature covers
  that word alone, while the name and its own mark keep their sizes. The signature sits above the name, the name under it and the
  tagline under that, all centred (founder, 2026-11-10).
- **The staff plan is Catalog Management, free** (founder, 2026-11-05): `public.user_tier` returns `management` for any
  account with a staff role (`public.is_staff`, and the HR Admin through `in_department(…, 'hr')`) and for any account
  holding a live `staff_plan_grants` row. Do not gate
  staff access with a second, separate check: brand kit and contract generator follow the tier, so they come with it.
  `useBilling` reads `user_tier` too, so a page can never show a staff member as Free.
- **A reported member account keeps its paid year** (founder, 2026-11-05): staff report the email they already use as an
  artist in Admin → Staff Plan; a super admin or HR marks it staff. `staffPlanWindow` (`src/lib/staff-plan.ts`) starts the
  free year when any paid period ends and measures it from that cycle's start, so nothing is refunded mid-term. The grant
  is reviewed yearly; nothing renews it automatically.
- **The staff credits are one album of AI Protection and two albums of registrations a year** (founder, 2026-11-05): one
  album is `packageSongs("Album")` — 12 songs, the Album package's own size, never a new number. Registrations are spent
  one song at a time and a single batch is capped at one album (`registrationBatchAllowed`). The founder issues the
  credits; there is no automatic spend path, so the copy says to ask rather than promising an instant balance.
- **Pay and extra benefits stay undecided**: never write a wage, a holiday rate, a bonus or an extra perk into the
  handbook, the plan or an email until the founder approves it. The Handbook section says that out loud.
- **Leaving inside 90 days ends access the same day** (founder, 2026-11-05): `departureOn` in `src/lib/offboarding.ts`
  returns `immediate: true` and a deletion date 30 days out for anyone whose last day is within their first 90 days of
  work. `removeStaff` calls `recordStaffDeparture`, which ends the staff grant on that account and on any member account
  they reported, writes `staff_departures` and schedules the deletion. Never delete an account from a trigger or an
  admin panel action: `runStaffOffboarding` (daily cron) is the only path, it skips anyone who holds a staff role again,
  and it writes `deleted_at` once.
- **The 30 days are a chance to pay, not just a download window** (founder, 2026-11-05): paying for any plan before the
  date cancels the deletion and keeps the account and its assets. Say that first and give the deletion date as the
  outcome of not paying (`SECURE_COPY`, `keepsAccountOnPayment`); the job re-checks the tier on the day, so a late
  payment still wins and the row is cancelled instead of deleted. Never invert that order in an email or a panel.
- **Past 90 days nothing is deleted and nothing is cut short** (founder, 2026-11-05): `departureOn` returns
  `deleteOn: null`, the grant is left to run to the end of its period, and the plan then bills as a normal paid plan
  (`planRecycles`). Do not add a grace period, a different window or a silent deletion for them.
- **The rule covers staff-plan accounts** (founder, 2026-11-05): accounts created under the staff plan, and staff who
  claim the offer inside their first 90 days. It is not a retroactive rule for older member accounts that were never on
  the staff plan.
- **A plan ending keeps the account on Free; two years without a sign-in removes what it has not kept** (founder,
  2026-11-08, replacing catalog emptying): `runCatalogLapses` removes nothing. A plan that ends leaves the catalog
  read-only on Free, kept for as long as the account is used, and the member starts a paid plan whenever they are ready.
  Never describe a plan ending as deletion, emptying or a download deadline. `runInactiveAccounts`
  (`src/lib/inactivity.ts`) schedules an account two years after its last sign-in and emails 60/30/7/1 days before the
  date. On the date a still-Free account loses the files stored for it (masters, artwork, anything in the bucket) and
  its catalog entries even if it signed in during the notice, and keeps the account; an account that never signed in
  during the notice is deleted with them, and one email goes to that address the day after, offering a new account. Any paid
  plan before the date keeps everything. What is not storage stays with the account on Free (founder, 2026-11-08,
  replacing the 30-day paperwork window): split sheets, contracts, AI Protection certificates, blueprints and Working On
  are removed only when the account itself is deleted. AI Protection proof videos are storage, so they go with the
  masters on the date. Staff accounts and live seats are scheduled like everyone else (founder,
  2026-11-08): only a live paid plan stops the deadline. `runStaffOffboarding` remains the other path, unchanged.

## Admin Hub & Team Culture (always follow)

- **Navigation is grouped, not a flat tab list** (founder, 2026-11-05): `groupTabs` in `src/lib/admin-nav.ts` puts every
  tab into Operations, Roster & Revenue, Legal & Intellectual Property or HR & Internal Knowledge. `visibleTabs` in
  departments.ts still decides who sees what, so a group never shows a tab the permissions refuse — and an unknown tab
  falls into a final "More" group rather than disappearing.
- **My Queue is the primary hub** (founder, 2026-11-05): three columns (Working On Now, Waiting, Completed) and a bar that
  fills from ticked steps (`queueProgress` in `src/lib/queue-board.ts`), counting items only until steps exist. Real work
  is still finished in its own tab; the queue tracks it.
- **A step belongs to whoever does the work**: the owner writes, edits, deletes and ticks their own steps. A super admin
  or department lead can set one to `locked` or `approval` (`canLockSteps`); the owner still ticks it, because a lock
  protects the plan, never the work — and a wording change then goes through `step_change_requests` for a lead to decide.
  Never add a second lock path in a component.
- **Finishing is a team win** (founder, 2026-11-05): `recordWin` writes `staff_wins`, the finisher gets `Confetti`, and
  every signed-in staff member sees the toast from the polled header feed (`WinFeed`). Sound is optional; the visual is
  not — never add a setting that hides other people's wins.
- **Team Board is cross-department** (founder, 2026-11-05): per-department in-progress counts plus the `team_notices`
  micro-chat. Leads, super admins and Project Managers post (`canPostNotice`); everyone reads, so a dependency is written
  down where the other team already looks.
- **A failed overview stays where its numbers are** (founder, 2026-11-10): the four stat tiles and the "Couldn't load
  dashboard data." line render only on AI Protection, Registrations, Split Sheets and Purchases, because those are the
  tabs the numbers belong to. On Handbook, Email or My Queue a failed overview never sits above unrelated work. A table
  whose fetch failed says "Couldn't load this section." — never "Loading…", which read as a permanent hang — and a count
  with no data shows "—", never 0, so a real backlog is never reported as empty (a database holding one unsigned split
  sheet was being shown as 0 while the overview was down).
- **Admin explains a signed-out visit** (founder, 2026-11-10): `/admin` says "Staff sign-in needed" with Log in and Back
  to the site, instead of redirecting to the homepage with no explanation and looking like a broken bookmark.

## Homepage Testimonials & Gated Staff Copy (always follow)

- **A testimonial change reaches the homepage only with a super admin's approval** (founder, 2026-11-21): Marketing and
  Branding edit and see the working copy, drafts included; a Marketing or Branding **lead** (or a super admin) sends a
  version for approval; a super admin approves it, declines it, or sends it back with a note. `saveTestimonials` writes
  only `site_settings.testimonial_drafts`; the live `testimonials` and `testimonial_filter` rows are written inside
  `decideTestimonials` when a version is approved, so no Save publishes anything. The section is locked while a version
  is waiting. The rules live in `src/lib/testimonial-review.ts` with their test — never inline a second copy in the
  panel or a function.
- **The photo filter is part of that version, never a save of its own** (founder, 2026-11-21): `TestimonialFilterPanel`
  is controlled by `TestimonialsEditor` and edits the same draft as the cards, so tuning it counts as an unsaved change
  (`testimonialsChanged`) and it reaches the homepage only when the version carrying it is approved. Never give the
  filter a direct write path again, and never leave it out of the approval payload.
- **Homepage is not a write path at all**: no session writes `testimonials`, `testimonial_drafts` or
  `testimonial_filter`. The whole section is server-written, and a super admin is the approver.
- **site_settings is row-scoped, never staff-wide** (founder, 2026-11-21, migration 20261121130000): a super admin reads
  every row, Marketing and Branding read the three homepage rows, any staff member reads `pdf_inbox`, and nothing else is
  granted. `payments` is read by the server (`readCountedPaymentsEnvironment`), never by a session. Never widen the read
  back to `is_staff`: that exposed testimonial drafts and the payment mode to every staff member.
- **Restricted staff copy lives in a `.server` module** (founder, 2026-11-21): the Holiday Cover plan
  (`holiday-coverage.server.ts`, served by `getHolidayPlan`) and the support script catalog
  (`support-scripts.server.ts`, served by `listSupportScripts`) are fetched, not imported by a component, because a
  static import ships the text in the public admin chunk — the `internal: true` script wording above all. Scheduled
  content like this never goes back into a client module.

## Blueprint Checklists & Working On (always follow)

- **Saving is a click, never a side effect** (founder, 2026-11-06): a tick keeps its progress and nothing more; a
  blueprint joins Working On only when the member presses Save, because some people want to tick through a list without
  filing it (`toggleChecked` never sets `pinned`). The button reads "Save" / "Remove", with "Save to Working On" in its
  tooltip and screen-reader label.
- **Notes and due dates sit on each checklist item** (founder, 2026-11-06): `item_meta` in `public.workbench_items` maps
  the item's own wording to `{ note, due }`, and the rules live in `src/lib/workbench.ts` (`withMeta`, `metaFor`,
  `nextDue`, `isOverdue`) with their test. An overdue open item shows in red; a note or a date never blocks a tick.
- **A blueprint can hold one item of the member's own** (founder, 2026-11-06): `customItems` / `withCustomItem` in
  `src/lib/workbench.ts` flag it `custom: true` in `item_meta`, so it needs no new column. It is ticked and annotated like
  the guide's items but stays out of `checklistProgress`, so the blueprint's own 100% still means the blueprint's list.
- **The numbered steps cross out with the checklist** (founder, 2026-11-06): `stepOf` and `crossedSteps` in
  `src/lib/guides.ts`. An item points at a step (or at its own position when `stepOf` is absent), and a step crosses out
  only once every item that points at it is ticked. A step no item points at never crosses out, so **every numbered step
  must be pointed at by at least one checklist item** (founder, 2026-11-06) — merge the step or add the item, never
  leave an instruction the checklist skips. The test in `src/lib/guides.test.ts` fails on an unclaimed step.
- **The same blueprint can be worked again** (founder, 2026-11-06): the first run keeps the guide's own id, and every
  later run adds `~2`, `~3`… to it (`runId`, `nextRunId`, `guideIdOf` in `src/lib/workbench.ts`). A run has its own
  ticks, notes and due dates, the finished ones stay in Working On as the record of that time through, and "Start again"
  appears on a blueprint only once its newest run is finished. Never overwrite a finished run to restart one.
- **A blueprint can carry a pamphlet** (founder, 2026-11-06): `pamphlet` in `src/lib/guides.ts` is the long-form detail
  behind the numbered steps (the copyright guide explains the composition and the master section by section). It shows
  on screen as one compact row that opens the sections in a pop-up (founder, 2026-11-06), so a long pamphlet never
  pushes the steps or the checklist down the page, and it prints after the checklist in the downloaded PDF. The steps
  stay the quick read: deep explanation belongs in the pamphlet, never padding out a step. Short, sign-up-shaped
  pamphlets (the royalty registration guide's PRO / The MLC / SoundExchange steps) use the same pop-up.
- **Finished is its own folder in Working On** (founder, 2026-11-06): "In progress" and "Finished" are separate
  folders, and a run moves into Finished the moment its last box is ticked. Starting the blueprint again opens a new run
  in In progress and leaves the finished one where it is.
- **Finishing both profile defaults lifts the rocket** (founder, 2026-11-06): `defaultsFinished` in
  `src/lib/workbench.ts` (a finished run of `embed-defaults` and of `catalog-defaults`, in either order) shows `StarSky`
  with the rocket over the usual checklist burst, once per browser (`claimDefaultsSky` in
  `src/lib/celebrate.ts`). The line is the fixed title **Embed defaults & Catalog Defaults 100% Filled!** (founder, 2026-11-08),
  with "Both of your defaults are set, so every master you embed and every song you catalog starts finished." underneath.
  The fixed title replaced the newest song's title written in the stars, so the sky no longer needs a catalogued song to
  fire. The rocket and the sky's own motion are approved as they are — the rocket
  was added to the original and nothing else about it moved — so never retune, reposition or re-letter it without being
  asked (founder, 2026-11-07). It is a launch **and** a badge: the same moment earns **Double Protection**
  (`double_protection`, art `serious/cta-double-protection-trophies.png`), and the badge comes again for every song entry
  finished 100% — its master and cover art in, and Registration Ready (founder, 2026-11-08). Finishing one blueprint on
  its own keeps the usual checklist burst and earns Blueprints Checked; the sky waits for both.
- **A 100% filled profile is the same moment** (founder, 2026-11-06): saving the profile with every default filled
  (`profileChecks` / `profileFilled` in `src/lib/artist-profile.ts`, the same twelve checks behind the setup meter) shows
  the same rocket sky, same line, from `ArtistOnboarding`, so a member who fills the catalog directly gets the
  celebration without ever ticking the two defaults blueprints. Both routes share `claimDefaultsSky`, so it still
  happens once per browser, never twice for doing both. The defaults sky, that profile save and the contract sky are
  the three firings the celebration has; keep all three alive (founder, 2026-11-07).
- **A sky is rare, and that is the point** (founder, 2026-11-06): the full-screen `StarSky` is used for exactly two
  events, both profile defaults and a fully signed agreement, and `PLAN-celebration-moments.md` is the gate for adding a
  third. A candidate has to be rare or once, identity-level rather than progress, done by the member, the end of a
  chapter, and impossible to fire twice; if a badge already covers it, it gets the badge and nothing else. Never add a
  sky for a count, a purchase, a renewal or a routine finish, and never stack a sky on a screen that already shows one.
- **The contract sky waits for the last signature** (founder, 2026-11-06): only the signature that makes an agreement
  fully signed shows `StarSky`; a partial signature stays a plain confirmation. The title is the signers' own names, one
  after another with " X " between them ("Karma Came X Cardi B X Nicki Minaj"), and "It's a done deal!" is the line
  under it; the sky carries the rocket too (founder, 2026-11-08). When it closes, the badge check runs, so the contract
  badge celebration follows the sky instead of arriving with it.
- **Working On is the last tab** in Contracts & Blueprints (founder, 2026-11-06): the generator opens the row and the
  folder closes it, after Contracts, Blueprints and the Signed Vault.
- **Working On always offers one next step** (founder, 2026-11-06): `nextStep` picks a dated item first, then the next
  unticked item of the blueprint furthest along, then a draft, then a contract out for signature, then the library. Never
  invent work when the folder is empty.
- **Finishing a checklist is a moment** (founder, 2026-11-06): the last tick shows `Confetti`, one toast and runs the
  awards check (`requestBadgeCheck`). The finish earns **Blueprints Checked** (`blueprints_checked`, art
  `playful/contracts/blueprints_checked.webp`), once per finished run. A completion badge of its own still needs its
  `BadgeDef`, metric and art approved through the Badge Art Protocol — don't add one without the founder.
- **The welcome burst waits 30 days** (founder, 2026-11-06, replacing the weekly burst of 2026-11-05): `celebrateReturn`
  in `src/lib/celebrate.ts` records every visit under `cta.lastSeen` and reports a return only when the previous visit was
  `RETURN_AFTER_DAYS` (30) or more days ago. A first visit, a routine return and a browser that blocks storage all stay
  quiet, and the burst never replaces a completion: work being finished is what the real celebration is for.
- **The Fill & Sign tab is called PDF Fill & Sign** (founder, 2026-11-06), in the workspace tabs and in the support
  topics, so a ticket's area matches the tab the member sees.
- **The profile defaults are blueprints too** (founder, 2026-11-06): `embed-defaults` ("Set Your Embed Defaults") and
  `catalog-defaults` ("Build Your Catalog Defaults") in `src/lib/guides.ts` walk the same fields setup asks for, so they
  can be saved to Working On and downloaded like any other blueprint. When a default field changes, change the step that
  describes it in the same commit.
- **A downloaded blueprint is still a checklist** (founder, 2026-11-06): its PDF carries real, tickable form boxes, not
  just the drawn squares. jsPDF can't make fields, so `buildGuidePdfBytes` in `src/lib/guide-pdf.ts` reopens the finished
  pages with pdf-lib and adds a `PDFCheckBox` over each square (border width 0, so the drawn box is the only frame). A
  copy that loses its boxes is still a readable guide, so the failure is logged, never shown as an error, and downloads
  go through `saveBlob`.

## Don't Remove What Is Already There (always follow)

- **Additive first** (founder, 2026-11-07): never delete, rewrite, retime, reposition or replace something that is
  already shipped and approved as part of a new change. The new idea goes on top of it, the way the rocket was added to
  the sky. Removing or restructuring what exists — a component, a behaviour, a piece of copy, a shape, an animation —
  needs the founder to approve that specific removal first; when a change cannot be additive, describe it and wait.
- **Restoring a previous version is also a deletion** of the current one: if an older version is wanted, replace only
  that and leave everything else exactly as it is, then say what changed.
- Before touching anything the founder has already called right, re-read the surrounding code and keep its behaviour.
  When in doubt, add a new layer rather than editing the approved one.

## The Star Sky Is The Approved Template (always follow)

- **The approved sky is the working template, not a starting point** (founder, 2026-11-07): the star field, the sky's own
  motion and the way the line sits in the stars are settled exactly as they were approved. Every later change is
  **additive** — the rocket's launch was added to that sky and altered none of it — so a new idea is a new layer on top
  (a rocket, another shooting star, a badge), never a retime, a reposition, a re-letter or a restyle of what is already
  there. A change that cannot be additive waits for the founder to ask for it by name.
- **The sky's line is Poppins type again** (founder, 2026-11-08, replacing the star-drawn title of 2026-11-07): both
  skies show their line as a real Poppins heading — words, never a picture, and never an icon or a badge where a title
  belongs. `SkyTitle` in `StarSky.tsx` draws it, and a signers list arrives one name at a time with " X " between them
  (reduced motion shows them all at once). The star-drawn title (`StarTitle`) is retired: do not restore it, or re-set a
  line as a canvas, without the founder asking for it by name. The star field, the shooting stars, the rocket and every
  timing around the line are untouched. `StarsAligned` is separate and stays exactly as it is.
- **The title is drawn by the stars themselves** (founder, 2026-11-07): `StarsAligned` (`src/components/StarsAligned.tsx`,
  founder, 2026-10-25) is the original title celebration and stays exactly as it is: it samples the last song's title
  in Poppins, flies individual stars onto that shape so the words are spelled in the sky, and closes with "Catalog
  complete / The stars aligned." `MetadataUploader` fires it when the catalog completes. Every celebration that shows a
  title follows that one — the words are written out in the stars, never a slogan or a picture in their place — and
  neither it nor its wiring is retimed, restyled or replaced on the way past.
- **One sky, always** (founder, 2026-11-07): `StarSky` is the only overlay sky component. A second overlay is how this
  template gets forked, so never add one — a new moment that passes the rarity gate below is a new caller, not a new
  sky. (`StarsAligned` is the canvas title ceremony and is its own, approved thing; do not merge the two.)

## Catalog Playback & WAV Storage (always follow)

- **The album title decides the release** (founder, 2026-11-10): `routedKinds` in `src/lib/release-routing.ts` is the only
  rule for which release a song is on. A song that names an album belongs to that album whatever its own release type says
  — a track filled in or imported as a "Single" on BAM is a BAM track, not a loose single — and the title is matched
  trimmed, case-folded and with runs of spaces collapsed. A song with no album, or a lone song whose album title is just
  its own title, is a single. My Catalog, Royalties and Registrations (`releaseGroups`), release ZIPs (`groupReleases`) and a release
  health check (`releaseScope`) all read it, so one release can never appear as an album plus a pile of singles. Never
  re-key any of them on each song's own `releaseType` again.
- **A catalog entry can be duplicated into another version** (founder, 2026-11-10): `duplicateTrack` in `src/lib/catalog.ts`
  copies the details, cover tile and release fields into a new entry named `<title> (<version>)` for radio edits, cleans,
  instrumentals and the like — the release fields are the point, so a version lands in the same album. The ISRC is cleared
  (each version is its own recording and needs its own code) and the master and artwork are copied into the new entry's
  folder, so deleting either song never takes the other's files. A failed file copy keeps the entry and says so.

- The catalog play button is a **check-the-version preview, not a listening player** (founder, 2026-11-05): one button
  per song in My Catalog, so a member can hear that it is the right version and that the file is whole — not cut off,
  wrong mix, silent tail — from their own computer. No queue, playlists, background or lock-screen playback, share
  links, or playing outside My Catalog. Never grow it into a listening app unless the founder asks.
- **The bytes never touch the Worker** (founder, 2026-11-05): the server verifies the member owns the path and returns
  a short-lived signed R2 URL; the browser streams straight from the bucket's custom domain. Never proxy audio through
  a server function, never cache a private master at the edge, and never transcode or draw waveforms in the Worker
  (30 s CPU ceiling, 128 MB memory, no ffmpeg). Signed URLs expire in minutes and are issued per play. See
  `PLAN-catalog-playback.md`.
- **WAV: unlimited embedding and download, storage not yet promised** (founder, 2026-11-05): embedding a WAV into a
  master and downloading it again is unlimited, and it runs in the browser, so it costs us nothing. Masters are still
  stored today, but **the storage limit is undecided** — whether we keep them as they are, cap them, or charge extra to
  store them is settled before launch. Until the founder approves a number, never write a GB figure or "unlimited WAV
  storage" in copy, a Stripe description, a support script or an email. When it lands, put it in one constant and quote
  it from the plan chart, the price list, the FAQ and `STRIPE-PRODUCTS.md`.

## Writer Credits & Registration Rules (always follow)

### Core principle

Embedding is forgiving; registration is strict. Never block a user from saving or embedding a song because of incomplete writer info. Only block songs from entering registration sessions or agency exports.

### Writer data

- Every writer has: legal_name (their only name, used for credits and registration; optional until registration), role, plus PRO affiliation (worldwide list), IPI name number and share. There is no credited or stage name for writers.
- Roles are exactly: "Author", "Composer", "Author/Composer". Do not add, rename, or remove roles without asking.
- "Author/Composer" counts toward BOTH author and composer coverage everywhere: validation, catalog, exports, reports.
- Songs can have unlimited writers.
- Songs can be marked Instrumental, which removes the author requirement.

### Registration readiness (single source of truth)

- A song is "Ready" only when: (has an author OR is instrumental) AND has a composer AND every writer has a legal_name.
- Splits are checked by the same module as `warnings`: they never hold back an agency export (it goes out with a warning), but they DO block registration assistance, because splits must be settled before registering: writer splits must total exactly 100%, and if any publisher is listed, publisher shares must total exactly 100% (shares are entered as 100% of the publisher half, not of the whole song). Exports still go out, with a warning naming the songs to fix. SoundExchange skips the split check because it registers the recording, not the song.
- This logic lives in ONE shared function/module. Every feature (embed indicator, catalog badge, export gate, any future agency template) must call it. Never re-implement readiness checks anywhere else.
- Readiness returns a list of specific missing items, not just true/false, so the UI can tell users exactly what to fix.
- Registration assistance (our agents registering for the user) uses the stricter per-agency check `registrationCheck` in the same module, never the export gate. It builds on the core rules, always blocks on splits, and adds each agency's requirements (PLAN-registration-intake §5):
  - **ASCAP:** writer PRO + IPI, publisher (PRO + share) or Self-published, samples answered.
  - **BMI:** the ASCAP items plus publisher IPI (except that a song with no publisher needs neither a publisher nor Self-published when its writers are with BMI, whatever their role: BMI pays them the publisher share too), duration, genre, "written for film/TV/stage/ad" answered, and a label once released.
  - **The MLC:** IPI for writers in a PRO, publisher or Self-published (the exception: a song whose writers are all with BMI and has no publisher needs neither; the bulk file lists the writer as publisher with the placeholder IPI 123456789, removed in The MLC Portal after upload), ISRC.
  - **SoundExchange:** recording only, with no writer checks: ISRC, master share, UPC.
  - **ASCAP and BMI never require an ISRC** (founder, 2026-11-05): a PRO registers the composition, not the recording, so a
    songwriter who writes for other artists, a composer selling scores or an unreleased work all register without one. At
    ASCAP a missing ISRC is a tip; BMI does not ask. Only The MLC and SoundExchange block on it.
  - Saving, embedding and the user's own exports are never held to these.
  - A song's "I'm a BMI writer with no publishing company" choice (`bmiWriterPublishing`) states the BMI no-publisher case out loud; it only counts when every writer is with BMI.

### Data flow

- Embed → Catalog → Agency export templates. Changes to writer fields must be carried through all three.
- Exports and registrations always use legal_name.
- When adding a new agency/PRO export template, it must use the shared readiness check and the existing writer fields. Do not create template-specific writer fields.

### Copy-and-paste sheets

- The BMI / ASCAP Registration Cheat Sheet and the Neighbouring Rights Pack are `.xlsx` files whose cells are all stored
  as text (`textSheet` in `src/lib/agency-export.ts`), so an IPI keeps its leading zeros and a duration stays `03:20`
  (founder, 2026-11-06). Never go back to a CSV with `="…"` wrappers: the member had to delete them after pasting.

### UX conventions

- Missing writer info shows as a warning (⚠️) with a direct link to the field that needs fixing, never a dead-end error.
- Any new form field related to writers gets a help tooltip in plain language.

### Before making changes

- If a change touches writer fields, roles, readiness logic, or export templates, explain the plan and list affected files before editing.
- Never delete or overwrite existing writer data. Any schema change needs a migration that preserves current data.
  - No exception any more (founder, 2026-11-08): a plan ending deletes nothing — the catalog stays read-only on Free, as
    the Refund Policy now says. Removal happens only through `runInactiveAccounts` (two years without a sign-in: stored
    files go for a Free account, the account itself only if it never signed in, with reminders) or staff offboarding.
    Signed and unsigned split sheets, contracts, AI Protection certificates, agency registration records, blueprints and
    Working On are kept with the account for as long as it exists, and go only when the account itself is deleted.

## Personal Branding Rules (always follow)

Personal Branding is one kit that replaces the Came Through Audio header on everything the member hands out. These
rules keep it consistent as features are added.

### Which documents carry it

- `BrandUse` in `src/lib/brand-kit.ts` is the complete list of places a kit may appear: `contracts`, `splits`, `lyrics`
  and `catalog`. A new branded document adds a `BrandUse` entry, is allowed by `brandAccess()`, and is described on the
  plan chart and in Profile → Brand kit in the same change. Never gate branding with a second, separate check.
- Every PDF the app builds for a member goes through `newBrandedPdf(brand)`, `brandHeader(..., brand)` and
  `brandFooter(pdf, brand)` from `src/lib/brand-pdf.ts`, with the kit fetched by `myBrand(use)` (or `contractBrand()` for
  a contract the member owns or was sent). Never hard-code the Came Through Audio header in a new PDF.
- Split sheets always show the artist's stage name, never a kit's business or DBA name: a split sheet records who owns
  the song. Contracts show the kit's name. Company agreements always keep the Came Through Audio header.
- Emails are not branded by a kit. Outgoing email stays wrapped in `emailLayout()` (see the rule above).

### Who decides

- The server decides, every time a download is made: `getMyBrand` / `getContractBrand` check the plan and verified
  add-on purchases. The browser may only ask for a kit ID it already owns; it never passes an "on" flag, and a saved
  kit never switches itself on.
- Branding is never global. It applies on exactly two grounds and no others: the account is on Catalog Management
  (which includes one kit), or it has a live $13.99-a-year kit subscription (`BRANDING_PRICE`, one subscription per kit,
  on any plan including Free). A lower plan, a seat, a trial or an invitation never turns a kit on.
- **A kit is its own yearly subscription** (founder, 2026-11-19, replacing the one-time twelve-month purchase): $13.99 a
  year per kit, renewing by itself until the member cancels. One paid year covers every `BrandUse` at once. A refund
  ends that kit immediately and cancels its renewal for new documents, and never alters documents already sent.
  Cancelling leaves the kit working until the end of the year already paid for.
- A paid kit runs its own twelve months, independent of the plan (founder's decision, 2026-11-04). Cancelling or
  refunding a plan, inside the 30-day window or after it, never ends a paid kit or shortens its year, and the kit's
  subscription is never a plan (it never grants a tier). Only a refund of the kit itself ends it early. The kit
  included with Catalog Management is not a separate subscription, so it follows the plan.
- Several kits are allowed (one per business or project): the oldest is the default, and a document that picks a kit
  gets that one only if it is within the member's allowance.
- **A paid year unlocks the kit it was bought for** (founder, 2026-11-19): `brand_kits.paid_key` holds the purchase
  row's `sub:<subscription_id>` key, written only by the server — the webhook when checkout named the kit
  (`metadata.kitId`), or `bindKitYear` when a new kit is created after a year was bought. `usableKits` in
  `src/lib/brand-kit.ts` unlocks exactly the linked kits whose year is still running, keeps the included kit (oldest) as
  the default, and gives an unlinked year to the newest unlinked kit. A year written before `subscription` was stored
  (the sandbox rows of 2026-11-07) is keyed `row:<purchase id>` by `kitYearKey`, so a counted year can still name its
  kit; never invent a key for a row with no id and no subscription. A lapsed link only takes a slot when a running
  year has no unlinked kit to name — the member who renewed from the locked screen, where no kit could be named — so
  paying there always prints something. The page also offers **Renew this kit** for a kit outside the allowance, and the
  locked screen's Add Personal Branding names the member's first saved kit. A member with exactly one kit and a running
  year that names no kit is linked automatically (`autoBindKit`, on the page read and on a PDF read), because there is
  nothing to choose. The migration is `20261119210000`; a member's browser cannot write `paid_key` (trigger guard),
  while the service role can.
- **A paid year ends when Stripe says it does** (founder, 2026-11-19): entitlement reads `details.period_end` from the
  kit's purchase row, and only falls back to `created_at` + `BRANDING_DAYS` for a row written before that date was
  stored. Never count a fixed 365 days when Stripe has told us the period end.
- **Catalog Management includes one kit; every further kit is bought** (founder, 2026-11-06): a member with several
  businesses buys each extra kit as its own `BRANDING_PRICE`-a-year subscription like anyone else (`kitAllowance` counts
  both). Checkout
  never refuses a kit purchase (founder, 2026-11-07): anyone buys as many kits as they like, whether or not the kit their
  plan includes is set up yet. The old guard counted saved kits, so buying a second kit waited on filling in the first —
  exactly what the founder hit while testing.

### The editor

- Profile → Brand kit shows the editor and the live preview side by side, the preview pinned while scrolling, so every
  change shows as it is made (founder, 2026-11-06). The sections run name, logo and font, then contract style, then
  Colors (founder, 2026-11-07), so the look is chosen before the palette. Save sits under the preview on the left, and the small footer switch
  sits at the foot of the **Name on your contracts** box (founder, 2026-11-07), not beside Save. **The preview shows the
  header, never a footer** (founder, 2026-11-07): the made-on line
  lives on the printed file, so the preview stops at the page body and the switch still turns that line on and off.
- **Logo versions, colours from the logo, contrast warnings, preview tabs and a sample PDF** (founder, 2026-11-06):
  `logo_paths` keeps every version uploaded and `logo_path` is the one in use, so switching the logo never means changing
  the rest of the kit (`kitFromRow` reads an older kit's single logo as its first version). The palette is read in the
  browser from the uploaded file (`dominantColors` in `src/lib/logo-colors.ts`) and a suggestion is applied only when the
  member clicks; an image cannot suggest a tagline, so don't claim it does. `contrastWarnings` in `src/lib/brand-kit.ts`
  warns under the colour fields when a colour will be hard to read on the white page, and never blocks a save. The preview
  switches between Contract, Split sheet, Lyrics and Catalog (split sheets show the artist name), and `downloadSamplePdf`
  prints a real one-page sample through the same header and footer as a download.
- **A document picks its kit** (founder, 2026-11-06): contracts already carry `brand_kit_id`; split sheets, catalog and
  lyric downloads pass the chosen kit to `myBrand(use, kitId)` through `useBrandKits` + `BrandKitChoice`. The server still
  decides, and falls back to the member's first kit when the one asked for isn't within their allowance.
- Classic draws one solid line in the kit's accent (`kitAccent`) under the header, never a multi-colour stripe; the
  preview uses the same colour.

- **The document title has its own colour** (founder, 2026-11-07): `options.titleColor` in `src/lib/brand-kit.ts` is
  drawn through `titleInk` in `src/lib/brand-pdf.ts`; blank means Primary Black, exactly how every kit printed it before
  the control existed, so an untouched kit never changes. Section titles keep their own `headerColor`, and
  `contrastWarnings` checks both (the title at the large-text ratio, since it is 24 pt bold).
- **A logo's colours come back darkest first** (founder, 2026-11-07): `dominantColors` in `src/lib/logo-colors.ts` still
  counts the biggest shades but returns them sorted darkest to lightest, so the first colour names the document, the
  second sets the tagline, and "Use these colours" also fills the section-title colour with the darkest — only when the
  member hasn't picked one. Never go back to most-used-first: a mostly-pale logo used to hand members white-on-white type.
- **Every colour lives in Colors, with its title** (founder, 2026-11-07): Your name/banner, Your tagline, Extra 1…, then Section
  titles, Document title and Second accent, so a member sets every colour the kit draws in one place instead of hunting
  for three fields elsewhere. The tagline's own picker stays in the Tagline box as the shortcut to that same **second
  colour** — one value in two places, never a third field. Section titles are `headerColor`, the document title is
  `options.titleColor` and the second accent is `options.accent`; a colour left blank keeps the black it printed before
  the control existed.
- **The editor has undo and redo** (founder, 2026-11-07): every `edit()` records the kit it replaced
  (`recordHistory` / `undoHistory` / `redoHistory` in `src/lib/brand-kit.ts`), the buttons and ⌘Z / ⇧⌘Z step through it,
  and a text field keeps its own undo so typing is never hijacked. The stack is cleared when another kit is opened, and
  it covers the kit's fields only — never a logo file deleted from storage.
- **Leaving a kit never needs a Save, and one click puts it back** (founder, 2026-11-07): opening another kit or adding one
  is never blocked on unsaved edits. It asks once — "Discard changes" — and then the copy the editor holds is put back
  from `origin`, the kits exactly as the load or the last save left them, so the dropped edits can't ride along into a
  later Save. That same copy is **Revert**, beside Undo and Redo, so a disliked round of changes goes in one click instead
  of fifty undos; the revert is itself pushed onto the undo stack, so ⌘Z brings the changes back. Keep `origin` in step
  wherever `kits` changes (load, save, add, delete) or a kit's baseline quietly points at the wrong kit.
- **Adding a logo adds a version; it never replaces the one in use** (founder, 2026-11-07): every upload writes its own
  file (`logo-<random>.png`/`.jpg` in the member's folder), so `logo_paths` really grows and the previous logo is still
  there to switch back to. A kit's original `logo.png` is just one more version. Uploading to the same path each time
  left a member with one logo and no way back, whatever the versions list said.
- **A palette can be saved and brought back in one click** (founder, 2026-11-07): `colorSets` on the kit row (`color_sets`,
  migration 20261107120000), cleaned by `kitColorSets` and written with `withColorSet` / `withoutColorSet`. Palettes belong
  to the kit, so each business keeps its own and they follow the member to any device.
- **A logo can sit on either side and be moved to the millimetre** (founder, 2026-11-07): `options.logoAlign`,
  `logoSnap` and `logoNudge` in `src/lib/brand-kit.ts`, drawn by `logoTop()`. Left, Middle and 0 mm are the defaults and
  reproduce every kit printed before the controls — `middle` is still the settled 19.4 mm line, so an untouched kit never
  moves. `top` and `bottom` come from `HEADING`, and `logoTop()` clamps the picture inside the header so it can never
  leave the page or climb into the document title. The fine movement is the point, not a nicety: a logo file often
  carries empty space above its ink, so a snap lines up the file's box and can still look low — never sell a snap as
  alignment. The member clicks and grabs the logo thumbnail in the editor and drags it up or down — the whole gesture is
  one change, so undo takes back the drag rather than a tenth of a millimetre of it — or nudges it with the arrows, the
  number field or a shift-arrow for a tenth. The preview is a preview and nothing else (founder, 2026-11-07): no guides,
  handles or controls are ever drawn over it, and every tool lives with the other editing tools; it shows the header as
  it will print, and its own scale keeps a millimetre of print movement the same fraction of the name on screen. With
  no logo the heading keeps its left edge whatever side is chosen, and Minimal still carries the logo in the footer,
  where these controls don't apply.

- **Four styles set the page, not just the header** (founder, 2026-11-07): Label centres the logo, a short accent rule, the
  name and the tagline like a record sleeve — with the logo's side control replaced by a line that says so, since a centred
  heading has no left or right; Ticket puts the heading in a thin accent box with punched notches along its foot (white
  discs that eat the line, which is what punches it); Frame draws a fine keyline around the first page,
  stopped above the footer rule, and then uses the settled heading unchanged; Editorial sets the name large on the left
  with the logo in the far column and the tagline under it, closing on a hairline, and shrinks a long name rather than
  letting it run into that column. Each is a branch in `kitHeader` (Frame falls through to the original one), a sketch in
  `StyleThumb` and its own preview, and the four styles that already shipped print exactly as they did.

- **A signature line is a choice of its own** (founder, 2026-11-07): `options.signature: "line"` draws one straight rule under
  each signer and takes no corners at all; `"box"` frames the whole block, and that frame is the only thing
  `options.corners` shapes (the cover page takes corners too). The editor calls the control **Box corners**, not
  "Corners", and says in the row that the line has no corners, because a rounded bottom border in the preview curved the
  line and made the two settings look joined. Keep the line's ends square in the preview as well as the PDF.

### When it fails

- A missing, unreadable or unavailable kit never blocks a download: the document simply keeps the Came Through Audio
  header. Never turn a branding lookup into an error the member sees.

## Plan Chart Marks (always follow)

- The eagle icons replace check marks. Any row the chart marks with eagle art shows only that eagle: never a check, tick
  or badge on top of it, and never a check beside it in the same cell.
- Contracts Delivery (`EAGLE_ART.contractsDelivery`) marks the paperwork and signing rows, and 1-Click Agency Exports,
  wherever those rows are included.
- Eye on the Prize (`EAGLE_ART.eyeOnThePrize`) marks the rows Catalog Management alone has, plus the rows marked
  `prize: true`, which carry it on every tier that includes them (The Financial Lab on Catalog & Collaborate). Any
  other row that starts on a lower tier keeps the check it shows there, on every tier above it.
- A spotlit row may also carry a faint accent tint across the whole row (`highlight: true` on the feature), which is
  only a background: the row keeps its eagle mark and never gains a second one.
- New rows pick their mark by that rule inside `Mark` in `src/components/PlanComparison.tsx`. Never add a per-feature
  exception to it without the founder asking for one.

## Brand Lockup (always follow)

- Wherever the brand appears as a lockup, the name comes first and the slogan follows immediately: "Came Through
  Audio", then "Your first stop before distribution" (`SLOGAN` in `src/lib/social.ts`). Never the other way round, and
  never the slogan as the lockup on its own. Draw it with `BrandLockup` in `src/components/BrandLockup.tsx`, never by
  hand: the mark there is sized in em so it stays on the name's baseline on a phone instead of drifting. The mark picture
  carries 14 of its 256 px as empty margin on the right, which is what put daylight between the C and "ame" (founder,
  2026-11-05): wherever the mark stands in for the C, apply `MARK_TUCK` from `BrandLockup.tsx` and no hand-picked margin.
- The home-screen name is "Came Through" (`short_name` in `public/manifest.webmanifest` and
  `apple-mobile-web-app-title` in `src/routes/__root.tsx`); the full name stays "Came Through Audio".
- Social accounts: Instagram and TikTok are @camethroughaudio. They are edited in Admin → Homepage → Social, stored in
  `site_settings` under the id `social_links`, and read through `src/lib/social.functions.ts`. The footer draws only
  the platforms switched on with an address. A new platform is added to `SOCIAL_PLATFORMS` in `src/lib/social.ts` plus
  an icon in `src/components/SocialLinks.tsx`, never hard-coded in the footer.

## PDF Output (always follow)

- Text in a PDF the app builds is drawn as text, never rasterized: `pdf-lib` `drawText` with an embedded font (see
  `buildPdf` in `src/lib/pdf-tools.ts` and `brand-pdf.ts`). Never screenshot a page into an image to "flatten" it, and
  never downscale an upload before writing it back: the original pages are kept as they are.
- A placed signature is a PNG at roughly 5x the width it is drawn at (a 900px canvas for a 180pt signature, about
  360 DPI), so it stays sharp when printed. Keep that ratio when changing the signature pad.
- Downloads keep the `.pdf` name the member expects (`signedFileName`), and a document with no changes comes back byte
  for byte, so an untouched upload is never recompressed.

## Deploy Size & Old Deployments (always follow)

- A build must not ship badge art. `scripts/prune-served-art.mjs` runs from `npm run build` and drops `icons/` from
  `.output/public` (plain Nitro build) and `.vercel/output/static` (the path Vercel actually serves) whenever
  `VITE_ART_BASE` is set. A prune that covers only `.output` silently does nothing on Vercel: the build-log line
  starting `[art]` is the only proof it ran, so check it after changing the build.
- Old deployments are the other half of the storage bill: one pre-R2 build was ~224 MB, and 123 of them held ~27 GB
  against a 10 GB allowance. `scripts/delete-vercel-deployments.mjs` clears them. It reads the token from
  `VERCEL_TOKEN` only (hand-pasted into the ignored `.vercel-token`, never committed), always keeps the promoted
  production deployment plus the newest 40, and dry-runs unless `--delete` is passed. The Vercel connection available
  to the agent cannot delete deployments, so this always needs a founder-created token.

## Downloads: One Click, Our Branding (always follow)

- **A download is the product, not a per-song chore** (founder, 2026-11-06): My Catalog offers one click for the whole
  catalog and one per album or EP. `downloadWholeCatalog`, `downloadRelease` and `groupReleases` in `src/lib/catalog.ts`
  build the ZIP (masters, artwork, lyrics PDFs, catalog PDF) through one shared path; never add a second downloader.
  Inside the ZIP: `MP3 & WAV/`, `Artwork/` and `Lyrics/`, each split into `Singles/`, `EPs/<EP>/` and `Albums/<album>/`
  (by `releaseKind`), with `Catalog.pdf` at the root (founder, 2026-11-06).
- **Every download button must actually fire** (founder, 2026-11-06): saving a file goes through `saveBlob`, which puts
  the anchor in the document before clicking it, because a detached anchor is ignored in Safari and the button looks
  stuck. A failed build must say what failed — never a generic "could not build" toast.
- **Our branding is on every file, on every plan** (founder, 2026-11-06): all downloads carry
  `MADE_ON_LINE` — "Made on Camethroughaudio.com — Your First Stop For Distribution", capitalised exactly like that, in
  Primary Black #0b0b0b, in Poppins. The word "Generated" never appears on a download, and no download ever carries a
  date in its footer.
- **Every footer is the same two things** (founder, 2026-11-07): the made-on line and the `Page 1 of 3` counter — on
  our files and on a kit's alike, and nothing else. **No owner or business name goes in a footer**, ours or a kit's, so a
  branded file never reads as having two footers. `brandFooter` in `src/lib/brand-pdf.ts` is the one footer every
  download goes through, so a new PDF calls it rather than drawing its own. Today's date may sit at the top, in the
  header's meta line (`headerDate()`), as it
  does on the catalog PDF, split sheet and Royalty Health Report (founder, 2026-11-06). Only Catalog Management (which
  includes a kit) or a paid `branding_yearly` add-on replaces our header, and a kit that isn't set up yet
  (`kitReady`) still gets our default header.
- **One brand per file** (founder, 2026-11-06): a PDF body draws its accent colour through `accentOf(pdf)` (and text on
  an accent band through `onAccent(pdf)`) from `src/lib/brand-pdf.ts`, never `COBALT` directly, so a kit's header is
  never followed by our blue. Our own documents get Cobalt from the same call.
- **An incomplete ZIP names what to add** (founder, 2026-11-06): `downloadSongsZip` returns `gaps`, each song with the
  form field that fixes it (master, cover art that went missing, lyrics unless Instrumental), and My Catalog lists them
  with a Fix link. Never report a bare count of files that "couldn't be fetched".
- **"Your file is ready" leaves on its own**: one message at a time (`READY_TOAST`), closed on a fixed timer in `saveBlob`.
- **Only Catalog & Collaborate and Catalog Management may cut the footer off** (founder, 2026-11-06): `brandFor` in
  `src/lib/brand-kit.functions.ts` forces `showFooter: true` on any lower plan, whatever the saved kit says. Never move
  that check into a component. In Profile → Brand kit the switch is a small one-line control, shown only on those plans.

## Platform Insights (always follow)

- **The tab is the founder's alone** (founder, 2026-12-06): Admin → Platform Insights reads `platform_activity`, the
  traffic and how each product and workspace tab is used. `visibleTabs` hands it to a super admin only (no department
  grants it, and it sits in the all-departments view like Legal and Company Contracts), `platform_activity`'s SELECT
  policy is `has_role(auth.uid(), 'super_admin')`, and `platform_insights(_days)` raises for anyone else. Never widen one
  of those three to a department, a lead or staff.
- **A log is a side note, never part of the work** (founder, 2026-12-06): every write goes through
  `logPlatformActivity` in `src/lib/platform-activity.ts`, which is fire-and-forget and swallows its own failure, so a
  missing table, a refused insert or an offline browser can never block a sign-up, a split sheet, a contract or a
  download. Never `await` it in a path the person is waiting on, and never surface a logging error.
- **Traffic is counted, not identified** (founder, 2026-12-06): a visit carries a random id kept in `sessionStorage` for
  the life of the tab, the referring host only (never the full address), and a device type. No email, name or IP goes
  with a page view. A new field that names a person needs the founder first.
- **The numbers come from where the work is written** (founder, 2026-12-06): sign-ups are counted from `auth.users`
  joined to `profiles`, sign-ups by tier from `profiles.tier`, paid plans from `subscriptions.price_id` through
  `PRICE_TIER`/`TIER_LABEL`, and each module's key actions from the table that already keeps them (`split_sheets`,
  `invite_sends`, `contracts`, `contract_generations`, `pdf_packets`, `support_tickets`). The rule for a share, a trend,
  a conversion or an "underutilized" label lives in `src/lib/platform-insights.ts` with its test, never inline in the
  panel. Never add a second tally of something a product table already records.

## Mobile Layout (always follow)

- **The phone rules live in one place** (founder, 2026-11-18): the `@media (max-width: 767px)` block at the foot of
  `src/styles.css` is the global mobile configuration — the horizontal-scroll lock, the 16px floor on every `<input>`,
  `<select>` and `<textarea>` (anything smaller makes iOS Safari zoom on focus), the 44 × 44 touch targets, and the
  safe-area variables. A screen inherits all of it; don't repeat those rules in a component.
- **Desktop is never rewritten** (founder, 2026-11-18): every mobile adjustment goes inside a breakpoint (`max-md:`,
  `sm:`, `md:` or that media block). Rules that must yield to a component's own Tailwind class go in `@layer base`
  (media sizing, fluid headings); only the rules that must win on a phone (the 16px field floor, tap targets, the
  overflow lock) are unlayered, and each says why in a comment. A change that would alter a desktop grid, desktop type
  scale or desktop spacing is a different decision and needs the founder.
- **Wide navigation becomes a phone control**: the interior dashboard's eight tabs scroll sideways with
  `overflow-x-auto whitespace-nowrap` (snap points, scrollbar hidden), and the `/admin` workspace uses the grouped
  sheet in `AdminSidebar` (`AdminNavMobile`). A new tab strip follows the same shape rather than wrapping into a wall
  of buttons.
- **Wide tables scroll, they never clip**: `ui/table.tsx` wraps every table in its own `overflow-x-auto` container, and
  a bespoke table gets the same wrapper.
- **Modals stay on the screen**: `DialogContent` caps itself at 95vw and 90dvh on a phone with internal scrolling, and
  its close button is a full tap target. A new overlay follows those classes instead of a fixed pixel width.
- **Fixed bottom controls keep clear of the home indicator**: `--safe-area-bottom` / `.safe-bottom` come from
  `env(safe-area-inset-bottom)` and are applied to the help bubble and every bottom sheet. `viewport-fit=cover` in the
  root viewport meta is what makes those insets resolve.

## SoundCloud Submissions & the A&R Queue (always follow)

- **The queue is the only demo inbox** (founder, 2026-12-07): `/contact-us` is the corporate door for partnerships, press
  and general inquiries, and its fourth card sends artists to `/soundcloud-submission` instead of opening the corporate
  form. Never offer a demo by email, and never let the corporate form stand in for the queue.
- **Fifty tracks a week, two a week from one artist** (founder, 2026-12-07): three filled weeks in a row move every artist
  to one a week until a week does not fill. The numbers and the Monday 7:00 AM company-clock reset live in
  `src/lib/soundcloud.ts`; the form closes when the counter hits 50 and returns on its own. Both caps are checked again
  server-side before an upload URL is issued, so the page is never the enforcement.
- **Each track is heard twice** (founder, 2026-12-07): a staff member votes once per pass, and three positive votes approve
  a track for the SoundCloud playlist. The week's most-approved approved track is the Artist Spotlight pick; a super
  admin or the Marketing department's lead publishes it from `/admin/ar-swipe` with their own blurb and the official
  playlist link (`canPublishArtistSpotlight`), and the homepage section stays absent until they do. Never auto-publish a
  pick, and never widen publishing to every staff member who can vote.
- **MP3s stay private** (founder, 2026-12-07): the browser uploads straight to the private `soundcloud-submissions`
  bucket with a signed URL the server issues for the artist's own folder, and playback uses a short-lived signed link.
  The file never travels through a server function's payload, and no bucket is made public for a player.
- **The official playlist link is the founder's** (given 2026-12-07): it lives in `SOUNDCLOUD_PLAYLIST_URL`
  (`src/lib/soundcloud.ts`) and appears on the A&R page for staff and on the submission page for artists, and pre-fills
  the publish form's playlist field. Never invent a second address or a different playlist for the Spotlight.
