// Certificação de concorrência de cupons no Firestore Emulator (projeto demo; nada real é tocado).
// Usa o MESMO módulo do servidor (src/lib/server/couponTransaction.ts + couponPolicy.ts).
const fs=require('fs'),path=require('path'),assert=require('assert');
const repo=process.env.REPO_DIR||path.resolve(__dirname,'../..');
const req=m=>require(require.resolve(m,{paths:[repo]}));
const ts=req('typescript'),{initializeApp,getApps}=req('firebase-admin/app'),{getFirestore,Timestamp}=req('firebase-admin/firestore');
function load(file,map){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(repo,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>map[n]??req(n));return m.exports}
const policy=load('src/lib/couponPolicy.ts',{});
const tx=load('src/lib/server/couponTransaction.ts',{'@/lib/couponPolicy':policy});
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Rode dentro de "firebase emulators:exec" (FIRESTORE_EMULATOR_HOST ausente).');
if(!getApps().length)initializeApp({projectId:'demo-dfl-coupons'});
const db=getFirestore();
const millis=v=>v&&typeof v.toMillis==='function'?v.toMillis():(typeof v==='number'?v:null);
const item=(id,price,qty,{oldPrice,category='tradicionais'}={})=>({id,category,price,quantity:qty,oldPrice,pricingSnapshot:{catalogUnitPrice:price,type:'catalog'}});
const CART=[item('uai',13,2),item('familia',59.99,1,{oldPrice:82,category:'combos'})];// 26,00 elegível + 59,99 promocional
const SUB=26+59.99;
let seq=0;
async function place({uid,requestId=`req-${++seq}`,code,items=CART}){
  const orderRef=db.collection('Pedidos').doc(requestId);
  try{
    return await db.runTransaction(async t=>{
      const existing=await t.get(orderRef);
      if(existing.exists)return {ok:true,replay:true,discount:existing.data().desconto};
      const ev=await tx.evaluateCouponInTransaction(t,db,{code,uid,items,subtotal:SUB,now:Date.now(),millis});
      t.create(orderRef,{userId:uid,desconto:ev.discount,cupom:code,couponSnapshot:ev.snapshot});
      if(ev.usage&&ev.discount>0)tx.commitCouponUsage(t,ev.usage,orderRef.id);
      return {ok:true,replay:false,discount:ev.discount};
    });
  }catch(e){const c=String(e&&e.code||'');return {ok:false,error:/^COUPON_/.test(e.message)?e.message:`INFRA:${c||e.message}`};}
}
const tally=rs=>({ok:rs.filter(r=>r.ok&&!r.replay).length,replay:rs.filter(r=>r.ok&&r.replay).length,denied:rs.filter(r=>!r.ok&&!r.error.startsWith('INFRA')).length,infra:rs.filter(r=>!r.ok&&r.error.startsWith('INFRA')).length});
const coupon=(code,data)=>db.collection('Cupons').doc(code).set({ativo:true,...data});
const get=async p=>(await db.doc(p).get()).data()||{};
const report=[];const note=(n,v)=>{report.push([n,v]);console.log(`  ${n}:`,JSON.stringify(v));};

