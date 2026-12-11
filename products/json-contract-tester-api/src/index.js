import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { registerExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension } from '@x402/extensions/bazaar';
import { validateBatch, LIMITS } from './validator.js';
import { registerWalletAuth, NonceStore } from './wallet-auth.js';
import { getVerifiedPayTo } from './receiver.js';
import { getPaymentPayer } from './payment-guard.js';
import { recordX402Settlement } from './x402-order-ledger.js';
import { reconcilePendingX402Orders } from './settlement-reconciler.js';
import { registerOrderRoutes } from './orders.js';

const app = new Hono();
export { NonceStore };

const serviceDescription = 'JSON Schema validation API for AI agents, LLM structured outputs, API responses, webhook payloads, and backend data contracts. Validate 1–10 JSON samples in one batch against a documented JSON Schema subset; receive per-sample PASS/FAIL results and structured JSON Pointer diagnostics for contract testing and regression checks. Unsupported schema keywords are rejected explicitly instead of silently treated as valid; this is not full JSON Schema. Paid access is available through x402 exact USDC on Base after independent receiver verification.';
const requestExample = {
  schema: {
    type: 'object',
    required: ['ok'],
    properties: { ok: { type: 'boolean' } }
  },
  outputs: [{ id: 'sample-1', json: { ok: true } }]
};
const requestSchema = {
  type: 'object',
  required: ['schema', 'outputs'],
  properties: {
    schema: { type: 'object', description: 'Supported JSON Schema subset.' },
    outputs: {
      type: 'array',
      minItems: 1,
      maxItems: 10,
      items: {
        type: 'object',
        required: ['json'],
        properties: {
          id: { type: 'string', maxLength: 80 },
          json: {}
        }
      }
    }
  }
};

// Machine-readable discovery metadata for the live x402 resource.
const bazaarInputExample = {
  schema: { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } },
  outputs: [
    { id: 'valid-sample', json: { ok: true } },
    { id: 'invalid-sample', json: { ok: 'yes' } }
  ]
};
const bazaarOutputExample = {
  reportVersion: '1.0',
  tool: 'JSON Contract Tester API',
  valid: false,
  summary: { total: 2, passed: 1, failed: 1 },
  results: [
    { id: 'valid-sample', passed: true, errors: [] },
    {
      id: 'invalid-sample',
      passed: false,
      errors: [{
        instancePath: '/ok',
        schemaPath: '#/properties/ok/type',
        keyword: 'type',
        message: 'Value has the wrong type',
        expected: 'boolean',
        actual: 'string'
      }]
    }
  ],
  limitation: 'Documented JSON Schema subset only; not a full JSON Schema implementation.'
};
const bazaarOutputSchema = {
  type: 'object',
  required: ['reportVersion', 'tool', 'valid', 'summary', 'results', 'limitation'],
  properties: {
    reportVersion: { const: '1.0' },
    tool: { const: 'JSON Contract Tester API' },
    valid: { type: 'boolean' },
    summary: {
      type: 'object',
      required: ['total', 'passed', 'failed'],
      properties: {
        total: { type: 'integer' },
        passed: { type: 'integer' },
        failed: { type: 'integer' }
      }
    },
    results: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'passed', 'errors'],
        properties: {
          id: { type: 'string' },
          passed: { type: 'boolean' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              required: ['instancePath', 'schemaPath', 'keyword', 'message', 'expected', 'actual'],
              properties: {
                instancePath: { type: 'string' },
                schemaPath: { type: 'string' },
                keyword: { type: 'string' },
                message: { type: 'string' },
                expected: {},
                actual: {}
              }
            }
          }
        }
      }
    },
    limitation: { type: 'string' }
  }
};
const bazaarExtension = {
  info: {
    input: {
      type: 'http',
      method: 'POST',
      bodyType: 'json',
      body: bazaarInputExample
    },
    output: {
      type: 'json',
      example: bazaarOutputExample
    }
  },
  schema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      input: {
        type: 'object',
        properties: {
          type: { type: 'string', const: 'http' },
          method: { type: 'string', enum: ['POST', 'PUT', 'PATCH'] },
          bodyType: { type: 'string', enum: ['json', 'form-data', 'text'] },
          body: requestSchema,
          queryParams: { type: 'object', additionalProperties: { type: 'string' } },
          headers: { type: 'object', additionalProperties: { type: 'string' } }
        },
        required: ['type', 'method', 'bodyType', 'body'],
        additionalProperties: false
      },
      output: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          example: bazaarOutputSchema
        },
        required: ['type']
      }
    },
    required: ['input']
  }
};
const resourceTags = [
  'json-schema-validation',
  'api-response-validation',
  'ai-agent-output',
  'structured-output',
  'webhook-validation',
  'contract-testing',
  'regression-testing'
];

