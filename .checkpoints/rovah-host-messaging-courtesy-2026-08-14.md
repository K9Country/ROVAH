# ROVAH Host Messaging & Courtesy Waiver Checkpoint — August 14, 2026

## Purpose

Safe return point after the two guest-and-host communication updates below.

## Included application state

- Hosts can attach a photo to a member conversation on web without the browser image-processing round trip that previously blocked the upload.
- The message photo flow accepts JPEG, PNG, and WebP files up to 5 MB, uses the selected browser file on web, and removes an uploaded image if saving its message fails.
- An eligible Courtesy Waiver is visually highlighted and gently pulsed on the guest reservation screen for an exactly one-hour visit.
- The highlighted option explains that it covers the reservation for every selected dog and confirms a $0 Courtesy Waiver reservation without a Stripe charge.

## Source reference

- Application commit: `c87b428` (`Highlight eligible courtesy waiver payments`)
- Included supporting commit: `571a519` (`Fix web message photo uploads`)
- Checkpoint tag: `checkpoint/rovah-host-messaging-courtesy-2026-08-14`
- Project: `C:\Users\north\k9-country`
- Production URL: `https://rovah.dog`

## Verification

- `npm.cmd run lint` completed with 0 errors. Four existing warnings remain outside these updates.

## Deliberately excluded

Private production user data, authentication records, storage objects, payment records, credentials, and unrelated local preview/build folders are not included. This checkpoint preserves committed application and database-migration source only.
