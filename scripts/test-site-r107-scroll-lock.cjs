require("./lib/feature-source.cjs");
'use strict';
// Regressao de estabilidade visual: somente leitura; nao cria pedidos e nao altera dados.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const rd = p => fs.readFileSync(p,'utf8');
let n = 0;
function ok(test,label){assert.ok(test,`R107: ${label}`);console.log('OK R107:',label);n++}
const shell=rd('src/components/layout/AppShell.tsx');
const base=rd('src/components/ui/ModalBase.tsx');
const drawer=rd('src/components/layout/MobileDrawerMenu.tsx');
const assist=rd('src/components/layout/DFLAssist.tsx');
const shop=rd('src/components/product/ProductPublicPage.tsx');
const modal=rd('src/components/ui/ProductDetailsModal.tsx');
ok(!shell.includes('const shouldLock = Boolean(!isAdmin && activeModal)'),'AppShell nao duplica scroll lock');
ok(!shell.includes('document.body.style.overflow = "hidden"'),'AppShell deixa scroll lock para a camada ativa');
for(const [name,content] of [['ModalBase',base],['Menu',drawer],['Assist',assist]]){
  ok(content.includes('acquireCommerceScrollLock(document)'),`${name}: trava rolagem enquanto aberto`);
  ok(content.includes('lock.release()'),`${name}: libera sua propriedade de overflow`);
  ok(content.includes('if(!lock.isTop())return;'),`${name}: somente janela superior consome teclado`);
  ok(!content.includes('document.body.style.overflow = '),`${name}: nao possui restauracao concorrente`);
}
const vm=require('node:vm');
const compiled=ts.transpileModule(rd('src/lib/commerceScrollLock.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};
vm.runInNewContext(compiled,{module:mod,exports:mod.exports});
const acquire=mod.exports.acquireCommerceScrollLock;
for(const original of ['', 'auto','scroll']){
 for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
  const doc={body:{style:{overflow:original}}},locks=[acquire(doc),acquire(doc),acquire(doc)],active=[0,1,2];
  assert.equal(doc.body.style.overflow,'hidden');
  for(const index of order){
   assert.equal(locks[index].isTop(),index===active.at(-1));
   active.splice(active.indexOf(index),1);
   assert.equal(locks[index].release(),active.length===0);
   assert.equal(doc.body.style.overflow,active.length?'hidden':original);
   assert.equal(locks[index].release(),false);
   for(const remaining of active)assert.equal(locks[remaining].isTop(),remaining===active.at(-1));
  }
 }
}
const doc1={body:{style:{overflow:'auto'}}},doc2={body:{style:{overflow:'scroll'}}};
const lock1=acquire(doc1),lock2=acquire(doc2);lock1.release();assert.equal(doc1.body.style.overflow,'auto');assert.equal(doc2.body.style.overflow,'hidden');lock2.release();assert.equal(doc2.body.style.overflow,'scroll');
ok(true,'18 sequencias de fechamento e isolamento de documentos verificadas na implementacao real');
ok(shop.includes('rememberRecentProductId(product.id)'),'Historico e pagina individual preservados');
ok(modal.includes('onClick={closeModal}')&&modal.includes('Ver página do produto'),'Transicao modal para pagina individual preservada');
ok(shell.includes('case "checkout": return <CheckoutModal />')&&/case "product-details": return <ProductDetailsModal(?: key=\{[^\n]*\})? \/>/.test(shell),'Modais continuam montados normalmente');
for(const p of ['src/components/layout/AppShell.tsx','src/components/ui/ModalBase.tsx','src/components/product/ProductPublicPage.tsx']){
 const ast=ts.createSourceFile(p,rd(p),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 ok(ast.parseDiagnostics.length===0,`TSX sintaticamente valido: ${p}`);
}
ok(rd('.github/workflows/build-admin-android.yml').includes('node scripts/test-site-r107-scroll-lock.cjs'),'Gate R107 incluido no Android');
ok(rd('.github/workflows/site-sales-protection.yml').includes('node scripts/test-site-r107-scroll-lock.cjs'),'Gate R107 incluido na protecao de vendas');
ok(rd('src/app/api/orders/route.ts').includes('tx.create(orderRef, canonicalOrder)')&&rd('src/components/ui/CheckoutModal.tsx').includes('orderAttemptRef.current'),'Checkout e idempotencia preservados');
console.log(`R107 PWA SCROLL LOCK: ${n} contratos aprovados; sem chamada a Firebase ou pedido comercial.`);
