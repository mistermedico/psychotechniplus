import { IQ_PRODUCTS } from './purchaseEntitlements.ts';

// RevenueCat's public SDK uses GET /v1/product_entitlement_mapping. Only an
// exact, exclusive mapping may start a charge; unknown/missing data fails shut.
export function configuredIQTests(payload: unknown): Array<keyof typeof IQ_PRODUCTS> {
  const mapping = (payload as { product_entitlement_mapping?: unknown })?.product_entitlement_mapping;
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return [];
  return (Object.keys(IQ_PRODUCTS) as Array<keyof typeof IQ_PRODUCTS>).filter(id => {
    const spec = IQ_PRODUCTS[id];
    const matches = Object.values(mapping).filter(value => value && typeof value === 'object' && value.product_identifier === spec.product);
    if (matches.length !== 1) return false;
    const entry = matches[0] as { entitlements?: unknown };
    return Array.isArray(entry.entitlements) && entry.entitlements.length === 1 && entry.entitlements[0] === spec.entitlement;
  });
}
