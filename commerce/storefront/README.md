# ROVAH shop review

Serve index.html as a static site. The parent directory contains the earlier Vite prototype. Keep the shop separate from the dog park app. The catalog is read-only, and checkout is disabled. The only public API used here is the dedicated storefront-catalog function. No credentials are needed in the browser.

From commerce/tests with Chrome installed, run `npm install --prefix . --no-save --ignore-scripts playwright-core@1.56.1` and `node shop.mjs`. The tests mock products in Chrome only, then check the live read-only endpoint. Run qualification.sql only in the dedicated shop database. It rolls back fixtures internally. The function source mirrors the deployed version. Never deploy it against the reservation project.
