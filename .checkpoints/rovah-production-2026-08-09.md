# ROVAH Production Checkpoint — August 9, 2026

## Purpose

Safe return point for the ROVAH application as deployed to production after the site-scoped Promotion Center correction.

## Included application state

- Promotion Center uses a compact Site 1 / Site 2 switcher.
- Each site's promotion audience, message, and performance history are kept separate from the other site.
- Guest-host conversations are property-scoped and guests can initiate a conversation with a host.
- Messenger content blocks phone numbers, email addresses, URLs, and exact street addresses.
- Administrator reservation-notification emails are disabled; guest confirmations and host notices remain enabled.
- Production web deployment is published through EAS Hosting.

## Database migration history included

All tracked Supabase migrations through:

- `20260809113455_enforce_message_content_policy.sql`

## Source reference

- Application commit: `4269ed7` (`Simplify promotion site selection`)
- Production URL: `https://rovah.dog`

## Deliberately excluded

Private production user data, authentication records, storage objects, payment records, and credentials are not copied into Git. This checkpoint preserves the deployed application source and reproducible database migration history without exposing private data.
