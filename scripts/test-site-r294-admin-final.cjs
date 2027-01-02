require("./lib/feature-source.cjs");
'use strict';
/** R294: testes hermeticos da hierarquia e do comportamento comercial preservado. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const catalog = fs.readFileSync('src/components/admin/CatalogAdmin.tsx','utf8');
const css = fs.readFileSync('src/components/admin/CatalogAdmin.module.css','utf8');
let n=0;
const check=(title,fn)=>{fn();n++;console.log('R294 OK:',title);};
check('TSX valido',()=>assert.equal(ts.createSourceFile('CatalogAdmin.tsx',catalog,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0));
check('CSS sem important',()=>assert(!css.includes('!important')));
check('Navegacao apos resumo e ferramentas recolhidas',()=>{
 // AD04: resumo -> abas -> lista; as ferramentas do catálogo ficam recolhidas no rodapé.
 const v=require('node:fs').readFileSync('src/components/admin/catalog/CatalogAdminView.tsx','utf8');const a=v.indexOf('className={styles.summary}'),c=v.indexOf('{message && <DflNotice'),b=v.indexOf('<CatalogAdvancedTools');
 assert(a>=0&&c>a&&b>c);
 assert(catalog.includes('Ferramentas do catálogo'));
 assert(catalog.includes('/* DFL-R294-ADMIN-HIERARCHY'));
 assert(css.includes('.root .r294AdvancedTools>summary'));
});
check('Ferramentas antigas mantidas sem perda',()=>{
 for(const x of ['CatalogConversionPulse','CatalogQualityPanel','CatalogBulkOperations','CatalogLaunchCenter','r90BundleAudit','r91CommercialPanel','r93LaunchChecks','r89CommandBar'])assert(catalog.includes(x),x);
});
check('Mensagem de operacao visivel fora do painel',()=>{
 const v=require('node:fs').readFileSync('src/components/admin/catalog/CatalogAdminView.tsx','utf8');const a=v.indexOf('{message && <DflNotice'),b=v.indexOf('<CatalogAdvancedTools');
 assert(a>=0 && a<b);
 assert(require('node:fs').readFileSync('src/components/admin/catalog/CatalogAdvancedTools.tsx','utf8').includes('<details className={styles.r294AdvancedTools}>'),'diagnosticos continuam recolhidos');
});
check('Categorias e pesquisa continuam disponiveis',()=>{
 for(const x of ['label="Categoria"','label="Estado"','className={styles.catalogTools}','className={styles.productGroups}','view === "categorias"'])assert(catalog.includes(x),x);
});
check('Foto clicavel usando apenas upload original',()=>{
 assert(catalog.includes('productPhotoInputRef.current?.click()'));
 assert(catalog.includes('ref={productPhotoInputRef} type="file"'));
 assert.equal((catalog.match(/<input ref=\{productPhotoInputRef\} type="file"/g)||[]).length,1);
 assert(catalog.includes('uploadProductImage(file)'));
});
check('Avanco etapa 4 abre campos avancados',()=>{
 assert(catalog.includes('if (productStep === "venda") setAdvancedProduct(true)'));
 assert(catalog.includes('data-editor-step="opcoes"'));
});
check('Etapas do editor e salvamento intactos',()=>{
 for(const x of ['"essencial"','"conteudo"','"venda"','"opcoes"','saveProduct()','saveProductBusy.current','mutateCatalog'])assert(catalog.includes(x),x);
});
check('Preco e promotacao intactos',()=>{
 for(const x of ['promoMetrics(productDraft.price, productDraft.oldPrice)','price: moneyTyping(e.target.value)','productDraft.oldPrice','productDraft.price'])assert(catalog.includes(x),x);
});
check('Botao de estado acessivel',()=>{assert.equal((require('node:fs').readFileSync('src/components/admin/catalog/CatalogProductEditor.tsx','utf8').match(/<AdminSwitch /g)||[]).length>=3,true);assert(require('node:fs').readFileSync('src/components/admin/ui/AdminSwitch.tsx','utf8').includes('role="switch" aria-checked={checked}'));});
check('CSS de disponibilidade sem controles brancos',()=>{
 for(const x of ['.editor .photoUpload .photoButton','.editor .moneyInput input'])assert(css.includes(x),x);
});
check('Impressao, vendas e contratos nao alterados',()=>{
 const orders=fs.readFileSync('src/app/api/orders/route.ts','utf8');
 assert(orders.includes('tx.create(orderRef, canonicalOrder)'));
 assert(catalog.includes('bundleItems'));
});
console.log(`RESULTADO=R294_HERMETICO_OK; ${n} verificacoes`);