const discoveryManifest = {
  name: 'JSON Contract Tester API',
  description: serviceDescription,
  version: '0.1.0',
  resources: [{
    name: 'validate_json_batch',
    path: '/v1/validate-batch',
    method: 'POST',
    summary: 'JSON Schema validation for AI-agent outputs, API responses, and webhook payloads; batch PASS/FAIL with JSON Pointer diagnostics.',
    tags: ['json-schema-validation', 'json-validation', 'api-response-validation', 'ai-agent-output', 'structured-output', 'webhook-validation', 'contract-testing', 'regression-testing'],
    price_usd: '0.10',
    accepts: [{
      scheme: 'exact',
      network: 'eip155:8453',
      asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      amount: '100000',
      maxTimeoutSeconds: 60,
      extra: { name: 'USD Coin', version: '2' }
    }],
    input_schema: requestSchema,
    example: requestExample
  }]
};
const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'JSON Contract Tester API',
    version: '0.1.0',
    description: serviceDescription
  },
  servers: [{ url: 'https://json-contract-tester-api.falcon-project-ai.workers.dev' }],
  paths: {
    '/.well-known/x402.json': {
      get: {
        operationId: 'getCdpBazaarX402Manifest',
        summary: 'x402 v2 manifest for agent marketplaces',
        description: 'Payment discovery exposes an unpaid x402 challenge; no payment is made by reading this manifest.',
        security: [],
        responses: {
          '200': { description: 'x402 v2 payment manifest with the verified Base USDC rail.' },
          '503': { description: 'Payments are disabled or receiver configuration is invalid.' }
        }
      }
    },
    '/v1/validate-batch': {
      get: {
        operationId: 'probeValidateBatchGet',
        summary: 'Read-only x402 discovery probe (validation requires POST)',
        description: 'Read-only discovery probe. Returns an HTTP 402 x402 payment challenge when checkout is enabled.',
        tags: ['json-schema-validation', 'api-response-validation'],
        responses: {
          '402': { description: 'x402 payment required; no payment has been made.' },
          '503': { description: 'Payments are disabled or receiver configuration is invalid.' }
        }
      },
      head: {
        operationId: 'probeValidateBatchHead',
        summary: 'Read-only discovery probe (validation requires POST)',
        description: 'Read-only discovery probe. Returns an HTTP 402 x402 payment challenge when checkout is enabled.',
        tags: ['json-schema-validation', 'api-response-validation'],
        responses: {
          '402': { description: 'x402 payment required; no payment has been made.' },
          '503': { description: 'Payments are disabled or receiver configuration is invalid.' }
        }
      },
      post: {
        operationId: 'validateJsonBatch',
        summary: 'Validate JSON Schema for AI outputs, API responses, and webhook payloads',
        description: serviceDescription,
        tags: ['json-schema-validation', 'json-validation', 'api-response-validation', 'ai-agent-output', 'structured-output', 'webhook-validation', 'contract-testing', 'regression-testing'],
                requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: requestSchema,
              example: requestExample
            }
          }
        },
        responses: {
          '200': { description: 'Batch validation report; individual samples may pass or fail.' },
          '400': { description: 'Invalid schema or batch shape, including unsupported_schema with keyword and schemaPath details; unsupported features are rejected rather than treated as valid.' },
          '413': { description: 'Request body exceeds 64 KiB.' },
          '402': { description: 'x402 payment required; no payment has been made.' },
          '503': { description: 'Payments are disabled or receiver configuration is invalid.' }
        }
      }
    }
  }
};

// Allow browser clients to read the x402 payment challenge and submit payment signatures.
app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'PAYMENT-SIGNATURE', 'Authorization', 'Idempotency-Key'],
  exposeHeaders: ['PAYMENT-REQUIRED', 'PAYMENT-RESPONSE'],
  maxAge: 86400
}));
registerWalletAuth(app);
registerOrderRoutes(app);
const facilitator = new HTTPFacilitatorClient({ url: 'https://facilitator.payai.network' });
const resourceServer = new x402ResourceServer(facilitator);
registerExactEvmScheme(resourceServer);
resourceServer.registerExtension(bazaarResourceServerExtension);

async function readLimitedBody(request, maxBytes) {
  if (!request.body) return { empty: true };
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > maxBytes) return { tooLarge: true };
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel(); return { tooLarge: true }; }
    chunks.push(value);
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  if (total === 0) return { empty: true };
  try { return { value: JSON.parse(new TextDecoder().decode(joined)) }; }
  catch { return { error: 'Request body must be valid JSON.' }; }
}

