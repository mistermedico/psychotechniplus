// One StoreKit sheet/restore operation across both premium and individual tests.
let busy = false;
export async function withPurchaseOperation<T>(operation: () => Promise<T>): Promise<T> {
  if (busy) throw new Error('פעולת רכישה או שחזור כבר בתהליך');
  busy = true;
  try { return await operation(); }
  finally { busy = false; }
}
