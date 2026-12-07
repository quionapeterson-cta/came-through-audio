-- 2026-12-07, founder: the Songwriter's Journal, co-writer collaboration loop, producer deal room and beat marketplace.
--
-- Every table is owner-scoped. A co-writer reaches one song only after accepting its invite, and a producer reaches one
-- deal only through its own id or accepted invite. The rules that matter more than a policy (three memos, immutable
-- versions, a share that cannot exceed 100) are also enforced here, so a server bug cannot write a state the UI would
-- have to explain.
--
-- Access is derived through SECURITY DEFINER helpers, not policy subqueries, so a policy on songs can read books and
-- collaborators without recursing through their own RLS.

-- ---------------------------------------------------------------- helpers

create or replace function public.journal_book_owner(book uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select user_id from public.journal_books where id = book;
$$;

create or replace function public.journal_song_access(song uuid, member uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when b.user_id = member then 'owner'
      when exists (
        select 1 from public.journal_collaborators c
         where c.song_id = s.id and c.invitee_user_id = member
           and c.status = 'accepted' and c.permission = 'edit'
      ) then 'edit'
      when exists (
        select 1 from public.journal_collaborators c
         where c.song_id = s.id and c.invitee_user_id = member
           and c.status = 'accepted'
      ) then 'view'
      else 'none'
    end
    from public.journal_songs s
    join public.journal_books b on b.id = s.book_id
   where s.id = song
  ), 'none');
$$;

create or replace function public.journal_book_access(book uuid, member uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when b.user_id = member then 'owner'
      when exists (
        select 1
          from public.journal_songs s
          join public.journal_collaborators c on c.song_id = s.id
         where s.book_id = b.id and c.invitee_user_id = member and c.status = 'accepted'
      ) then 'view'
      else 'none'
    end
    from public.journal_books b
   where b.id = book
  ), 'none');
$$;

create or replace function public.deal_party(deal uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.producer_deals d
     where d.id = deal and (d.songwriter_id = member or d.producer_id = member)
  );
$$;

