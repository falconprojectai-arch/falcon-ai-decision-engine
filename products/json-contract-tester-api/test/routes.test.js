import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';

test('root route returns service information and useful endpoint links', async () => {
  const response = await app.fetch(new Request('https://api.example.test/'), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.name, 'JSON Contract Tester API');
  assert.equal(body.status, 'ok');
  assert.equal(body.endpoints.health, '/health');
  assert.equal(body.endpoints.discovery, '/.well-known/x402');
  assert.equal(body.endpoints.openapi, '/openapi.json');
  assert.equal(body.endpoints.validate, 'POST /v1/validate-batch');
  assert.match(body.product, /json-contract-tester/);
});

test('health route remains public and reports the service status', async () => {
  const response = await app.fetch(new Request('https://api.example.test/health'), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'json-contract-tester-api');
});

test('GET and HEAD discovery probes are routed through payment gating, not 404', async () => {
  const getResponse = await app.fetch(new Request('https://api.example.test/v1/validate-batch'), {});
  assert.equal(getResponse.status, 503);
  assert.equal((await getResponse.json()).error, 'Payments are disabled pending receiver verification.');

  const headResponse = await app.fetch(new Request('https://api.example.test/v1/validate-batch', { method: 'HEAD' }), {});
  assert.equal(headResponse.status, 503);
  assert.equal(headResponse.headers.get('content-type'), 'application/json');
});

test('legacy x402 discovery manifest is unavailable while payments are disabled', async () => {
  const response = await app.fetch(new Request('https://api.example.test/.well-known/x402'), {});
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'Payments are disabled pending receiver verification.');
});

test('legacy x402 discovery manifest is available only after explicit enablement', async () => {
  const payTo = '0x1111111111111111111111111111111111111111';
  const response = await app.fetch(new Request('https://api.example.test/.well-known/x402'), { PAYMENTS_ENABLED: 'true', PAY_TO: payTo, PAY_TO_EXPECTED: payTo });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.resources[0].path, '/v1/validate-batch');
  assert.equal(body.resources[0].accepts[0].payTo, payTo);
  assert.equal(body.resources[0].accepts[0].asset, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
  assert.equal(body.resources[0].accepts[0].network, 'eip155:8453');
  assert.equal(body.resources[0].accepts[0].amount, '100000');
});

test('CDP Bazaar x402 manifest exposes the paid resource and public receiver', async () => {
  const payTo = '0x1111111111111111111111111111111111111111';
  const response = await app.fetch(new Request('https://api.example.test/.well-known/x402.json'), { PAYMENTS_ENABLED: 'true', PAY_TO: payTo, PAY_TO_EXPECTED: payTo });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.x402Version, 2);
  assert.equal(body.resources[0].url, 'https://api.example.test/v1/validate-batch');
  assert.equal(body.resources[0].accepts[0].scheme, 'exact');
  assert.equal(body.resources[0].accepts[0].network, 'eip155:8453');
  assert.equal(body.resources[0].accepts[0].payTo, payTo);
  assert.equal(body.resources[0].accepts[0].amount, '100000');
  assert.equal(body.resources[0].accepts[0].asset, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
  assert.equal(body.resources[0].serviceName, 'JSON Contract Tester API');
  assert.ok(body.resources[0].tags.includes('json-schema-validation'));
  assert.equal(body.resources[0].extensions.bazaar.info.input.method, 'POST');
  assert.equal(body.resources[0].extensions.bazaar.info.input.body.outputs.length, 2);
  assert.equal(body.resources[0].extensions.bazaar.info.output.type, 'json');
  assert.equal(body.resources[0].outputSchema.properties.valid.type, 'boolean');
});

test('empty-body POST marketplace probes reach x402 payment gating', async () => {
  const response = await app.fetch(new Request('https://api.example.test/v1/validate-batch', { method: 'POST' }), {});
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'Payments are disabled pending receiver verification.');
});

