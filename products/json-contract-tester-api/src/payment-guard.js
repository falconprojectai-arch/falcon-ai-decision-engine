// Safely inspect the public x402 payment payload before invoking the facilitator.
// The signature is never trusted here; the x402 middleware still verifies it.
export function getPaymentPayer(paymentHeader) {
  if (typeof paymentHeader !== 'string' || paymentHeader.length === 0 || paymentHeader.length > 20000) return null;
  let decoded;
  try {
    const normalized = paymentHeader.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), char => char.charCodeAt(0))));
  } catch {
    try { decoded = JSON.parse(paymentHeader); } catch { return null; }
  }
  const payload = decoded?.payload;
  const candidates = [
    payload?.authorization?.from,
    payload?.from,
    decoded?.authorization?.from,
    decoded?.payload?.payload?.authorization?.from
  ];
  return candidates.find(value => typeof value === 'string' && /^0x[a-fA-F0-9]{40}$/.test(value)) ?? null;
}