grant execute on function public.journal_book_owner(uuid) to authenticated;
grant execute on function public.journal_song_access(uuid, uuid) to authenticated;
grant execute on function public.journal_book_access(uuid, uuid) to authenticated;
grant execute on function public.deal_party(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- journal

create table if not exists public.journal_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  theme text not null default 'obsidian_dark_leather'
    check (theme in ('obsidian_dark_leather', 'classic_kraft_moleskine', 'midnight_cobalt_velvet', 'studio_parchment')),
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.journal_songs (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.journal_books (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  musical_key text not null default '' check (char_length(musical_key) <= 20),
  bpm integer check (bpm between 20 and 300),
  status text not null default 'Idea'
    check (status in ('Idea', 'In Progress', 'Collab Active', 'Ready for Production', 'Finished')),
  date_stamp date not null default current_date,
  date_circle_day text check (date_circle_day in ('M', 'T', 'W', 'T', 'F', 'S', 'S')),
  reminder_at timestamptz,
  lyrics_json jsonb not null default '{"blocks":[]}'::jsonb,
  scratchpad_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists journal_songs_book_idx on public.journal_songs (book_id, created_at);

create table if not exists public.journal_song_versions (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.journal_songs (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  lyrics_snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists journal_song_versions_song_idx on public.journal_song_versions (song_id, created_at desc);

create table if not exists public.journal_voice_memos (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.journal_songs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  r2_key text not null,
  duration_sec integer not null default 0 check (duration_sec between 0 and 600),
  created_at timestamptz not null default now()
);

create index if not exists journal_voice_memos_song_idx on public.journal_voice_memos (song_id, created_at);

create table if not exists public.journal_stickers (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.journal_books (id) on delete cascade,
  song_id uuid references public.journal_songs (id) on delete cascade,
  sticker_asset text not null check (char_length(sticker_asset) between 1 and 160),
  target_location text not null default 'cover' check (target_location in ('cover', 'page')),
  pos_x numeric not null default 50,
  pos_y numeric not null default 50,
  rotation numeric not null default 0,
  scale numeric not null default 1 check (scale between 0.2 and 4),
  created_at timestamptz not null default now()
);

create index if not exists journal_stickers_book_idx on public.journal_stickers (book_id);

create table if not exists public.journal_collaborators (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.journal_songs (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  invitee_user_id uuid references auth.users (id) on delete set null,
  legal_name text not null check (char_length(legal_name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  proposed_share numeric not null default 50 check (proposed_share between 0 and 100),
  permission text not null default 'edit' check (permission in ('edit', 'comment_only')),
  invite_token text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now()
);

create index if not exists journal_collaborators_song_idx on public.journal_collaborators (song_id);
create index if not exists journal_collaborators_invitee_idx on public.journal_collaborators (invitee_user_id, status);

create table if not exists public.journal_comments (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.journal_songs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  block_index integer not null default 0 check (block_index >= 0),
  comment_text text not null check (char_length(comment_text) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists journal_comments_song_idx on public.journal_comments (song_id, created_at);

-- ---------------------------------------------------------------- producer deals

create table if not exists public.producer_deals (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.journal_songs (id) on delete cascade,
  songwriter_id uuid not null references auth.users (id) on delete cascade,
  producer_id uuid references auth.users (id) on delete set null,
  producer_email text not null check (char_length(producer_email) between 3 and 254),
  invite_token text not null unique,
  license_type text not null default 'non_exclusive'
    check (license_type in ('non_exclusive', 'limited_non_exclusive', 'exclusive')),
  current_offer_cents integer not null default 0 check (current_offer_cents >= 0),
  proposed_by_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'countered', 'accepted_awaiting_payment', 'escrow_funded',
                      'stems_uploaded', 'completed', 'declined')),
  share_lyrics boolean not null default true,
  share_memo boolean not null default false,
  share_key_bpm boolean not null default true,
  delivered_r2_keys jsonb not null default '[]'::jsonb,
  stripe_payment_intent_id text,
  stripe_session_id text,
  platform_fee_bps integer not null default 1000 check (platform_fee_bps between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists producer_deals_song_idx on public.producer_deals (song_id);
create index if not exists producer_deals_producer_idx on public.producer_deals (producer_id, created_at desc);

create table if not exists public.producer_deal_messages (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.producer_deals (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  action_type text not null
    check (action_type in ('offer', 'counter_offer', 'accept', 'decline', 'stems_delivered', 'approved', 'note')),
  amount_cents integer check (amount_cents >= 0),
  license_type text check (license_type in ('non_exclusive', 'limited_non_exclusive', 'exclusive')),
  note text not null default '' check (char_length(note) <= 4000),
  created_at timestamptz not null default now()
);

create index if not exists producer_deal_messages_deal_idx
  on public.producer_deal_messages (deal_id, created_at);

-- ---------------------------------------------------------------- beat storefront

create table if not exists public.producer_beats (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  musical_key text not null default '' check (char_length(musical_key) <= 20),
  bpm integer check (bpm between 20 and 300),
  genre text not null default '' check (char_length(genre) <= 60),
  preview_r2_key text not null default '',
  tagged_preview boolean not null default true,
  non_exclusive_price_cents integer not null default 2999 check (non_exclusive_price_cents >= 0),
  trackout_price_cents integer not null default 9999 check (trackout_price_cents >= 0),
  exclusive_price_cents integer not null default 49900 check (exclusive_price_cents >= 0),
  require_buyer_pro_ipi boolean not null default true,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists producer_beats_store_idx on public.producer_beats (is_published, created_at desc);

create table if not exists public.beat_orders (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  license_tier text not null check (license_tier in ('non_exclusive', 'trackout', 'exclusive')),
  amount_cents integer not null check (amount_cents >= 0),
  buyer_legal_name text not null check (char_length(buyer_legal_name) between 1 and 160),
  buyer_pro text not null default '' check (char_length(buyer_pro) <= 40),
  buyer_ipi text not null default '' check (char_length(buyer_ipi) <= 40),
  stripe_payment_intent_id text,
  stripe_session_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (buyer_id <> producer_id)
);

create index if not exists beat_orders_buyer_idx on public.beat_orders (buyer_id, created_at desc);
create index if not exists beat_orders_producer_idx on public.beat_orders (producer_id, created_at desc);

-- ---------------------------------------------------------------- guard triggers

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists journal_songs_touch on public.journal_songs;
create trigger journal_songs_touch before update on public.journal_songs
  for each row execute function public.touch_updated_at();

drop trigger if exists producer_deals_touch on public.producer_deals;
create trigger producer_deals_touch before update on public.producer_deals
  for each row execute function public.touch_updated_at();

-- Three voice memos a song, whichever writer uploads them.
create or replace function public.journal_memo_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  select count(*) into used from public.journal_voice_memos where song_id = new.song_id;
  if used >= 3 then
    raise exception 'A song keeps three voice memos. Delete one before adding another.';
  end if;
  return new;
end;
$$;

drop trigger if exists journal_memo_limit on public.journal_voice_memos;
create trigger journal_memo_limit before insert on public.journal_voice_memos
  for each row execute function public.journal_memo_guard();

-- A version is evidence: it is written once and never edited or deleted.
create or replace function public.journal_version_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'A version is kept as it was written and cannot be changed or deleted.';
end;
$$;

drop trigger if exists journal_versions_immutable on public.journal_song_versions;
-- Updates only: a song's cascade delete still removes its versions, but no one can rewrite one.
create trigger journal_versions_immutable before update on public.journal_song_versions
  for each row execute function public.journal_version_immutable();

-- ---------------------------------------------------------------- RLS

alter table public.journal_books enable row level security;
alter table public.journal_songs enable row level security;
alter table public.journal_song_versions enable row level security;
alter table public.journal_voice_memos enable row level security;
alter table public.journal_stickers enable row level security;
alter table public.journal_collaborators enable row level security;
alter table public.journal_comments enable row level security;
alter table public.producer_deals enable row level security;
alter table public.producer_deal_messages enable row level security;
alter table public.producer_beats enable row level security;
alter table public.beat_orders enable row level security;

grant select, insert, update, delete on public.journal_books to authenticated;
grant select, insert, update, delete on public.journal_songs to authenticated;
grant select, insert on public.journal_song_versions to authenticated;
grant select, insert, delete on public.journal_voice_memos to authenticated;
grant select, insert, update, delete on public.journal_stickers to authenticated;
grant select, insert, update, delete on public.journal_collaborators to authenticated;
grant select, insert, delete on public.journal_comments to authenticated;
grant select, insert, update on public.producer_deals to authenticated;
grant select, insert on public.producer_deal_messages to authenticated;
grant select, insert, update, delete on public.producer_beats to authenticated;
grant select on public.beat_orders to authenticated;
grant all on table public.journal_books, public.journal_songs, public.journal_song_versions,
  public.journal_voice_memos, public.journal_stickers, public.journal_collaborators,
  public.journal_comments, public.producer_deals, public.producer_deal_messages,
  public.producer_beats, public.beat_orders to service_role;

drop policy if exists "Owners and invited writers read a journal" on public.journal_books;
create policy "Owners and invited writers read a journal" on public.journal_books
  for select to authenticated
  using (public.journal_book_access(id, auth.uid()) <> 'none');
drop policy if exists "A member creates their own journal" on public.journal_books;
create policy "A member creates their own journal" on public.journal_books
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "An owner renames their journal" on public.journal_books;
create policy "An owner renames their journal" on public.journal_books
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Owners and invited writers read songs" on public.journal_songs;
create policy "Owners and invited writers read songs" on public.journal_songs
  for select to authenticated
  using (public.journal_song_access(id, auth.uid()) <> 'none');
drop policy if exists "An owner adds a song to their journal" on public.journal_songs;
create policy "An owner adds a song to their journal" on public.journal_songs
  for insert to authenticated
  with check (public.journal_book_access(book_id, auth.uid()) = 'owner');
drop policy if exists "Owners and editors change a song" on public.journal_songs;
create policy "Owners and editors change a song" on public.journal_songs
  for update to authenticated
  using (public.journal_song_access(id, auth.uid()) in ('owner', 'edit'))
  with check (public.journal_song_access(id, auth.uid()) in ('owner', 'edit'));
drop policy if exists "An owner deletes a song" on public.journal_songs;
create policy "An owner deletes a song" on public.journal_songs
  for delete to authenticated using (public.journal_song_access(id, auth.uid()) = 'owner');

drop policy if exists "Writers read a song's versions" on public.journal_song_versions;
create policy "Writers read a song's versions" on public.journal_song_versions
  for select to authenticated
  using (public.journal_song_access(song_id, auth.uid()) <> 'none');
drop policy if exists "Writers snapshot a version" on public.journal_song_versions;
create policy "Writers snapshot a version" on public.journal_song_versions
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.journal_song_access(song_id, auth.uid()) in ('owner', 'edit')
  );

drop policy if exists "Writers hear a song's memos" on public.journal_voice_memos;
create policy "Writers hear a song's memos" on public.journal_voice_memos
  for select to authenticated
  using (public.journal_song_access(song_id, auth.uid()) <> 'none');
drop policy if exists "A writer adds a memo they own" on public.journal_voice_memos;
create policy "A writer adds a memo they own" on public.journal_voice_memos
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.journal_song_access(song_id, auth.uid()) in ('owner', 'edit')
  );
drop policy if exists "A writer removes their memo" on public.journal_voice_memos;
create policy "A writer removes their memo" on public.journal_voice_memos
  for delete to authenticated
  using (user_id = auth.uid() and public.journal_song_access(song_id, auth.uid()) <> 'none');

drop policy if exists "Writers see the page stickers" on public.journal_stickers;
create policy "Writers see the page stickers" on public.journal_stickers
  for select to authenticated
  using (public.journal_book_access(book_id, auth.uid()) <> 'none');
drop policy if exists "An owner places a sticker" on public.journal_stickers;
create policy "An owner places a sticker" on public.journal_stickers
  for insert to authenticated
  with check (public.journal_book_access(book_id, auth.uid()) = 'owner');
drop policy if exists "An owner moves a sticker" on public.journal_stickers;
create policy "An owner moves a sticker" on public.journal_stickers
  for update to authenticated
  using (public.journal_book_access(book_id, auth.uid()) = 'owner')
  with check (public.journal_book_access(book_id, auth.uid()) = 'owner');
drop policy if exists "An owner removes a sticker" on public.journal_stickers;
create policy "An owner removes a sticker" on public.journal_stickers
  for delete to authenticated using (public.journal_book_access(book_id, auth.uid()) = 'owner');

drop policy if exists "An owner and the invited writer read the invite" on public.journal_collaborators;
create policy "An owner and the invited writer read the invite" on public.journal_collaborators
  for select to authenticated
  using (inviter_id = auth.uid() or invitee_user_id = auth.uid());
drop policy if exists "An owner invites a writer" on public.journal_collaborators;
create policy "An owner invites a writer" on public.journal_collaborators
  for insert to authenticated
  with check (
    inviter_id = auth.uid()
    and public.journal_song_access(song_id, auth.uid()) = 'owner'
  );
drop policy if exists "An owner changes or removes an invite" on public.journal_collaborators;
create policy "An owner changes or removes an invite" on public.journal_collaborators
  for update to authenticated
  using (inviter_id = auth.uid())
  with check (inviter_id = auth.uid());
drop policy if exists "An owner removes an invite" on public.journal_collaborators;
create policy "An owner removes an invite" on public.journal_collaborators
  for delete to authenticated using (inviter_id = auth.uid());

drop policy if exists "Writers read margin notes" on public.journal_comments;
create policy "Writers read margin notes" on public.journal_comments
  for select to authenticated
  using (public.journal_song_access(song_id, auth.uid()) <> 'none');
drop policy if exists "A writer posts their own note" on public.journal_comments;
create policy "A writer posts their own note" on public.journal_comments
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.journal_song_access(song_id, auth.uid()) <> 'none'
  );
drop policy if exists "A writer removes their note" on public.journal_comments;
create policy "A writer removes their note" on public.journal_comments
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "The two parties read a deal" on public.producer_deals;
create policy "The two parties read a deal" on public.producer_deals
  for select to authenticated
  using (songwriter_id = auth.uid() or producer_id = auth.uid());
drop policy if exists "The songwriter opens a deal" on public.producer_deals;
create policy "The songwriter opens a deal" on public.producer_deals
  for insert to authenticated with check (songwriter_id = auth.uid());
drop policy if exists "The two parties update a deal" on public.producer_deals;
create policy "The two parties update a deal" on public.producer_deals
  for update to authenticated
  using (songwriter_id = auth.uid() or producer_id = auth.uid())
  with check (songwriter_id = auth.uid() or producer_id = auth.uid());

drop policy if exists "The two parties read the room" on public.producer_deal_messages;
create policy "The two parties read the room" on public.producer_deal_messages
  for select to authenticated using (public.deal_party(deal_id, auth.uid()));
drop policy if exists "A party writes in the room" on public.producer_deal_messages;
create policy "A party writes in the room" on public.producer_deal_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.deal_party(deal_id, auth.uid()));

drop policy if exists "The store reads published beats" on public.producer_beats;
create policy "The store reads published beats" on public.producer_beats
  for select to authenticated using (is_published or producer_id = auth.uid());
drop policy if exists "A producer lists their own beat" on public.producer_beats;
create policy "A producer lists their own beat" on public.producer_beats
  for insert to authenticated with check (producer_id = auth.uid());
drop policy if exists "A producer edits their own beat" on public.producer_beats;
create policy "A producer edits their own beat" on public.producer_beats
  for update to authenticated
  using (producer_id = auth.uid()) with check (producer_id = auth.uid());
drop policy if exists "A producer removes their own beat" on public.producer_beats;
create policy "A producer removes their own beat" on public.producer_beats
  for delete to authenticated using (producer_id = auth.uid());

drop policy if exists "Buyers and producers read an order" on public.beat_orders;
create policy "Buyers and producers read an order" on public.beat_orders
  for select to authenticated using (buyer_id = auth.uid() or producer_id = auth.uid());

-- ---------------------------------------------------------------- private storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('journal-memos', 'journal-memos', false, 10485760,
   array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/x-m4a', 'audio/aac']),
  ('producer-beats', 'producer-beats', false, 52428800,
   array['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/zip', 'application/zip',
         'application/x-zip-compressed', 'application/octet-stream'])
on conflict (id) do nothing;
