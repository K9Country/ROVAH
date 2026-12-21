# ROVAH shop review

Serve index.html as a static site. The parent directory contains the earlier Vite prototype. Keep the shop separate from the dog park app. The catalog is read-only, and checkout is disabled. The only public API used here is the dedicated storefront-catalog function. No credentials are needed in the browser.

From commerce/tests with Chrome installed, run `npm install --prefix . --no-save --ignore-scripts playwright-core@1.56.1` and `node shop.mjs`. The tests mock products in Chrome only, then check the live read-only endpoint. 

Run `npm install --prefix . --no-save --ignore-scripts @electric-sql/pglite@0.3.16` and `node backend.mjs` (Node 24) to check the migrations, access rules and catalog function in a local in-memory database. It never connects to Supabase.

Links: `#category/2` opens a department and `#category/2/3` opens one of its guide types. Images are embedded as WebP.


The shop browser workflow creates a 14-day ROVAH-shop-review ZIP after all tests pass. Extract it and open index.html in Chrome. Images and navigation are built in. The read-only product catalog requires a connection. Search includes all departments, guide types and approved products by brand or name. All product and guide names entered in search stay in the browser.

For hosting, use only this tested index.html at the root of the isolated shop origin. Leave the parent Vite demo, tests and Supabase sources out. Check HTTPS, all routes, review policy text, image permissions and the catalog on the final origin before advertising. Never point the reservation domain at this build.
