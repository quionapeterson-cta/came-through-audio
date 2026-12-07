-- An MP3 can arrive labelled `audio/mp3` or `audio/x-mpeg` (some phones and browsers), and a producer's beat is often a
-- FLAC, AIFF or OPUS export. The private memo bucket refused those with a bare 400, so a writer who picked an MP3 beat
-- saw the upload fail (founder, 2026-12-07). The bucket accepts every type the beat picker offers.
update storage.buckets
set allowed_mime_types = array[
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/x-mpeg',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  'audio/flac',
  'audio/x-flac',
  'audio/aiff',
  'audio/x-aiff',
  'audio/opus'
]
where id = 'journal-memos';
