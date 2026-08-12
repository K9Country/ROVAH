# ROVAH Production Checkpoint — August 12, 2026

## Purpose

Safe return point for the ROVAH application after improving the guest reservation experience and one-hour visit reminder.

## Included application state

- The guest reservations page is titled **Unleashed Reservations**, with an **Upcoming** section.
- Each confirmed upcoming visit displays its full site address in a tappable **Get directions** card.
- The directions card opens the guest's maps app and does not appear on active, past, or cancelled reservations.
- Opted-in guests receive their one-hour SMS reminder with the full site address, visit date and time, and attending dogs.
- Production web deployment is published through EAS Hosting at `https://rovah.dog`.
- The `notify-reservation-reminders` Supabase Edge Function is deployed to the linked production project.

## Source reference

- Application commit: `5c66e3f` (`Improve reservation directions and reminders`)
- Production web deployment: `https://k9-country--s17kqhxx8c.expo.app`
- Production URL: `https://rovah.dog`

## Verification

- `npm.cmd run lint` completed with 0 errors; four existing warnings remain outside this change.
- The EAS Hosting deployment was promoted to production.
- `rovah.dog` responded with HTTP 200 after deployment.
- Supabase confirmed deployment of `notify-reservation-reminders`.

## Deliberately excluded

Private production user data, authentication records, storage objects, payment records, credentials, and unrelated local preview/build folders are not included. This checkpoint preserves the deployed source and deployment references without exposing private data.
