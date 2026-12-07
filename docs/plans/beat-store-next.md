# Beat store — next build

Read of the live code on 2026-12-07. Nothing here is built yet; this is the shape to build against.

## What is there now

- `producer_beats` (`20261207043241_journal-deals-beats.sql`): `title, musical_key, bpm, genre, preview_r2_key, cover_r2_key, tagged_preview, non_exclusive_price_cents default 2999, trackout_price_cents default 9999, exclusive_price_cents default 49900, require_buyer_pro_ipi, is_published, is_public, public_slug, created_at`.
- `beat_orders`: `beat_id, buyer_id, producer_id, license_tier ('non_exclusive'|'trackout'|'exclusive'), amount_cents, buyer_legal_name/pro/ipi, stripe_payment_intent_id, stripe_session_id, paid_at`, plus payout columns from `20261207130000_producer-payouts.sql` (`platform_fee_bps` default 1000, `payout_status`, `stripe_transfer_id, paid_out_at, payout_error`).
- `openOrder` (`journal.server.ts`) refuses buying your own beat or an unpublished one; `buyProducerBeat` computes the amount from the row with `beatPrice()` and never from the request, opens Stripe Checkout and records `stripe_session_id`; the webhook (`journal-payments.server.ts`) marks the order paid and `payouts.server.ts` transfers the producer's share.
- Public page `src/routes/beat.$slug.tsx` reads `publicBeat()` (signed preview/cover, three prices) and links signed-out buyers to `/login?next=…`; a new `/store` page lists every public beat (`listPublicBeats`), and `/beat/<slug>` is the per-beat link.
- Prices currently shown on live beats are the old defaults: Lease $29.99, Trackout $99.99, Exclusive $499.

## Requests and the reading taken

| # | Request | Build shape |
|---|---|---|
| 1 | Choose a lease **or make an offer** from the store and from a beat's link | `beat_offers` + offer dialog on `/beat/<slug>` and `/store` |
| 5 | Edit an uploaded beat | fix the write path, then prefill the same dialog |
| 9 | Upload trackouts | `beat_files` + signed uploads/downloads |
| 10 | File type per beat decides the lease price | 2×2 license matrix replaces the three price columns |
| 3/4/6/7/8 | Key/Genre dropdowns, master storefront + master link, lease terms on click, available lease highlighted | Shipped or shipping separately (`beat-lease-terms.ts`, `/store`) |
| 11 | Prices correct | see "Price matrix" — the founder's numbers replace the old defaults |

**Founder-stated prices (2026-12-07):** MP3 non-exclusive **$14.99**, MP3 exclusive **$250**, WAV non-exclusive **$29.99**, WAV exclusive **$300**.

**Reading of the wording (not a settled decision):** "trackouts" and "WAV" are taken to be the same deliverable — the WAV/trackout lease. If they are meant as two separate products (WAV master vs full stem trackout), that is a third file kind with its own price and this plan needs one more row in the matrix. Confirm before Phase 3.

## Price matrix (Phase 3)

Replace the three price columns with a matrix, because 4 products cannot live in 3 columns:

```sql
create table public.producer_beat_licenses (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats(id) on delete cascade,
  format text not null check (format in ('mp3','wav')),
  exclusivity text not null check (exclusivity in ('non_exclusive','exclusive')),
  price_cents integer not null check (price_cents >= 100),
  is_offered boolean not null default true,
  unique (beat_id, format, exclusivity)
);
```

- Defaults written when a beat is listed: `('mp3','non_exclusive',1499)`, `('mp3','exclusive',25000)`, `('wav','non_exclusive',2999)`, `('wav','exclusive',30000)`.
- Backfill from the old columns: `non_exclusive → ('mp3', non_exclusive)`, `trackout → ('wav', non_exclusive)`, `exclusive → ('mp3', exclusive)`; add `('wav', exclusive, 30000)` where missing. Old columns stay read-only until every reader is on the matrix, then drop in a later migration.
- `is_offered = false` is how a producer says "MP3 only" or "no exclusive"; the page shows it as **Not offered**, never $0.
- A beat's own format is derived from which master files exist (`beat_files`), and the matrix is seeded to match — the producer can still price a WAV lease higher than the MP3 lease.
- `beat_orders` adds `format`, `exclusivity`, keeps `license_tier` for old rows (nullable later) and a check that the price paid equals the matrix price at the time of order (stamped on the order, never re-read at payout).

## Files and trackouts (Phase 3)

```sql
create table public.producer_beat_files (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats(id) on delete cascade,
  kind text not null check (kind in ('preview','master_mp3','master_wav','trackout_zip')),
  r2_key text not null,
  bytes bigint,
  created_at timestamptz not null default now(),
  unique (beat_id, kind)
);
```

