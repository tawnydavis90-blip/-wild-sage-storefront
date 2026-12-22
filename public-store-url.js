// Public storefront links must not inherit the incoming Host header.
export const DEFAULT_PUBLIC_STORE_URL = 'https://wildsageapparel.com';

export function publicStoreUrl(env = process.env) {
  return (String(env.PUBLIC_STORE_URL || '').trim() || DEFAULT_PUBLIC_STORE_URL).replace(/\/+$/, '');
}

// Keep the existing Printify shipment registration destination and fallback.
// A public-link correction must not silently create a second webhook.
export function printifyShippingWebhookUrl(env = process.env) {
  const base = String(env.PUBLIC_STORE_URL || 'https://wild-sage-storefront.onrender.com').replace(/\/$/, '');
  return `${base}/api/webhooks/printify`;
}
