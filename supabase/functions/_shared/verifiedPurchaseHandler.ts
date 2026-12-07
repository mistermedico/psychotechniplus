import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.105.4';
import { IQ_PRODUCTS, parseVerifiedGrants } from './purchaseEntitlements.ts';
import { PINNED_REVENUECAT_IOS_KEY } from './revenuecatProject.ts';
import { configuredIQTests } from './purchaseReadiness.ts';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,x-client-info,apikey,content-type', 'Access-Control-Allow-Methods': 'POST,OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function verifiedPurchaseHandler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL') ?? '', anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '', service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !anon || !service) return json({ error: 'Server configuration unavailable' }, 503);
  const client = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user || user.is_anonymous) return json({ error: 'Authenticated account required' }, 401);
  // The project is pinned by deployment configuration, never a client-supplied
  // API key, product, user ID, price, claimed receipt or premium boolean.
  const key = Deno.env.get('REVENUECAT_IOS_API_KEY')?.trim() || PINNED_REVENUECAT_IOS_KEY;
  if (!key.startsWith('appl_')) return json({ error: 'Purchase verification unavailable' }, 503);
  try {
    const response = await fetch('https://api.revenuecat.com/v1/subscribers/' + encodeURIComponent(user.id), {
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' }, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return json({ error: 'Store verification unavailable' }, 502);
    const grants = parseVerifiedGrants(await response.json());
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const verifiedAt = new Date().toISOString();
    // One atomic statement replaces every known grant, including revocations.
    const { error } = await admin.from('purchase_entitlements').upsert(grants.map(grant => ({ ...grant, user_id: user.id, verified_at: verifiedAt, source: 'revenuecat' })), { onConflict: 'user_id,entitlement_key' });
    if (error) return json({ error: 'Could not persist verified ownership' }, 503);
    const { data: profile, error: profileError } = await admin.from('user_profiles').select('is_premium').eq('id', user.id).maybeSingle();
    if (profileError) return json({ error: 'Could not read existing access' }, 503);
    const ownedTests = Object.entries(IQ_PRODUCTS).filter(([, spec]) => grants.some(g => g.entitlement_key === spec.entitlement && g.active)).map(([id]) => id);
    // A catalog failure must never block restoration of independently verified
    // ownership, but it always blocks a new charge. Do not cache readiness.
    let purchasableTests: Array<keyof typeof IQ_PRODUCTS> = [];
    try {
      const catalog = await fetch('https://api.revenuecat.com/v1/product_entitlement_mapping', {
        headers: { Authorization: 'Bearer ' + key, Accept: 'application/json', 'X-Platform': 'iOS' }, signal: AbortSignal.timeout(10000),
      });
      if (catalog.ok) purchasableTests = configuredIQTests(await catalog.json());
    } catch { /* restoration remains available; purchases fail closed */ }
    return json({ ok: true, verified: true, synced: true, userId: user.id, ownedTests,
      purchasableTests, isPremium: profile?.is_premium === true || grants.some(g => g.entitlement_key === 'premium' && g.active), verifiedAt });
  } catch { return json({ error: 'Store verification unavailable' }, 502); }
}