- Uploads go straight to the private `producer-beats` bucket under `${userId}/…` with a signed upload URL (same pattern as `createBeatPreviewUpload`), never through a server function payload. 50 MB cap for audio, 250 MB for a trackout ZIP (raise the bucket's own limit in the same migration).
- The preview stays tagged and streamable; masters are signed only after `paid_at` is set, for the buyer of that order (`downloadBeatFiles(orderId)` checks `buyer_id` and `paid_at` and returns short-lived links).
- Deleting or replacing a master is blocked once a paid order exists for the license it fulfils (or replaced only for future orders, keeping the old key against the old order).

## Offers (Phase 2)

```sql
create table public.beat_offers (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  producer_id uuid not null references auth.users(id) on delete cascade,
  format text not null check (format in ('mp3','wav')),
  exclusivity text not null check (exclusivity in ('non_exclusive','exclusive')),
  amount_cents integer not null check (amount_cents >= 100),
  message text check (char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired','withdrawn','paid')),
  expires_at timestamptz not null default now() + interval '7 days',
  responded_at timestamptz,
  order_id uuid references public.beat_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  check (buyer_id <> producer_id)
);
create unique index beat_offers_one_pending on public.beat_offers (beat_id, buyer_id) where status = 'pending';
```

Rules:

- One pending offer per buyer per beat; a new offer replaces the old one (withdraw then insert).
- Server clamps `amount_cents` to `[100, matrix price]` — an offer above list price is a checkout, not an offer; the UI offers "Buy at $X" beside it.
- An offer is **not a payment**. Accepting it creates a `beat_orders` row with `offer_id`, the agreed `amount_cents`, `paid_at = null`, and answers the offer `accepted`. The buyer then opens the same Stripe Checkout (`buyAcceptedOffer`) — the amount comes from the stored order, never the request. `paid` is set by the webhook exactly like a normal order.
- Accepting an offer on an exclusive product does not block another buyer until payment; a paid exclusive order makes the beat unavailable (below).
- Expiry: `expireBeatOffers()` in the daily pass marks `pending` past `expires_at` as `expired`; accepted-but-unpaid offers expire after 72 h by cancelling their unpaid order.
- Producer sees offers in the journal's beat hub (accept / decline / counter by declining and letting the buyer re-offer); buyer sees their offers with status and the pay link.

## Editing a listing (Phase 1, smallest)

Current path is unsafe: `saveBeat` always writes `preview_r2_key: input.previewKey`, and the edit UI has no key to send, so a metadata-only edit erases the audio. Also `beatInput` requires the field.

- `saveBeat`: on update, omit `preview_r2_key` when no new preview was uploaded; keep the stored key. Same for `cover_r2_key`.
- `beatInput`: `previewKey` optional; refused on create when empty.
- Never accept `producer_id`, `public_slug`, `is_published` ownership or prices from the browser without re-deriving them server-side.
- An edit cannot lower a price below a paid order's stamp, cannot retype a sold exclusive beat, and cannot unlist a beat with a pending accepted offer without cancelling that order.

## RLS and the server line

- `producer_beat_licenses`, `producer_beat_files`: owner select/insert/update/delete; **no anon read**; the public page reads through `publicBeat()` with the service role and returns only offered tiers and file *kinds*, never keys.
- `beat_offers`: buyer and producer select; inserts and status changes go through server functions with the service role (`openBeatOffer`, `respondBeatOffer`, `buyAcceptedOffer`), each re-checking ownership, `status`, and `expires_at`. No client update policy.
- Bucket policies: owner writes under `${userId}/…` only; buyer downloads through signed URLs issued by a server function after `paid_at`.
- Store page: still only `is_published and is_public`; the existing RLS policy letting any signed-in member read every `is_published` row should be narrowed to public-or-owner before the store grows (a private beat is currently readable by any authenticated user).

## Stripe

- Offers never create a Checkout Session until accepted and the buyer asks to pay; the session's `metadata` carries `orderId` and `offerId`.
- Idempotency: one session per order (reuse `stripe_session_id` if it exists and is open); webhook is the only writer of `paid_at`.
- Amount is snapshotted on the order; a later price edit never changes what a buyer owes or what the producer is paid.
- Payouts unchanged: gross minus `platform_fee_bps`, per order, idempotency key per order row, `pending` when no Connect account.

## Migration order

1. `20261208..._beat-edit-safe.sql` — no schema change; only the `saveBeat`/`beatInput` behaviour (Phase 1).
2. `..._beat-licenses.sql` — create matrix table, backfill, leave old columns.
3. `..._beat-files.sql` — files table + bucket limits.
4. `..._beat-offers.sql` — offers table + indexes + order columns (`offer_id`, `format`, `exclusivity`, `license_price_cents`).
5. Constraints last: tighten `beat_orders` checks, drop old price columns once nothing reads them.
6. Narrow the `producer_beats` select policy to public-or-owner in the same pass as the store release.

## Build order

- **Phase 1 (small):** edit-safe write path + prefilled edit dialog; price defaults for new listings to the founder numbers; correct the two live beats' rows only with the founder's say (they are producers' prices, not defaults).
- **Phase 2:** offers end to end (table, server, buyer dialog with "lease or offer", producer inbox in the journal, accepted-offer checkout).
- **Phase 3:** matrix + files + trackout upload/download; public page and store tiles read the matrix; checkout takes `format`/`exclusivity`.
- **Phase 4:** storefront polish (producer shelves, search, master link `…/store` already live), availability (paid exclusive hides the beat), and price auditing in Admin.

## Never trust from the browser

Price, amount, format, exclusivity, producer id, ownership, `is_public`, offer status/expiry, storage keys, and whether a file is downloadable. Every one is re-derived or re-checked on the server.

## Open questions for the founder

1. WAV lease vs trackout stems: one product or two? (Plan assumes one.)
2. Should a paid exclusive remove the beat from the store automatically, or stay listed with "Exclusive sold"?
3. Offer limits: allow offers on exclusive only, or every tier? Any minimum below 50% of list?
4. Are the founder prices defaults for **new** listings only, or should existing beats be repriced too?