test('OpenAPI documents x402 checkout and the fail-closed configuration fallback', async () => {
  const response = await app.fetch(new Request('https://api.example.test/openapi.json'), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  const paths = body.paths['/v1/validate-batch'];
  assert.equal(paths.get.responses['402'].description, 'x402 payment required; no payment has been made.');
  assert.equal(paths.get.responses['503'].description, 'Payments are disabled or receiver configuration is invalid.');
  assert.equal(paths.head.responses['402'].description, 'x402 payment required; no payment has been made.');
  assert.equal(paths.head.responses['503'].description, 'Payments are disabled or receiver configuration is invalid.');
  assert.equal(paths.post.responses['402'].description, 'x402 payment required; no payment has been made.');
  assert.equal(paths.post.responses['503'].description, 'Payments are disabled or receiver configuration is invalid.');
  assert.equal(paths.post['x-payment-info'], undefined);
  assert.equal(paths.post['x-payment-required'], undefined);
  assert.doesNotMatch(JSON.stringify(body), /0\\.005|PAYMENT-REQUIRED|x-payment-info/);
});

test('explicitly enabled payments still fail closed without a valid receiver', async () => {
  const response = await app.fetch(new Request('https://api.example.test/.well-known/x402.json'), { PAYMENTS_ENABLED: 'true' });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'Payment receiver is not independently pinned or does not match the expected wallet.');
});

test('enabled legacy discovery fails closed when the independent receiver pin is missing', async () => {
  const response = await app.fetch(new Request('https://api.example.test/.well-known/x402'), {
    PAYMENTS_ENABLED: 'true', PAY_TO: '0x1111111111111111111111111111111111111111'
  });
  assert.equal(response.status, 503);
});

test('enabled x402 discovery fails closed when configured and pinned receivers differ', async () => {
  const response = await app.fetch(new Request('https://api.example.test/.well-known/x402.json'), {
    PAYMENTS_ENABLED: 'true',
    PAY_TO: '0x1111111111111111111111111111111111111111',
    PAY_TO_EXPECTED: '0x2222222222222222222222222222222222222222'
  });
  assert.equal(response.status, 503);
});

test('paid route fails closed when the independent receiver pin is missing', async () => {
  const response = await app.fetch(new Request('https://api.example.test/v1/validate-batch'), {
    PAYMENTS_ENABLED: 'true', PAY_TO: '0x1111111111111111111111111111111111111111'
  });
  assert.equal(response.status, 503);
});



test('rejects a payer that is identical to the pinned receiver before facilitator settlement', async () => {
  const wallet = '0x1111111111111111111111111111111111111111';
  const payment = btoa(JSON.stringify({
    x402Version: 2,
    scheme: 'exact',
    network: 'eip155:8453',
    payload: { authorization: { from: wallet } }
  }));
  const response = await app.fetch(new Request('https://api.example.test/v1/validate-batch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'PAYMENT-SIGNATURE': payment },
    body: JSON.stringify({ schema: { type: 'object' }, outputs: [{ json: {} }] })
  }), { PAYMENTS_ENABLED: 'true', PAY_TO: wallet, PAY_TO_EXPECTED: wallet });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'self_payment_not_allowed');
});

test('admin order cannot be marked paid when receipt does not match the verified rail', async () => {
  const token = 'x'.repeat(40);
  const updates = [];
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            first: async () => ({ id: 'order-test', status: 'under_review', amount_usdc: '4', network: 'eip155:8453' }),
            run: async () => { updates.push({ sql, values }); return { success: true }; },
            all: async () => ({ results: [] })
          };
        }
      };
    }
  };
  const request = new Request('https://api.example.test/v1/admin/orders/order-test', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({
      status: 'paid_manually_verified',
      tx_hash: '0x' + 'a'.repeat(64),
      token_contract: '0x' + '1'.repeat(40),
      recipient: '0x' + '2'.repeat(40),
      payer_address: '0x' + '3'.repeat(40),
      receipt_status: 'success',
      received_amount_usdc: '4',
      block_number: '123456',
      confirmations: 12,
      evidence_url: 'https://example.com/receipt',
      operator_note: 'Synthetic test evidence only'
    })
  });
  const response = await app.fetch(request, { ORDERS_DB: db, ORDERS_ADMIN_TOKEN: token });
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /exact verified network/);
  assert.equal(updates.length, 0, 'no paid status update may reach D1 while the rail is unverified');
});

test('manual admin API cannot assert the automatic chain-verified status', async () => {
  const token = 'x'.repeat(40);
  const db = {
    prepare() {
      return {
        bind() {
          return {
            first: async () => ({ id: 'order-chain-test', status: 'under_review', amount_usdc: '0.10', network: 'eip155:8453' }),
            run: async () => { throw new Error('No update should occur'); },
            all: async () => ({ results: [] })
          };
        }
      };
    }
  };
  const request = new Request('https://api.example.test/v1/admin/orders/order-chain-test', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'paid_chain_verified' })
  });
  const response = await app.fetch(request, { ORDERS_DB: db, ORDERS_ADMIN_TOKEN: token });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'Unsupported order status.');
});
