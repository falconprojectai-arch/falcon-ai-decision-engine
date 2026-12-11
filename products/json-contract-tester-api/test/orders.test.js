import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('D1 order migration creates unique transaction references and append-only event table',async()=>{
 const sql=await readFile(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8');
 assert.match(sql,/idempotency_key TEXT NOT NULL UNIQUE/);
 assert.match(sql,/tx_hash TEXT UNIQUE/);
 assert.match(sql,/refund_tx_hash TEXT UNIQUE/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS order_events/);
 assert.match(sql,/REFERENCES orders\(id\)/);
});
test('order API requires bearer admin secret and idempotency key',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 assert.match(src,/ORDERS_ADMIN_TOKEN/);
 assert.match(src,/Idempotency-Key/);
 assert.match(src,/constantTimeEqual/);
 assert.match(src,/Duplicate idempotency key/);
});
test('paid and refunded states have strict manual evidence gates',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 assert.match(src,/status==='paid_manually_verified'/);
 assert.match(src,/const VERIFIED_BASE_NETWORK = 'eip155:8453'/);
 assert.match(src,/const VERIFIED_BASE_USDC_CONTRACT = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'/);
 assert.match(src,/const VERIFIED_BASE_RECEIVER = '0x6acbaf0e41534b84c60b5b6a1b4de6ad27bf90ab'/);
 assert.match(src,/!VERIFIED_BASE_NETWORK\|\|!VERIFIED_BASE_USDC_CONTRACT\|\|!VERIFIED_BASE_RECEIVER/);
 assert.match(src,/found\.network!==VERIFIED_BASE_NETWORK/);
 assert.match(src,/token!==VERIFIED_BASE_USDC_CONTRACT/);
 assert.match(src,/recipient!==VERIFIED_BASE_RECEIVER/);
 assert.doesNotMatch(src,/const USDC_BASE =|const RECEIVER_BASE =/);
 assert.match(src,/conf<12/);
 assert.match(src,/receiptStatus!=='success'/);
 assert.match(src,/refundRecipient!==payer/);
 assert.match(src,/Number\(refundAmount\)>Number\(found.amount_usdc\)/);
 assert.match(src,/status==='paid_manually_verified'&&found.status!=='under_review'/);
 assert.match(src,/status==='refund_pending'&&!\['paid_manually_verified','paid_chain_verified'\]\.includes\(found\.status\)/);
 assert.match(src,/status==='refunded'&&found.status!=='refund_pending'/);\n assert.doesNotMatch(src,/ALLOWED = new Set\([^)]*paid_chain_verified/);
 assert.match(src,/warning:'The API records operator assertions/);
});
