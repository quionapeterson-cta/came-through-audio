-- 2026-12-07: the SoundCloud caps and the approval flag are enforced in the database, not only by the server's
-- read-then-write check. Two artists submitting in the same second could both pass a 49/50 check, and two staff voting
-- at once could both see two approvals and leave the third unrecorded.
--
-- The week's inserts take an advisory lock, so counting and inserting happen as one step. A vote takes the same kind of
-- lock on its submission before the approval count, so the third positive vote always sets `approved_at`.
--
-- The sentences raised here are the ones the page shows; src/lib/soundcloud.ts keeps the same numbers.

create or replace function public.guard_soundcloud_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
  mine integer;
  filled integer;
  streak integer := 0;
  artist_limit integer;
begin
  -- One lock per submission week: a second insert waits, then counts the first one.
  perform pg_advisory_xact_lock(hashtext('soundcloud-week:' || new.week_start::text)::bigint);

  select count(*) into used
    from public.soundcloud_submissions
   where week_start = new.week_start;
  if used >= 50 then
    raise exception 'Our ears are full! The queue opens again Monday at 7:00 AM ET.';
  end if;

  select count(*) into mine
    from public.soundcloud_submissions
   where week_start = new.week_start and user_id = new.user_id;

  -- Three filled weeks in a row (the three immediately before this one) tighten every artist to one submission.
  for back in 1..3 loop
    select count(*) into filled
      from public.soundcloud_submissions
     where week_start = new.week_start - (back * 7);
    exit when filled < 50;
    streak := streak + 1;
  end loop;

  artist_limit := case when streak >= 3 then 1 else 2 end;
  if mine >= artist_limit then
    raise exception 'You have reached your submission limit for this week.';
  end if;

  return new;
end;
$$;

drop trigger if exists soundcloud_submission_guard on public.soundcloud_submissions;
create trigger soundcloud_submission_guard
  before insert on public.soundcloud_submissions
  for each row execute function public.guard_soundcloud_submission();

create or replace function public.mark_soundcloud_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('soundcloud-vote:' || new.submission_id::text)::bigint);

  update public.soundcloud_submissions
     set approved_at = coalesce(approved_at, now())
   where id = new.submission_id
     and approved_at is null
     and (
       select count(*)
         from public.soundcloud_votes
        where submission_id = new.submission_id and vote = 'approve'
     ) >= 3;

  return new;
end;
$$;

drop trigger if exists soundcloud_vote_approval on public.soundcloud_votes;
create trigger soundcloud_vote_approval
  after insert or update of vote on public.soundcloud_votes
  for each row execute function public.mark_soundcloud_approval();