// Temporary one-time TechTools ownership proof. Remove this route and its secret after verification.
app.get('/.well-known/techtools-launchpad.txt', c => {
  const token = c.env.TECHTOOLS_CLAIM_TOKEN;
  if (!token) return c.notFound();
  return new Response(`${token}\n`, {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex'
    }
  });
});
app.get('/', c => c.json({
  name: 'JSON Contract Tester API',
  status: 'ok',
  description: 'Batch validation API for JSON outputs against a documented JSON Schema subset. Paid access is available through x402 exact USDC on Base.',
  price: '$0.10 USDC per batch on Base via x402.',
  endpoints: {
    health: '/health',
    discovery: '/.well-known/x402',
    openapi: '/openapi.json',
    validate: 'POST /v1/validate-batch'
  },
  product: 'https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester/'
}));
app.get('/health', c => c.json({ status: 'ok', service: 'json-contract-tester-api', version: '0.1.0' }));
app.get('/health/orders-db', async c => {
  const db = c.env.ORDERS_DB;
  if (!db || typeof db.prepare !== 'function') {
    return c.json({ status: 'error', code: 'orders_db_binding_missing' }, 503);
  }
  try {
    const row = await db.prepare('SELECT 1 AS ok').first();
    if (row?.ok !== 1) throw new Error('D1 health query returned an unexpected result');
    return c.json({ status: 'ok', binding: 'ORDERS_DB' });
  } catch {
    return c.json({ status: 'error', code: 'orders_db_query_failed' }, 503);
  }
});
app.get('/.well-known/x402', c => {
  if (c.env.PAYMENTS_ENABLED !== 'true') return c.json({ error: 'Payments are disabled pending receiver verification.' }, 503);
  const payTo = getVerifiedPayTo(c.env);
  if (!payTo) return c.json({ error: 'Payment receiver is not independently pinned or does not match the expected wallet.' }, 503);
  return c.json({
    ...discoveryManifest,
    resources: discoveryManifest.resources.map(resource => ({
      ...resource,
      accepts: resource.accepts.map(requirement => ({ ...requirement, payTo }))
    }))
  });
});
// Coinbase CDP Bazaar-compatible x402 v2 manifest. The receiving address is
// public payment metadata and is read from the Worker secret at request time.
app.get('/.well-known/x402.json', c => {
  if (c.env.PAYMENTS_ENABLED !== 'true') return c.json({ error: 'Payments are disabled pending receiver verification.' }, 503);
  const payTo = getVerifiedPayTo(c.env);
  if (!payTo) return c.json({ error: 'Payment receiver is not independently pinned or does not match the expected wallet.' }, 503);
  return c.json({
    x402Version: 2,
    resources: [{
      url: new URL('/v1/validate-batch', c.req.url).toString(),
      type: 'http',
      serviceName: 'JSON Contract Tester API',
      description: serviceDescription,
      mimeType: 'application/json',
      tags: resourceTags,
      outputSchema: bazaarOutputSchema,
      extensions: { bazaar: bazaarExtension },
      accepts: [{
        scheme: 'exact',
        network: 'eip155:8453',
        payTo,
        asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        amount: '100000',
        maxTimeoutSeconds: 60
      }]
    }]
  });
});
app.get('/openapi.json', c => c.json(openApiDocument));

// Reject only malformed or oversized bodies before payment. Schema/batch
// validation happens after payment so generic x402 directory probes using {}
// receive the real 402 challenge rather than a misleading 400 response.
app.use('/v1/validate-batch', async (c, next) => {
  if (c.req.method !== 'POST') return next();
  const parsed = await readLimitedBody(c.req.raw, LIMITS.maxBodyBytes);
  if (parsed.tooLarge) return c.json({ error: `Request body exceeds ${LIMITS.maxBodyBytes} bytes.` }, 413);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  // Empty-body POST probes from paid-API directories must receive the live
  // x402 challenge. If a buyer pays without a valid batch body, validation
  // returns 400 and the middleware does not settle a successful response.
  c.set('requestBody', parsed.empty ? null : parsed.value);
  return next();
});

