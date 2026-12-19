# Launch gates

- Verify original logo assets and usage rights.
- Approve actual products, prices, delivery promises and refund terms.
- Run npm install, npx tsc --noEmit, npm run build and browser smoke tests.
- Verify mobile navigation, keyboard access, category filters and cart removal.
- Provision isolated commerce backend only after confirming cost.
- Implement server-authoritative prices and test-mode checkout; verify signed webhooks and idempotent fulfillment.
- Validate order access, privacy, tax obligations, email delivery and refund handling.
- Keep live checkout disabled until all gates pass.
- Never commit secrets or customer records to this repository.
