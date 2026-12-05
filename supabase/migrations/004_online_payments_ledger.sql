-- 004: online payments land in the staff ledger exactly once.
--
-- Card / Tabby / Tamara payments against a staff-issued bill are written to
-- client_payments by the payment webhook with bank_ref = 'online:<provider order ref>'.
-- Payment providers can deliver the same webhook more than once; this index makes a
-- second ledger entry for the same order impossible, even if two deliveries race.
-- Safe to run again.

create unique index if not exists client_payments_online_ref_key
  on public.client_payments (bank_ref)
  where bank_ref like 'online:%' and not void;
