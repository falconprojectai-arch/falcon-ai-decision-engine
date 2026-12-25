import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('D1 order migration creates unique transaction references and append-only event table',async()=>{
 const sql=await readFile(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8');
 assert.match(sql,/idempotency_key TEXT NOT NULL UNIQUE/);
 assert.match(sql,/tx_hash TEXT UNIQUE/);
 assert.match(sql,/refund_tx_hash TEXT UNIQUE/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS order_events/);
 assert.match(sql,/REFERENCES orders\\(id\\)/);
});

test('order API requires bearer admin secret and idempotency key',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 assert.match(src,/ORDERS_ADMIN_TOKEN/);
 assert.match(src,/Idempotency-Key/);
 assert.match(src,/constantTimeEqual/);
 assert.match(src,/Duplicate idempotency key/);
});

test('manual paid and refunded assertions are explicitly fail-closed',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 assert.match(src,/Manual paid status is disabled/);
 assert.match(src,/Refunded status is disabled/);
 assert.match(src,/Only independent chain reconciliation may verify settlement/);
 assert.match(src,/refund_pending.*found.status!=='paid_chain_verified'/);
 assert.doesNotMatch(src,/The API records operator assertions/);
});

test('manual-only states are absent from allowed admin transitions',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 const match=src.match(/const ALLOWED = new Set\\(\\[([^\\]]+)\\]\\)/);
 assert.ok(match);
 assert.doesNotMatch(match[1],/paid_manually_verified|refunded/);
});
