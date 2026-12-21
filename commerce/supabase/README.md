# Shop backend

This directory belongs only to the dedicated ROVAH commerce project. Never link it to the recreation app database. The two migrations are already applied there. The first file mirrors the initial schema and department seed while excluding confidential supplier and history rows. Keep private product data, applications and keys outside Git.

The public function accepts GET and OPTIONS and exposes a limited projection of qualified offers. The database view checks publication intent, a non-placeholder SKU, partner approval, HTTPS destinations and images, a price for dropship items, review flags, six verified evidence types, and a current recall check. Human review must still confirm actual SKU identity, rights, origin, quality, safety, domestic shipping and written blind fulfillment terms for dropshipping.

To test after changes, run the rollback fixture in ../tests/qualification.sql and verify the public GET from Chrome. No checkout or referral links are active. The tests never submit orders.
