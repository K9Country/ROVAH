# ROVAH production checkpoint — August 7, 2026

- Purpose: known-good restore point after the current guest site-detail, host-profile, search, messaging, dashboard, and A2P consent work.
- Git tag: `checkpoint/rovah-production-2026-08-07`.
- Application: this checkpoint contains the current ROVAH source files and supplied image assets that are included in Git.
- Database source: this checkpoint includes the Supabase migration and Edge Function changes present in the working tree.
- Live database verification: project `yxxqazikrqweowtkeirr` reports 134 applied migrations, most recently `20260806072629_enable_guest_conversation_hiding`.
- Production web deployment: `https://k9-country.expo.app` was deployed from this code line immediately before this checkpoint.
- Restore procedure: check out this checkpoint tag to restore the application source; use the recorded migration history to review database state before any database rollback.
- Data protection: no customer records or credentials are copied into Git. This checkpoint records the database schema and application changes without exposing private production data.
