-- 2026-12-07: Contact Us asks for a company on a corporate inquiry, separately from the person's name.
-- Optional everywhere else: a support ticket or a general note from an individual simply leaves it null.

alter table public.support_tickets
  add column if not exists company text
  check (company is null or char_length(company) between 1 and 120);

comment on column public.support_tickets.company is
  'The company a corporate inquiry came from. Optional; Contact Us is the only form that asks.';
