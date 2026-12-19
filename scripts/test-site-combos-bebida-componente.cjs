'use strict';
/** Combos Kuat/Fanta: a bebida anunciada nos detalhes e componente real do combo (pausar a bebida pausa o combo). Sem rede. */
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
const mod={exports:{}};
new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/data/products.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:'es2020'}}).outputText)(mod,mod.exports,require);
const list=mod.exports.products;const by=id=>list.find(p=>p.id===id);
const want={ 'promo-2':{uai:5,'kuat-2l':1}, 'promo-5':{trem:4,'fanta-1l':1}, 'promo-6':{trem:3,'fanta-1l':1}, 'promo-7':{trembao:4,'fanta-1l':1} };
for(const [id,exp] of Object.entries(want)){
  const p=by(id);assert.ok(p,id+' existe');
  const got=Object.fromEntries((p.bundleItems||[]).map(b=>[b.productId,b.quantity]));
  assert.deepEqual(got,exp,id+' componentes');
  for(const b of p.bundleItems) assert.ok(by(b.productId),id+': componente '+b.productId+' existe no catalogo');
  console.log('OK',id,JSON.stringify(got));
}
// toda bebida anunciada em combo com componentes e componente real
for(const p of list){ if(!p.bundleItems?.length) continue;
  for(const d of p.detailsItems||[]){ const m=/(kuat|fanta)/i.exec(d); if(!m) continue;
    assert.ok(p.bundleItems.some(b=>new RegExp(m[1],'i').test(b.productId)),p.id+': '+d+' sem componente');}}
console.log('Combos com bebida: componentes OK');
// Todo combo/promoção tem componentes cadastrados, com a mesma quantidade anunciada nos detalhes.
// Única exceção conhecida: promo-1 (2 Uai + Coca 600ml, pausada) — não existe produto "Coca 600ml" no catálogo.
const norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const alias={uai:'uai',trembao:'trembao',trem:'trem',armaria:'armaria',peleja:'peleja',padana:'padana',purizin:'purizin',kuat:'kuat-2l',fanta:'fanta-1l'};
for(const p of list){
  if(!['promocoes','combos'].includes(p.category)||p.id==='promo-1')continue;
  assert.ok(p.bundleItems?.length,p.id+' sem componentes');
  const got=Object.fromEntries(p.bundleItems.map(b=>[b.productId,b.quantity]));
  for(const d of p.detailsItems||[]){
    const m=/^(\d+)\s+(?:lanches?\s+|burgers?\s+|hot dogs?\s+)?([a-zà-ú]+)/i.exec(norm(d));if(!m)continue;
    const id=alias[m[2]];if(!id)continue;
    assert.equal(got[id],Number(m[1]),p.id+': '+d+' bate com o componente '+id);
  }
}
console.log('Todos os combos com componentes e quantidades conferidas');