(async()=>{
  // 1) BEMVINDO10: 8 pedidos simultâneos do MESMO cliente → exatamente 1 aprovado.
  await coupon('BEMVINDO10',{tipo:'percent',valor:10,primeiraCompra:true,stackWithPromotions:false});
  let rs=await Promise.all(Array.from({length:8},()=>place({uid:'cli-primeira',code:'BEMVINDO10'})));
  let t=tally(rs);note('primeira compra, 8 simultâneos',t);
  assert.equal(t.ok,1,'primeira compra: no máximo 1 aprovado');
  const okOne=rs.find(r=>r.ok);assert.equal(Math.round(okOne.discount*100),260,'10% só sobre os R$ 26,00 elegíveis');
  assert.equal((await get('Usuarios/cli-primeira/CupomUsos/BEMVINDO10')).count,1);assert.equal((await get('Cupons/BEMVINDO10')).usos,1);
  // pedidos que falharam por infraestrutura (contenção) refeitos em série: continuam negados, nunca aprovados.
  for(let i=0;i<t.infra;i++){const r=await place({uid:'cli-primeira',code:'BEMVINDO10'});assert.equal(r.ok,false);assert.equal(r.error,'COUPON_NOT_FIRST_PURCHASE');}
  assert.equal((await get('Usuarios/cli-primeira/CupomUsos/BEMVINDO10')).count,1,'segue 1 uso');
  // 2) Limite global (3 usos) com 12 clientes diferentes simultâneos.
  await coupon('LIMITE3',{tipo:'fixed',valor:5,limiteTotal:3});
  rs=await Promise.all(Array.from({length:12},(_,i)=>place({uid:`cli-g${i}`,code:'LIMITE3'})));t=tally(rs);note('limite global 3, 12 clientes',t);
  assert(t.ok<=3,'limite global jamais excedido');
  let retries=rs.map((r,i)=>[r,i]).filter(([r])=>!r.ok&&r.error.startsWith('INFRA'));
  for(const [,i] of retries){const r=await place({uid:`cli-g${i}`,code:'LIMITE3'});rs[i]=r;}
  t=tally(rs);assert.equal(t.ok,3,'após reprocessar contenção, exatamente 3 aprovados');assert.equal((await get('Cupons/LIMITE3')).usos,3);
  // 3) Limite por cliente (2) com 6 pedidos simultâneos do mesmo cliente.
  await coupon('POR2',{tipo:'fixed',valor:5,limitePorCliente:2});
  rs=await Promise.all(Array.from({length:6},()=>place({uid:'cli-p2',code:'POR2'})));t=tally(rs);note('limite por cliente 2, 6 simultâneos',t);
  assert(t.ok<=2,'limite individual jamais excedido');
  for(const r of rs.filter(r=>!r.ok&&r.error.startsWith('INFRA'))){await place({uid:'cli-p2',code:'POR2'});}
  assert.equal((await get('Usuarios/cli-p2/CupomUsos/POR2')).count,2,'exatamente 2 usos');
  // 4) Idempotência: mesmo requestId 6x simultâneas → 1 pedido, 1 uso.
  await coupon('IDEMP',{tipo:'percent',valor:10,primeiraCompra:true});
  rs=await Promise.all(Array.from({length:6},()=>place({uid:'cli-idem',code:'IDEMP',requestId:'req-fixo'})));t=tally(rs);note('mesmo pedido 6x',t);
  await place({uid:'cli-idem',code:'IDEMP',requestId:'req-fixo'});
  assert.equal((await get('Usuarios/cli-idem/CupomUsos/IDEMP')).count,1,'uso contado uma vez');assert.equal((await get('Cupons/IDEMP')).usos,1);
  assert.equal((await db.collection('Pedidos').where('userId','==','cli-idem').get()).size,1,'um único pedido');
  // 5) Reprocessamento sequencial depois do sucesso: replay, sem novo uso, mesmo desconto.
  const again=await place({uid:'cli-primeira',code:'BEMVINDO10',requestId:rs.find(r=>r.ok)?'req-fixo':'x'});
  assert.equal(again.ok,true);assert.equal(again.replay,true);assert.equal((await get('Cupons/IDEMP')).usos,1,'replay não consome');
  // 6) Histórico: pedido real anterior bloqueia; pedido sintético de HML não conta.
  await db.collection('Pedidos').doc('antigo-real').set({userId:'cli-antigo',status:'Finalizado'});
  await db.collection('Pedidos').doc('antigo-hml').set({userId:'cli-hml',status:'Finalizado',hmlSynthetic:true});
  assert.equal((await place({uid:'cli-antigo',code:'BEMVINDO10'})).error,'COUPON_NOT_FIRST_PURCHASE');
  assert.equal((await place({uid:'cli-hml',code:'BEMVINDO10'})).ok,true,'sintético não conta');
  // 7) Visitante não prova primeira compra.
  assert.equal((await place({uid:null,code:'BEMVINDO10'})).error,'COUPON_LOGIN_REQUIRED');
  // 8) Cupom antigo (sem regras novas) não grava marcador nem contador.
  await coupon('ANTIGO',{tipo:'percent',valor:10});
  const a=await place({uid:'cli-antigo2',code:'ANTIGO'});assert.equal(a.ok,true);assert.equal(Math.round(a.discount*100),Math.round(SUB*10));
  assert.deepEqual(await get('Usuarios/cli-antigo2/CupomUsos/ANTIGO'),{});assert.equal((await get('Cupons/ANTIGO')).usos,undefined);
  console.log('COUPON_CONCURRENCY_OK',JSON.stringify(report.map(r=>r[0])));
})().catch(e=>{console.error('COUPON_CONCURRENCY_FAIL',e);process.exit(1);});
