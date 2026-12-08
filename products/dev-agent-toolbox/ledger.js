"use strict";
(() => {
 const KEY="fpa.payment.orders.v2";
 const $=id=>document.getElementById(id);
 // Deliberately unset until the owner independently verifies the exact rail.
 // Never restore historical receiver details or infer a payment destination.
 const VERIFIED_CHAIN_ID="";
 const VERIFIED_TOKEN_CONTRACT="";
 const VERIFIED_RECEIVER="";
 const STATUSES=["Inquiry only","TxID reported","Under review","Paid — manually verified","Rejected","Refund pending","Refunded"];
 const read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v:[]}catch{return []}};
 const save=rows=>localStorage.setItem(KEY,JSON.stringify(rows));
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const validAmount=s=>/^\\d+(?:\\.\\d{1,6})?$/.test(s)&&Number(s)>0;
 function render(){
  const rows=read();
  $("orders").innerHTML=rows.length?rows.map((o,i)=>'<tr><td><strong>'+esc(o.ref)+'</strong><br>'+esc(o.customer)+'<br><span class="small muted">'+esc(o.created)+'</span></td><td>'+esc(o.amount)+' USDC</td><td><select data-status="'+i+'">'+STATUSES.map(s=>'<option>'+esc(s)+'</option>').join("")+'</select></td><td><label>TxID</label><input data-tx="'+i+'" value="'+esc(o.txid||"")+'" placeholder="0x…"><label>Chain ID</label><input data-chain="'+i+'" value="'+esc(o.chainId||"")+'"><label>Token contract</label><input data-token="'+i+'" value="'+esc(o.token||"")+'"><label>Recipient</label><input data-recipient="'+i+'" value="'+esc(o.recipient||"")+'"><label>Received USDC</label><input data-received="'+i+'" value="'+esc(o.received||"")+'"><label>Block number</label><input data-block="'+i+'" value="'+esc(o.block||"")+'"><label>Confirmations</label><input data-confirms="'+i+'" value="'+esc(o.confirmations||"")+'"><label>Network fee (native token)</label><input data-fee="'+i+'" value="'+esc(o.fee||"")+'"><label>Refund TxID</label><input data-refund="'+i+'" value="'+esc(o.refundTxid||"")+'"><label>Operator note / BaseScan check</label><input data-note="'+i+'" value="'+esc(o.note||"")+'" placeholder="Independently checked; not customer screenshot"></td><td><button data-save="'+i+'">Save record</button><button class="danger" data-delete="'+i+'">Delete</button><p class="small muted" data-message="'+i+'"></p></td></tr>').join(""):'<tr><td colspan="5">No orders recorded in this browser.</td></tr>';
  rows.forEach((o,i)=>{const s=document.querySelector('[data-status="'+i+'"]');if(s)s.value=o.status;});
 }
 $("order-form").addEventListener("submit",e=>{
  e.preventDefault();
  const customer=$("customer").value.trim(),amount=$("amount").value.trim(),due=$("due").value;
  if(!customer||!validAmount(amount)||!due){$("form-status").textContent="Enter a customer reference, positive USDC quote and date.";return;}
  const rows=read(),ref="FPA-"+new Date().getFullYear()+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
  rows.unshift({ref,customer,amount,due,status:"Inquiry only",txid:"",created:new Date().toISOString()});
  save(rows);$("form-status").textContent="Created "+ref+". Inquiry only; no payment request or instructions are authorized.";e.target.reset();$("due").value=new Date().toISOString().slice(0,10);render();
 });
 $("orders").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  const rows=read(),i=Number(b.dataset.save??b.dataset.delete);if(!Number.isInteger(i)||!rows[i])return;
  if(b.dataset.delete!==undefined){if(!confirm("Delete this local order record?"))return;rows.splice(i,1);save(rows);render();return;}
  const row=rows[i],get=key=>document.querySelector('[data-'+key+'="'+i+'"]').value.trim();
  const status=get("status"),txid=get("tx"),chainId=get("chain"),token=get("token").toLowerCase(),recipient=get("recipient").toLowerCase(),received=get("received"),block=get("block"),confirmations=get("confirms"),fee=get("fee"),refundTxid=get("refund"),note=get("note");
  if(txid&&!/^0x[a-fA-F0-9]{64}$/.test(txid)){alert("TxID must be 0x plus 64 hexadecimal characters.");return;}
  if(status==="Paid — manually verified"){
   const duplicate=rows.some((o,j)=>j!==i&&o.txid&&o.txid.toLowerCase()===txid.toLowerCase());
   if(!txid||duplicate||!VERIFIED_CHAIN_ID||!VERIFIED_TOKEN_CONTRACT||!VERIFIED_RECEIVER||chainId!==VERIFIED_CHAIN_ID||token!==VERIFIED_TOKEN_CONTRACT||recipient!==VERIFIED_RECEIVER||!validAmount(received)||Number(received)!==Number(row.amount)||!/^\\d+$/.test(block)||!/^\\d+$/.test(confirmations)||Number(confirmations)<12||!note){
    alert("Cannot record Paid: the owner-verified chain, token contract, and receiving address are not configured. Payments remain paused. Do not use historical addresses or infer the payment rail. After independent non-transfer verification and approval, update the constants through a reviewed change; then independently check the successful transfer, unique TxID, exact amount/recipient, block, confirmations, fees, and evidence.");return;
   }
  }
  if(status==="Refunded"&&!/^0x[a-fA-F0-9]{64}$/.test(refundTxid)){alert("Cannot record Refunded without a valid refund transaction hash. Independently verify it first.");return;}
  Object.assign(row,{status,txid,chainId,token,recipient,received,block,confirmations,fee,refundTxid,note,updated:new Date().toISOString()});
  save(rows);render();
 });
 $("export").addEventListener("click",()=>{const blob=new Blob([JSON.stringify({version:2,exportedAt:new Date().toISOString(),orders:read()},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="fpa-payment-orders-v2-backup.json";a.click();URL.revokeObjectURL(a.href);$("backup-status").textContent="Backup exported. Store securely; it contains order references and transaction hashes.";});
 $("import-file").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;try{const v=JSON.parse(await file.text());if(v.version!==2||!Array.isArray(v.orders)||!v.orders.every(o=>o&&typeof o.ref==="string"&&typeof o.amount==="string"&&STATUSES.includes(o.status)))throw Error("Invalid backup format");if(!confirm("Restore "+v.orders.length+" orders? This replaces the current local ledger."))return;save(v.orders);render();$("backup-status").textContent="Backup restored in this browser.";}catch(err){$("backup-status").textContent="Restore failed: "+err.message;}e.target.value="";});
 $("clear").addEventListener("click",()=>{if(confirm("Permanently clear the ledger from this browser profile? Export a backup first if needed.")){localStorage.removeItem(KEY);render();$("backup-status").textContent="Local ledger cleared.";}});$("due").value=new Date().toISOString().slice(0,10);render();
})();