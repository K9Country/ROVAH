# ROVAH Production Checkpoint — August 14, 2026

## Purpose

Safe return point after restoring resilient entry routing and adding private production-health and browser-error monitoring.

## Included application state

- A restored but unresolved browser session is routed safely to `/choose-path` instead of producing a blank screen.
- The public production entry page and its web bundle are checked every five minutes.
- Two consecutive failed checks trigger a private email and SMS alert; recovery also sends a private alert.
- Serious browser render errors and unhandled browser errors are reported privately, with rate limiting to prevent repeated alerts.
- A browser render crash displays a recovery screen rather than a blank page.
- Monitoring reports only an error type, page path, and short technical message; it does not report visitor identity, session data, reservations, or payments.
- Production web deployment is published through EAS Hosting at `https://rovah.dog`.

## Source reference

- Application commit: `53870b9` (`Add private client error monitoring`)
- Included supporting commit: `45d3492` (`Add production health alerts`)
- Included recovery commit: `bb4a67e` (`Recover from stale web sessions`)
- Production web deployment: `https://k9-country--ec2qwe3u60.expo.app`
- Production URL: `https://rovah.dog`
- Production Supabase project: `yxxqazikrqweowtkeirr`

## Verification

- `npm.cmd run lint` completed with 0 errors; four existing warnings remain outside these changes.
- `npx.cmd expo export --platform web` completed successfully.
- `report-client-error` and `monitor-rovah-production` Supabase Edge Functions are deployed.
- The production health monitor completed successful checks with zero recorded failures and no open incident.
- `https://rovah.dog/choose-path` responded with HTTP 200 and a production web bundle after publishing.
- No test email or SMS was sent during verification.

## Deliberately excluded

Private production user data, authentication records, storage objects, payment records, credentials, and unrelated local preview/build folders are not included. This checkpoint preserves the deployed source and recovery references without exposing private data.
