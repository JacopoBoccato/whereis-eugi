-- Preserve the delivery provider of each attempt, so SMTP ambiguity never causes
-- a blind retry or a silent switch between providers.
alter table public.notifications add column if not exists delivery_provider text
  check(delivery_provider in ('gmail','resend'));
