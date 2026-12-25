import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('D1 order migration creates unique transaction references and append-only event table',async()=>{
 const sql=await readFile(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8');
 assert.ok(sql.includes('idempotency_key TEXT NOT NULL UNIQUE'));
 assert.ok(sql.includes('tx_hash TEXT UNIQUE'));
 assert.ok(sql.includes('refund_tx_hash TEXT UNIQUE'));
 assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS order_events'));
 assert.ok(sql.includes('REFERENCES orders(id)'));
});

test('order API requires bearer admin secret and idempotency key',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 assert.ok(src.includes('ORDERS_ADMIN_TOKEN'));
 assert.ok(src.includes('Idempotency-Key'));
 assert.ok(src.includes('constantTimeEqual'));
 assert.ok(src.includes('Duplicate idempotency key'));
});

test('manual paid and refunded assertions are explicitly fail-closed',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 assert.ok(src.includes("status==='paid_manually_verified'"));
 assert.ok(src.includes('Manual paid status is disabled'));
 assert.ok(src.includes("status==='refunded'"));
 assert.ok(src.includes('Refunded status is disabled'));
 assert.ok(src.includes('Only independent chain reconciliation may verify settlement'));
 assert.ok(src.includes("found.status!=='paid_chain_verified'"));
 assert.ok(!src.includes('The API records operator assertions'));
 assert.ok(!src.includes('VERIFIED_BASE_RECEIVER'));
});

test('manual-only states are absent from allowed admin transitions',async()=>{
 const src=await readFile(new URL('../src/orders.js',import.meta.url),'utf8');
 const allowedLine=src.split('\n').find(line=>line.startsWith('const ALLOWED ='));
 assert.ok(allowedLine);
 assert.ok(!allowedLine.includes('paid_manually_verified'));
 assert.ok(!allowedLine.includes('refunded'));
});
