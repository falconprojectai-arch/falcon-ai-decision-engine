// Manual order reconciliation is pinned to the independently verified Base USDC rail.
const VERIFIED_BASE_NETWORK = 'eip155:8453';
const VERIFIED_BASE_USDC_CONTRACT = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'.toLowerCase();
const VERIFIED_BASE_RECEIVER = '0x6acbaf0e41534b84c60b5b6a1b4de6ad27bf90ab'.toLowerCase();
const HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const ALLOWED = new Set(['inquiry_only','quote_prepared','txid_reported','under_review','rejected','refund_pending','paid_manually_verified','paid_chain_verified','refunded']);

function json(c, body, status=200){ return c.json(body,status); }
function cleanText(v,max=160){ return typeof v==='string' ? v.trim().slice(0,max) : ''; }
function validAmount(v){ return typeof v==='string' && /^\d+(?:\.\d{1,6})?$/.test(v) && Number(v)>0 && Number.isFinite(Number(v)); }
async function constantTimeEqual(a,b){
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);
  const A=new Uint8Array(x),B=new Uint8Array(y);let diff=0;
  for(let i=0;i<A.length;i++)diff|=A[i]^B[i];
  return diff===0;
}
async function authorized(c){
  const expected=c.env.ORDERS_ADMIN_TOKEN;
  const header=c.req.header('authorization')||'';
  if(typeof expected!=='string'||expected.length<32||!header.startsWith('Bearer '))return false;
  return constantTimeEqual(header.slice(7),expected);
}
async function audit(db,orderId,eventType,oldStatus,newStatus,details={}){
  await db.prepare('INSERT INTO order_events (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(),orderId,eventType,oldStatus,newStatus,'admin_api',JSON.stringify(details),new Date().toISOString()).run();
}
export function registerOrderRoutes(app){
  const adminAuth=async(c,next)=>{
    if(!await authorized(c))return json(c,{error:'Unauthorized.'},401);
    if(!c.env.ORDERS_DB)return json(c,{error:'Order database is not configured.'},503);
    return next();
  };
  app.use('/v1/admin/orders',adminAuth);
  app.use('/v1/admin/orders/*',adminAuth);
  app.get('/v1/admin/orders',async c=>{
    const limit=Math.min(100,Math.max(1,Number(c.req.query('limit')||50)));
    const result=await c.env.ORDERS_DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return json(c,{orders:result.results||[]});
  });
  app.post('/v1/admin/orders',async c=>{
    let body;try{body=await c.req.json();}catch{return json(c,{error:'Valid JSON body required.'},400);}
    const customer=cleanText(body?.customer_ref,100),amount=String(body?.amount_usdc??''),idem=cleanText(c.req.header('idempotency-key'),100);
    if(!customer||!validAmount(amount)||!idem)return json(c,{error:'customer_ref, positive amount_usdc and Idempotency-Key are required.'},400);
    const now=new Date().toISOString(),id=crypto.randomUUID();
    try{
      await c.env.ORDERS_DB.prepare('INSERT INTO orders (id,idempotency_key,customer_ref,amount_usdc,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .bind(id,idem,customer,amount,'inquiry_only',now,now).run();
      await audit(c.env.ORDERS_DB,id,'order_created',null,'inquiry_only',{customer_ref:customer,amount_usdc:amount});
      return json(c,{id,customer_ref:customer,amount_usdc:amount,currency:'USDC',network:'eip155:8453',status:'inquiry_only',created_at:now},201);
    }catch(e){
      if(String(e).includes('UNIQUE'))return json(c,{error:'Duplicate idempotency key or order constraint.'},409);
      throw e;
    }
  });
  app.patch('/v1/admin/orders/:id',async c=>{
    let body;try{body=await c.req.json();}catch{return json(c,{error:'Valid JSON body required.'},400);}
    const db=c.env.ORDERS_DB,id=c.req.param('id');
    const found=await db.prepare('SELECT * FROM orders WHERE id=?').bind(id).first();
    if(!found)return json(c,{error:'Order not found.'},404);
    const status=cleanText(body?.status,40);
    if(!ALLOWED.has(status))return json(c,{error:'Unsupported order status.'},400);
    if(status==='paid_manually_verified'&&found.status!=='under_review')return json(c,{error:'Paid status requires the order to be under_review first.'},409);
    if(status==='refund_pending'&&!['paid_manually_verified','paid_chain_verified'].includes(found.status))return json(c,{error:'Refund pending requires a verified paid order.'},409);
    if(status==='refunded'&&found.status!=='refund_pending')return json(c,{error:'Refunded status requires refund_pending first.'},409);
    const tx=cleanText(body?.tx_hash,66),token=cleanText(body?.token_contract,42).toLowerCase(),recipient=cleanText(body?.recipient,42).toLowerCase(),received=String(body?.received_amount_usdc??''),block=cleanText(body?.block_number,40),conf=Number(body?.confirmations),evidence=cleanText(body?.evidence_url,500),note=cleanText(body?.operator_note,1000);
    const payer=cleanText(body?.payer_address,42).toLowerCase(),receiptStatus=cleanText(body?.receipt_status,20),refund=cleanText(body?.refund_tx_hash,66),refundAmount=String(body?.refund_amount_usdc??''),refundRecipient=cleanText(body?.refund_recipient,42).toLowerCase();
    if(status==='paid_manually_verified'){
      if(!VERIFIED_BASE_NETWORK||!VERIFIED_BASE_USDC_CONTRACT||!VERIFIED_BASE_RECEIVER)
        return json(c,{error:'Paid status blocked: the owner-verified payment network, token contract, and receiving address are not configured. Payments remain paused.'},422);
      if(found.network!==VERIFIED_BASE_NETWORK||!HASH_RE.test(tx)||token!==VERIFIED_BASE_USDC_CONTRACT||recipient!==VERIFIED_BASE_RECEIVER||!ADDRESS_RE.test(payer)||receiptStatus!=='success'||!validAmount(received)||Number(received)!==Number(found.amount_usdc)||!/^\d+$/.test(block)||!Number.isInteger(conf)||conf<12||!evidence.startsWith('https://')||note.length<12)
        return json(c,{error:'Paid status blocked: exact verified network, USDC contract, receiving address, amount, unique TxID, block, >=12 confirmations, HTTPS evidence URL and operator note are required.'},422);
    }
    if(status==='refunded'&&(!HASH_RE.test(refund)||!validAmount(refundAmount)||Number(refundAmount)>Number(found.amount_usdc)||!ADDRESS_RE.test(refundRecipient)||!ADDRESS_RE.test(payer)||refundRecipient!==payer||!evidence.startsWith('https://')||note.length<12))
      return json(c,{error:'Refunded status blocked: refund TxID, amount, recipient, HTTPS evidence and operator note are required.'},422);
    try{
      await db.prepare(`UPDATE orders SET status=?,tx_hash=?,token_contract=?,recipient=?,payer_address=?,receipt_status=?,received_amount_usdc=?,block_number=?,confirmations=?,evidence_url=?,operator_note=?,refund_tx_hash=?,refund_amount_usdc=?,refund_recipient=?,updated_at=? WHERE id=?`)
       .bind(status,tx||null,token||null,recipient||null,payer||null,receiptStatus||null,received||null,block||null,Number.isInteger(conf)?conf:null,evidence||null,note||null,refund||null,refundAmount||null,refundRecipient||null,new Date().toISOString(),id).run();
      await audit(db,id,'order_updated',found.status,status,{tx_hash:tx||null,refund_tx_hash:refund||null,operator_note:note});
    }catch(e){if(String(e).includes('UNIQUE'))return json(c,{error:'Transaction hash already assigned to another order.'},409);throw e;}
    return json(c,{id,status,updated:true,warning:'The API records operator assertions; it does not independently query BaseScan or prove settlement.'});
  });
  app.get('/v1/admin/orders/:id/events',async c=>{
    const result=await c.env.ORDERS_DB.prepare('SELECT event_id,event_type,previous_status,new_status,actor,details_json,created_at FROM order_events WHERE order_id=? ORDER BY created_at ASC').bind(c.req.param('id')).all();
    return json(c,{events:result.results||[]});
  });
}
