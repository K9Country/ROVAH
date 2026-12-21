// Public, read-only catalog. The qualified_offers view decides what may be listed.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: unknown, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, ...extra } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "GET") return reply(405, { error: "Method not allowed" });
  try {
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const base = Deno.env.get("SUPABASE_URL")!;
    // Off unless the secret is exactly "true". Update the disclosure and privacy text first.
    const links = Deno.env.get("AFFILIATE_LINKS_ENABLED") === "true";
    const columns = "id,name,description,department_slug,manufacturer,price_cents,image_url,channel,destination_url";
    const r = await fetch(`${base}/rest/v1/qualified_offers?select=${columns}&order=name&limit=1000`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!r.ok) throw Error(`catalog query failed: ${r.status}`);
    // Supplier URLs for dropship items are private. Only approved affiliate links may leave.
    const products = (await r.json()).map(({ destination_url, ...p }: Record<string, unknown>) =>
      links && p.channel === "affiliate" ? { ...p, destination_url } : p);
    // One minute keeps a pulled or recalled item from lingering.
    return reply(200, { products, checkout_enabled: false, affiliate_links_enabled: links },
      { "Cache-Control": "public, max-age=60" });
  } catch (e) {
    console.error(e);
    return reply(503, { error: "Catalog temporarily unavailable" });
  }
});
