// Pure grant rules shared by both purchase endpoints and offline regressions.
export const IQ_PRODUCTS = {
  logic: { product: 'com.psychotechniplus.iq.logic', entitlement: 'iq_logic' },
  sequences: { product: 'com.psychotechniplus.iq.sequences', entitlement: 'iq_sequences' },
  spatial: { product: 'com.psychotechniplus.iq.spatial', entitlement: 'iq_spatial' },
} as const;
export const PREMIUM_PRODUCTS = ['com.psychotechniplus.premium.weekly', 'com.psychotechniplus.premium.monthly', 'com.psychotechniplus.premium.lifetime'];
type Entitlement = { product_identifier?: unknown; purchase_date?: unknown; expires_date?: unknown; grace_period_expires_date?: unknown; refunded_at?: unknown; revoked_at?: unknown };
export type VerifiedGrant = { entitlement_key: string; product_id: string | null; active: boolean; expires_at: string | null };
function date(value: unknown): number | null {
  if (typeof value !== 'string' || !value) return null;
  const result = Date.parse(value); return Number.isFinite(result) ? result : null;
}
function validEntitlement(value: unknown, allowedProducts: readonly string[], now: number): VerifiedGrant | null {
  if (!value || typeof value !== 'object') return null;
  const e = value as Entitlement;
  if (typeof e.product_identifier !== 'string' || !allowedProducts.includes(e.product_identifier)) return null;
  const purchased = date(e.purchase_date);
  if (purchased === null || purchased > now || e.refunded_at || e.revoked_at) return null;
  const expiry = date(e.expires_date), grace = date(e.grace_period_expires_date);
  // Missing/invalid expiry is not a lifetime grant; RevenueCat explicitly uses
  // null for an active non-consumable. Historical purchase arrays are not used.
  if (e.expires_date !== null && expiry === null) return null;
  const until = Math.max(expiry ?? 0, grace ?? 0);
  if (e.expires_date !== null && until <= now) return null;
  if (e.product_identifier !== 'com.psychotechniplus.premium.lifetime' && PREMIUM_PRODUCTS.includes(e.product_identifier) && e.expires_date === null) return null;
  return { entitlement_key: '', product_id: e.product_identifier, active: true, expires_at: e.expires_date === null ? null : new Date(until).toISOString() };
}
export function parseVerifiedGrants(payload: unknown, now = Date.now()): VerifiedGrant[] {
  const entitlements = (payload as { subscriber?: { entitlements?: Record<string, unknown> } })?.subscriber?.entitlements;
  if (!entitlements || typeof entitlements !== 'object' || Array.isArray(entitlements)) throw new Error('Malformed RevenueCat subscriber response');
  const premium = ['psychotechniplus Pro', 'premium'].map(id => validEntitlement(entitlements[id], PREMIUM_PRODUCTS, now)).find(Boolean);
  const grants: VerifiedGrant[] = [{ entitlement_key: 'premium', product_id: premium?.product_id ?? null, active: !!premium, expires_at: premium?.expires_at ?? null }];
  for (const spec of Object.values(IQ_PRODUCTS)) {
    const grant = validEntitlement(entitlements[spec.entitlement], [spec.product], now);
    grants.push({ entitlement_key: spec.entitlement, product_id: grant?.product_id ?? null, active: !!grant, expires_at: grant?.expires_at ?? null });
  }
  return grants;
}