app.use('*', async (c, next) => {
  if (c.req.path !== '/v1/validate-batch' || !['GET', 'HEAD', 'POST'].includes(c.req.method)) return next();
  if (c.env.PAYMENTS_ENABLED !== 'true') return c.json({ error: 'Payments are disabled pending receiver verification.' }, 503);
  const payTo = getVerifiedPayTo(c.env);
  if (!payTo) return c.json({ error: 'Payment receiver is not independently pinned or does not match the expected wallet.' }, 503);
  const accepts = [{ scheme: 'exact', price: '$0.10', network: 'eip155:8453', payTo, maxTimeoutSeconds: 60 }];
  const publicAccepts = [{
    scheme: 'exact',
    network: 'eip155:8453',
    payTo,
    asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    amount: '100000',
    maxTimeoutSeconds: 60
  }];
  const description = 'Validate 1–10 JSON outputs against the documented JSON Schema subset; receive structured PASS/FAIL results and JSON Pointer diagnostics.';
  // GET and HEAD expose the same unpaid 402 challenge for read-only marketplace
  // probes. The actual billable operation remains POST only.
  const mw = paymentMiddleware({
    'POST /v1/validate-batch': {
      accepts,
      description,
      mimeType: 'application/json',
      extensions: { bazaar: bazaarExtension }
    },
    'GET /v1/validate-batch': { accepts, description, mimeType: 'application/json' },
    'HEAD /v1/validate-batch': { accepts, description, mimeType: 'application/json' }
  }, resourceServer);
  // Reject a self-payment before the facilitator is called. The payer address
  // is only inspected as untrusted request data; signature verification remains
  // the responsibility of the x402 middleware.
  const payer = getPaymentPayer(c.req.header('PAYMENT-SIGNATURE'));
  if (payer && payer.toLowerCase() === payTo.toLowerCase()) {
    return c.json({
      error: 'The connected payer wallet is the same as the payment receiver. Use a different wallet to test a customer payment.',
      code: 'self_payment_not_allowed'
    }, 400);
  }

  let response;
  try {
    response = await mw(c, next);
    // A successful x402 response with PAYMENT-RESPONSE is recorded for manual
    // on-chain review. It is never marked paid until the operator verifies the
    // exact Base USDC receipt and required confirmations.
    if (response.status >= 200 && response.status < 300) {
      const paymentResponse = response.headers.get('PAYMENT-RESPONSE');
      if (paymentResponse) {
        try {
          const ledger = await recordX402Settlement({
            db: c.env.ORDERS_DB,
            paymentResponseHeader: paymentResponse,
            paymentSignatureHeader: c.req.header('PAYMENT-SIGNATURE'),
            payTo,
            amountUsdc: '0.10'
          });
          if (!ledger.recorded && !ledger.duplicate) {
            console.error('x402 settlement was not added to the order register', { reason: ledger.reason });
          }
        } catch (ledgerError) {
          // The paid API result must still reach the buyer if the audit register
          // has a transient failure; emit a server-side alert for reconciliation.
          console.error('x402 settlement order-register write failed', {
            name: ledgerError instanceof Error ? ledgerError.name : 'UnknownError'
          });
        }
      }
    }
  } catch (error) {
    // Do not expose facilitator internals or credentials. A failure can occur
    // after a remote submission, so clients must inspect wallet activity before retrying.
    console.error('x402 payment middleware failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      path: c.req.path
    });
    return c.json({
      error: 'Payment processing failed. Check wallet activity before retrying to avoid a duplicate payment.',
      code: 'payment_processing_failed',
      retryable: false
    }, 502);
  }
  if (response.status !== 402) return response;
  // Preserve the canonical x402 v2 header and expose accepts[] in the body
  // for older marketplace indexers that still parse v1-style JSON challenges.
  const headers = new Headers(response.headers);
  headers.set('content-type', 'application/json; charset=UTF-8');
  return new Response(JSON.stringify({
    x402Version: 2,
    error: 'Payment required',
    resource: {
      url: new URL('/v1/validate-batch', c.req.url).toString(),
      description,
      mimeType: 'application/json',
      serviceName: 'JSON Contract Tester API',
      tags: resourceTags
    },
    accepts: publicAccepts,
    extensions: { bazaar: bazaarExtension }
  }), {
    status: 402,
    headers
  });
});

const discoveryMethodNotAllowed = c => c.json({ error: 'Use POST /v1/validate-batch for batch validation.' }, 405, { Allow: 'POST' });
app.get('/v1/validate-batch', discoveryMethodNotAllowed);
app.on('HEAD', '/v1/validate-batch', c => new Response(null, { status: 405, headers: { Allow: 'POST' } }));

app.post('/v1/validate-batch', c => {
  const result = validateBatch(c.get('requestBody'));
  if (!result.ok) return c.json({ error: result.error, code: result.code || 'invalid_request', unsupportedKeywords: result.unsupportedKeywords || [] }, result.status);
  return c.json(result.data);
});
app.notFound(c => c.json({ error: 'Not found.' }, 404));

async function scheduled(controller, env, ctx) {
  ctx.waitUntil((async () => {
    if (env.PAYMENTS_ENABLED !== 'true' || !env.ORDERS_DB) return;
    const payTo = getVerifiedPayTo(env);
    if (!payTo) return;
    try {
      const result = await reconcilePendingX402Orders({ db: env.ORDERS_DB, payTo });
      console.log('Scheduled Base settlement reconciliation completed', result);
    } catch (error) {
      console.error('Scheduled Base settlement reconciliation failed', {
        name: error instanceof Error ? error.name : 'UnknownError'
      });
    }
  })());
}

export default {
  fetch: app.fetch.bind(app),
  scheduled
};
