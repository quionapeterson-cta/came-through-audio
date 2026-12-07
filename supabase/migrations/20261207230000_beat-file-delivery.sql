-- Beat file delivery (founder, 2026-12-07): a producer uploads the files a licence actually delivers — the untagged MP3,
-- the WAV master and, when they have one, a trackout ZIP — and a paid order gets them. The preview stays a preview;
-- these keys are only ever read on the server and handed out as short-lived signed links to the buyer of a paid order.
alter table public.producer_beats
  add column if not exists master_mp3_key text not null default '',
  add column if not exists master_wav_key text not null default '',
  add column if not exists trackout_zip_key text not null default '';

-- One confirmation email per order, and the moment delivery became possible. Both stay null until the money is in.
alter table public.beat_orders
  add column if not exists delivered_at timestamptz,
  add column if not exists license_email_sent_at timestamptz;

-- A Checkout Session is one order. The webhook and the browser return both key on it, so a retry must find one row.
create unique index if not exists beat_orders_session_idx
  on public.beat_orders (stripe_session_id)
  where stripe_session_id is not null;

-- The bucket opened at 50 MB for a preview. A three-minute WAV and a trackout ZIP are bigger, and storage refuses an
-- oversized signed upload with a bare 400 before any app check runs.
update storage.buckets
set file_size_limit = 524288000,
    allowed_mime_types = array(
      select distinct type
      from unnest(
        coalesce(allowed_mime_types, array[]::text[])
          || array['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave',
                   'application/zip', 'application/x-zip-compressed', 'application/octet-stream']
      ) as type
    )
where id = 'producer-beats';

-- The trackout price stays $99 by default for a producer who uploads trackouts (founder, 2026-12-07). The column already
-- defaults to 9999 from 20261207043241_journal-deals-beats.sql; this only puts it back if an environment drifted.
alter table public.producer_beats
  alter column trackout_price_cents set default 9999;
