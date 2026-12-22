# Shop backend

This directory belongs only to the dedicated ROVAH commerce project. Never link it to the recreation app database. All migrations are applied. The current `storefront-catalog` source is tested locally but **not deployed yet**. The first file mirrors the initial schema and department seed while excluding confidential supplier and history rows. Keep private product data, applications and keys outside Git.

The public function accepts GET and OPTIONS and exposes a limited projection of qualified offers. The database view checks publication intent, a non-placeholder SKU, partner approval, HTTPS destinations and images, a price for dropship items, review flags, six verified evidence types, and a current recall check. Human review must still confirm actual SKU identity, rights, origin, quality, safety, domestic shipping and written blind fulfillment terms for dropshipping.

To test after changes, run the rollback fixture in ../tests/qualification.sql and verify the public GET from Chrome. No checkout or referral links are active.

Partner links stay off until the function secret `AFFILIATE_LINKS_ENABLED` is exactly `true`. Before setting it, get a signed affiliate agreement, then update the affiliate disclosure, privacy and terms text in the storefront, which now say no affiliate links are active. Supplier URLs for dropship items are never returned. The tests never submit orders.
