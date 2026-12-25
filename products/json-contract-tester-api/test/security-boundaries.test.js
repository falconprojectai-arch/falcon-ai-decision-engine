import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('operator JWT verifier and refund service remain isolated from public Worker runtime', async () => {
  const entry = await read('../src/index.js');
  assert.doesNotMatch(entry, /operator-jwt-auth|refund-service|refund-reconciler/);
  assert.doesNotMatch(entry, /\/v1\/admin\/refund/);
  assert.match(entry, /registerOrderRoutes\(app\)/);
});

test('public order administration still requires the dedicated bearer secret', async () => {
  const orders = await read('../src/orders.js');
  assert.match(orders, /ORDERS_ADMIN_TOKEN/);
  assert.match(orders, /app\.use\('\/v1\/admin\/orders',adminAuth\)/);
  assert.match(orders, /app\.use\('\/v1\/admin\/orders\/\*',adminAuth\)/);
  assert.match(orders, /constantTimeEqual/);
});

test('admin API cannot assert paid-manually or refunded states and refund remains intent-only', async () => {
  const orders = await read('../src/orders.js');
  const allowed = orders.split('\n').find(line => line.startsWith('const ALLOWED ='));
  assert.ok(allowed);
  assert.doesNotMatch(allowed, /paid_manually_verified|refunded/);
  assert.match(orders, /Manual paid status is disabled/);
  assert.match(orders, /Refunded status is disabled/);
  assert.match(orders, /Refund intent recorded; no transfer or refund verification performed/);
  assert.match(orders, /Refund-pending orders are locked/);
});

test('production deployment does not apply the unapproved refund-evidence migration', async () => {
  const workflow = await read('../../../../.github/workflows/deploy-json-contract-tester-worker.yml');
  assert.match(workflow, /migrations\/0001_orders\.sql/);
  assert.doesNotMatch(workflow, /migrations\/0002_refund_evidence\.sql/);
});

test('runtime configuration does not configure Access identity or operator allowlist', async () => {
  const config = await read('../wrangler.jsonc');
  assert.doesNotMatch(config, /ACCESS_JWT_ISSUER|ACCESS_JWT_AUDIENCE|ACCESS_OPERATOR_SUBJECTS/);
});
