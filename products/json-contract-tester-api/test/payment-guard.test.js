import test from 'node:test';
import assert from 'node:assert/strict';
import { getPaymentPayer } from '../src/payment-guard.js';

const payer = '0x1111111111111111111111111111111111111111';

test('extracts payer from a base64 x402 v2 payment-signature payload', () => {
  const encoded = btoa(JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:8453', payload: { authorization: { from: payer } } }));
  assert.equal(getPaymentPayer(encoded), payer);
});

test('extracts payer from a JSON-form payment payload', () => {
  assert.equal(getPaymentPayer(JSON.stringify({ payload: { authorization: { from: payer } } })), payer);
});

test('returns null for malformed, oversized, or unrelated payment headers', () => {
  assert.equal(getPaymentPayer('not-json'), null);
  assert.equal(getPaymentPayer('x'.repeat(20001)), null);
  assert.equal(getPaymentPayer(btoa(JSON.stringify({ payload: { signature: '0x1234' } }))), null);
});
