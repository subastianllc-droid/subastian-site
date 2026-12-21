# Live migrations (exported from the production database)

These are the exact SQL changes applied to the live Supabase project (`yhasuhzqykikacwezwyu`)
that were not yet in `../migrations/`. They were exported from `supabase_migrations.schema_migrations`
on 2026-12-21 so the repo matches what is running. File names use the live migration version.

Some overlap with the older hand-written files in `../migrations/` (for example the waitlist and
email system in `20261019_prelaunch_funnel.sql`). The live database is the source of truth: when the
two disagree, these files describe what actually ran. No secrets are stored here; values such as
`mail.settings.stripe_audit_whsec` are set directly in the database, never in git.
