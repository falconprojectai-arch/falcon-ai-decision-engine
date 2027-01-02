import { authenticateOperatorRequest } from './operator-maker-checker.js';

function normalizeConfiguredHostname(value) {
  if (typeof value !== 'string' || value.length > 253) return null;
  const hostname = value.trim().toLowerCase();
  if (!hostname || hostname.includes('/') || hostname.includes(':') ||
      hostname.includes('@') || hostname.endsWith('.workers.dev') ||
      hostname === 'localhost' || !hostname.includes('.')) return null;
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hostname)) return null;
  return hostname;
}

/**
 * Fail-closed gate for future internal-only Worker routes.
 * This is intentionally not wired to the public Worker until Access is enabled
 * and the dedicated hostname is independently approved and protected at edge.
 */
export async function authorizeInternalOperatorRoute({
  request, env, nowSeconds, fetchImpl, cryptoImpl
} = {}) {
  if (!(request instanceof Request)) {
    return { allowed: false, status: 404, reason: 'internal_route_unavailable' };
  }

  const expectedHost = normalizeConfiguredHostname(env?.INTERNAL_OPERATOR_HOSTNAME);
  if (!expectedHost) {
    return { allowed: false, status: 404, reason: 'internal_route_unavailable' };
  }

  let url;
  try { url = new URL(request.url); }
  catch { return { allowed: false, status: 404, reason: 'internal_route_unavailable' }; }

  if (url.protocol !== 'https:' || url.username || url.password ||
      url.hostname.toLowerCase() !== expectedHost ||
      url.port !== '') {
    return { allowed: false, status: 404, reason: 'internal_route_unavailable' };
  }

  const auth = await authenticateOperatorRequest({
    headers: request.headers, env, nowSeconds, fetchImpl, cryptoImpl
  });
  if (!auth.authenticated) {
    return { allowed: false, status: 401, reason: 'operator_authentication_failed' };
  }
  return { allowed: true, status: 200, identity: auth.identity };
}
