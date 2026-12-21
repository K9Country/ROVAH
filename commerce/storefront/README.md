# ROVAH shop review

Serve index.html as a static site. The parent directory contains the earlier Vite prototype. Keep the shop separate from the dog park app. The catalog is read-only, and checkout is disabled. The only public API used here is the dedicated storefront-catalog function. No credentials are needed in the browser.

From commerce/tests with Chrome installed, run `npm install --prefix . --no-save --ignore-scripts playwright-core@1.56.1` and `node shop.mjs`. The tests mock products in Chrome only, then check the live read-only endpoint. Run qualification.sql only in the dedicated shop database. It rolls back fixtures internally. The function source mirrors the deployed version. Never deploy it against the reservation project.


The shop browser workflow creates a 14-day ROVAH-shop-review ZIP after all tests pass. Extract it and open index.html in Chrome. Images and navigation are built in. The read-only product catalog requires a connection. Search includes all departments, guide types and approved products by brand or name. All product and guide names entered in search stay in the browser.

For hosting, use only this tested index.html at the root of the isolated shop origin. Leave the parent Vite demo, tests and Supabase sources out. Check HTTPS, all routes, review policy text, image permissions and the catalog on the final origin before advertising. Never point the reservation domain at this build.
