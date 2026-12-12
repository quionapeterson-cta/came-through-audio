-- One catalog for beats, merch and packs (founder, 2026-12-12).
--
-- Every store row stays on `producer_beats`, so nothing is uploaded twice. `item_type` says what the row sells:
-- a beat appears in Beat Hub and Studio -> BEAT STORE, merch and packs appear on the label store's own category tabs.
-- A row written before this column existed is a beat, so the default keeps every existing listing where it was.

alter table public.producer_beats
  add column if not exists item_type text not null default 'beat'
    check (item_type in ('beat', 'merch', 'pack'));

create index if not exists producer_beats_item_type_idx
  on public.producer_beats (item_type, is_published, is_public);
