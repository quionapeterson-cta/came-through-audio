-- The Beat Store's own entry in the staff log (founder, 2026-12-10).
--
-- A refused beat payment, a charge on a producer's connected account or a card clone keeps its Stripe code and message in
-- billing_actions, next to the billing console's own rows. Admin's Beat Store check reads them so staff see why a
-- purchase failed instead of waiting for the buyer to write in.
ALTER TABLE public.billing_actions DROP CONSTRAINT IF EXISTS billing_actions_action;
ALTER TABLE public.billing_actions
  ADD CONSTRAINT billing_actions_action CHECK (
    action IN (
      'refund',
      'cancel_plan',
      'resume_plan',
      'pause_alert',
      'free_month',
      'beat_store_failure'
    )
  );
