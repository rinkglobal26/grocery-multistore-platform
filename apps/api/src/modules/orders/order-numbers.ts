/**
 * Generate a human-friendly order number: <STOREPREFIX>-<YYMMDD>-<RAND4>.
 * Uniqueness is guaranteed by the (store_id, number) DB constraint;
 * collisions retry up to 3 times.
 */
export function generateOrderNumber(storeSlug: string): string {
  const prefix = storeSlug.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() || 'GO';
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
}
