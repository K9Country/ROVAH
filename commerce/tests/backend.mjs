// Runs every migration, the SQL checks and the catalog function on this machine.
// Uses an in-memory Postgres (PGlite). Never connects to Supabase.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
const at = path => new URL(path, import.meta.url);
const read = path => readFile(at(path), 'utf8');

const db = new PGlite();
await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
const folder = '../supabase/migrations/';
for (const file of (await readdir(at(folder))).sort()) await db.exec(await read(folder + file));
await db.exec(await read('private-access.sql'));
await db.exec(await read('qualification.sql'));
console.log('Migrations, private access and publication gate passed');

let handler, upstream;
const env = { SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test-only' };
globalThis.Deno = { serve: fn => { handler = fn; }, env: { get: name => env[name] } };
globalThis.fetch = async () => upstream();
await import('../supabase/functions/storefront-catalog/index.ts');
const call = async (method = 'GET') => handler(new Request('https://shop.invalid/', { method }));
const rows = ['affiliate', 'dropship'].map(channel => ({ id: channel, channel, destination_url: 'https://partner.invalid/' + channel }));
upstream = () => Response.json(rows);

let body = await (await call()).json();
assert.equal(body.checkout_enabled, false);
assert.equal(body.affiliate_links_enabled, false);
assert.ok(body.products.every(p => !('destination_url' in p)), 'Links leaked while off');
env.AFFILIATE_LINKS_ENABLED = 'true';
body = await (await call()).json();
assert.equal(body.checkout_enabled, false);
assert.deepEqual(body.products.map(p => p.destination_url), ['https://partner.invalid/affiliate', undefined]);
assert.equal((await call('POST')).status, 405);
assert.equal((await call('OPTIONS')).status, 200);
console.error = () => {};
upstream = () => new Response('private detail', { status: 500 });
const down = await call();
assert.equal(down.status, 503);
assert.equal(down.headers.get('cache-control'), 'no-store');
assert.deepEqual(await down.json(), { error: 'Catalog temporarily unavailable' });
console.log('Catalog function passed: links off by default, supplier URLs private, errors hidden');
