ALTER TABLE billing.stripe_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON billing.stripe_events FROM anon, authenticated;
