-- A beat is a whole instrumental, so a WAV master (30–40 MB for three minutes) and most 320 kbps MP3s were over the
-- memo bucket's 10 MB ceiling. Storage refused them with a bare 400, which reached the writer as "the beat didn't finish
-- uploading" (founder, 2026-12-07: "beats still won't upload from the picker"). The bucket now matches the producer
-- store's 50 MB, while voice memos and stems keep their own 10 MB cap in the app.
update storage.buckets
set file_size_limit = 52428800
where id = 'journal-memos';

-- Cover art for a public beat page lives in the producer bucket beside the preview.
update storage.buckets
set allowed_mime_types = array(
  select distinct unnest(coalesce(allowed_mime_types, '{}'::text[]) || array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ])
)
where id = 'producer-beats';
