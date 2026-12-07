-- The circled day is now stored as the day's index ("0"–"6"), because the first build stored the letter and "T" lit
-- Tuesday and Thursday at once. The old letters stay valid so every row written before this change still reads, and a
-- song saved before the migration is applied keeps its letter until its next save.

alter table public.journal_songs drop constraint if exists journal_songs_date_circle_day_check;

alter table public.journal_songs
  add constraint journal_songs_date_circle_day_check
  check (
    date_circle_day is null
    or date_circle_day in ('0', '1', '2', '3', '4', '5', '6', 'M', 'T', 'W', 'F', 'S')
  );
