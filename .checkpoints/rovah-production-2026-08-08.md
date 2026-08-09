# ROVAH Production Checkpoint — August 8, 2026

## Purpose

Safe return point for the ROVAH application, including all committed application changes and the database migration history present in this repository at this checkpoint.

## Included application state

- Guest search improvements and saved search preferences.
- Host property search-detail fields and host amenities updates.
- Guest review exposure details.
- Guest property photo carousel and pagination behavior.
- Desktop-only centered application frame; phone layout remains unchanged.
- Host, guest, messaging, reservation, subscription, authentication, and administrator changes currently in the working tree.

## Database migration history included

The following recent production migrations are preserved in source control:

- `20260808023606_fix_messenger_gift_conversation_conflict.sql`
- `20260808115923_add_trash_can_amenity.sql`
- `20260808130000_add_member_search_preferences.sql`
- `20260808220405_add_property_search_details.sql`
- `20260808222217_add_guest_site_exposure_reviews.sql`

## Production verification

- Supabase Auth health endpoint: HTTP 200.
- Supabase REST query endpoint: HTTP 200.
- `rovah.dog` production deployment published through EAS Hosting.
- DMARC DNS record verified publicly on August 8, 2026:
  `v=DMARC1; p=none; rua=mailto:steve.myers@rovah.dog`

## Deliberately excluded

Private production user data, authentication records, storage objects, payment records, and credentials are not copied into Git. This checkpoint preserves the application and reproducible database migration history without exposing private data.
