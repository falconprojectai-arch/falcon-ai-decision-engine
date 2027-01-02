// Manual order reconciliation is pinned to the independently verified Base USDC rail.
const ALLOWED = new Set(['inquiry_only','quote_prepared','txid_reported','under_review','rejected','refund_pending']);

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
function auditStatement(db,orderId,eventType,oldStatus,newStatus,details={},createdAt=new Date().toISOString()){
  return db.prepare('INSERT INTO order_events (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(),orderId,eventType,oldStatus,newStatus,'admin_api',JSON.stringify(details),createdAt);
}
function conditionalAuditStatement(db,orderId,eventType,oldStatus,newStatus,details={},createdAt=new Date().toISOString()){
  // In a D1 batch this runs immediately after the conditional UPDATE. SQLite
  // changes() is 1 only when that UPDATE changed exactly one row.
  return db.prepare('INSERT INTO order_events (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1')
    .bind(crypto.randomUUID(),orderId,eventType,oldStatus,newStatus,'admin_api',JSON.stringify(details),createdAt);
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
      await c.env.ORDERS_DB.batch([
        c.env.ORDERS_DB.prepare('INSERT INTO orders (id,idempotency_key,customer_ref,amount_usdc,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
          .bind(id,idem,customer,amount,'inquiry_only',now,now),
        auditStatement(c.env.ORDERS_DB,id,'order_created',null,'inquiry_only',{customer_ref:customer,amount_usdc:amount},now)
      ]);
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
    // Fail closed: this endpoint records operator assertions; it cannot independently
    // verify a manual payment or outgoing refund on-chain.
    if(status==='paid_manually_verified')return json(c,{error:'Manual paid status is disabled. Only independent chain reconciliation may verify settlement.'},409);
    if(status==='refunded')return json(c,{error:'Refunded status is disabled until an independent refund-verification workflow is implemented and tested.'},409);
    if(!ALLOWED.has(status))return json(c,{error:'Unsupported order status.'},400);
    if(found.status==='paid_chain_verified'&&status!=='refund_pending')return json(c,{error:'A chain-verified settlement is locked; the only allowed admin transition is refund_pending.'},409);
    if(found.status==='partial_refunded'&&status!=='refund_pending')return json(c,{error:'Partially refunded orders are locked; only a separately approved remaining refund may be requested.'},409);
    if(found.status==='refund_pending')return json(c,{error:'Refund-pending orders are locked until an independent refund-verification workflow is implemented.'},409);
    if(status==='refund_pending'&&!['paid_chain_verified','partial_refunded'].includes(found.status))return json(c,{error:'Refund pending requires an independently chain-verified settlement or a previously verified partial refund.'},409);
    const tx=cleanText(body?.tx_hash,66),token=cleanText(body?.token_contract,42).toLowerCase(),recipient=cleanText(body?.recipient,42).toLowerCase(),received=String(body?.received_amount_usdc??''),block=cleanText(body?.block_number,40),conf=Number(body?.confirmations),evidence=cleanText(body?.evidence_url,500),note=cleanText(body?.operator_note,1000);
    try{
      if(status==='refund_pending'){
        // Record intent only. Never accept operator-supplied refund transaction claims here.
        const updatedAt=new Date().toISOString();
        const results=await db.batch([
          db.prepare('UPDATE orders SET status=?,updated_at=? WHERE id=? AND status=?')
            .bind(status,updatedAt,id,found.status),
          conditionalAuditStatement(db,id,'refund_requested',found.status,status,{note:'Refund intent recorded; no transfer or refund verification performed.'},updatedAt)
        ]);
        if(Number(results?.[0]?.meta?.changes)!==1)return json(c,{error:'Order changed concurrently; reload before retrying.'},409);
        return json(c,{id,status,updated:true,refund:'pending_unverified'});
      }
      const payer=cleanText(body?.payer_address,42).toLowerCase(),receiptStatus=cleanText(body?.receipt_status,20);
      const updatedAt=new Date().toISOString();
      const results=await db.batch([
        db.prepare(`UPDATE orders SET status=?,tx_hash=?,token_contract=?,recipient=?,payer_address=?,receipt_status=?,received_amount_usdc=?,block_number=?,confirmations=?,evidence_url=?,operator_note=?,updated_at=? WHERE id=? AND status=?`)
          .bind(status,tx||null,token||null,recipient||null,payer||null,receiptStatus||null,received||null,block||null,Number.isInteger(conf)?conf:null,evidence||null,note||null,updatedAt,id,found.status),
        conditionalAuditStatement(db,id,'order_updated',found.status,status,{tx_hash:tx||null,operator_note:note},updatedAt)
      ]);
      if(Number(results?.[0]?.meta?.changes)!==1)return json(c,{error:'Order changed concurrently; reload before retrying.'},409);
    }catch(e){if(String(e).includes('UNIQUE'))return json(c,{error:'Transaction hash already assigned to another order.'},409);throw e;}
    return json(c,{id,status,updated:true});
  });
  app.get('/v1/admin/orders/:id/events',async c=>{
    const result=await c.env.ORDERS_DB.prepare('SELECT event_id,event_type,previous_status,new_status,actor,details_json,created_at FROM order_events WHERE order_id=? ORDER BY created_at ASC').bind(c.req.param('id')).all();
    return json(c,{events:result.results||[]});
  });
}
