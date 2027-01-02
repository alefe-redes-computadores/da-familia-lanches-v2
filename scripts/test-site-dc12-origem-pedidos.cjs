require("./lib/feature-source.cjs");
'use strict';
/** DC12: origem do pedido por link — registro local, saneamento no servidor, relatorio honesto. Sem rede. */
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'DC12: '+l);n++;console.log('OK DC12:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const store={};global.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}};
const mod={exports:{}};new Function('module','exports',ts.transpileModule(src('src/lib/commercialLinks.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);const L=mod.exports;
const t0=Date.parse('2026-12-20T12:00:00-03:00');
ok(L.readCampaignOrigin(t0)===null,'sem visita por link = sem origem (pedido espontaneo)');
L.writeCampaignOrigin('bitela',t0);
ok(L.readCampaignOrigin(t0+3600000)==='bitela','origem lembrada depois da visita');
ok(L.readCampaignOrigin(t0+7*86400000-1)==='bitela'&&L.readCampaignOrigin(t0+7*86400000+1)===null,'vale 7 dias, depois some');
ok(L.readCampaignOrigin(t0-3600000)===null,'relogio adiantado/hora futura e ignorada');
store['dfl-origin-v1']='{"code":"<script>","at":'+t0+'}';ok(L.readCampaignOrigin(t0)===null,'codigo malformado no aparelho e descartado');
store['dfl-origin-v1']='lixo';ok(L.readCampaignOrigin(t0)===null,'conteudo corrompido nao quebra');
L.writeCampaignOrigin('5uai',t0);L.writeCampaignOrigin('artesanal',t0+1000);ok(L.readCampaignOrigin(t0+2000)==='artesanal','vale o ultimo link aberto');
ok(L.sanitizeCampaignOrigin(' BITELA ')==='bitela'&&L.sanitizeCampaignOrigin('a b')===null&&L.sanitizeCampaignOrigin({})===null&&L.sanitizeCampaignOrigin('x'.repeat(60))===null&&L.sanitizeCampaignOrigin('<b>')===null,'servidor so aceita codigo bem formado');
ok(/import \{ sanitizeCampaignOrigin \} from "@\/lib\/commercialLinks"/.test(src('src/app/api/orders/route.ts')),'servidor usa a mesma regra do cadastro de links');
// relatorio
const r=L.summarizeLinkOrders('bitela',[{total:72.99,status:'Finalizado'},{total:84.99,status:'Concluído'},{total:50,status:'Cancelado'},{total:30,status:'Pendente'},{total:10,status:'Em Produção'}]);
ok(r.orders===4&&r.cancelled===1,'pedidos feitos exclui cancelados');
ok(r.completed===2&&r.revenue===157.98,'faturamento so de pedidos concluidos');
ok(r.avgTicket===78.99,'ticket medio = faturamento / concluidos');
ok(L.summarizeLinkOrders('x1',[]).avgTicket===0,'sem pedidos: zeros');
// ligacao no checkout e no servidor
const co=src('src/components/ui/CheckoutModal.tsx');
ok(/const attemptCampaignOrigin\s*=\s*readCampaignOrigin\(\);/.test(co)&&(co.match(/campaignOrigin: attemptCampaignOrigin\b/g)||[]).length>=2,'pedido de visitante e de conta levam a origem congelada');
const api=src('src/app/api/orders/route.ts');
ok(/campaignOrigin: sanitizeCampaignOrigin\(incoming\.campaignOrigin\)/.test(api),'servidor grava origem saneada');
const fp=api.slice(api.indexOf('const requestFingerprint'),api.indexOf('const requestFingerprint')+900);
ok(!/campaignOrigin/.test(fp),'origem fora da impressao digital (repeticao do pedido segue segura)');
ok(!/campaignOrigin[^\n]*(total|discount|desconto|subtotal|fee|taxa)/i.test(api),'origem nao influencia preco nem desconto');
// API de resultados somente leitura
const res=src('src/app/api/admin/commercial-links/results/route.ts');
ok(/verifyIdToken/.test(res)&&/isAdminReader\(claims\)/.test(res)&&/isAdminEmail\(claims\.email\)/.test(src('src/lib/integration/server/adminReader.ts'))&&!/\.(set|update|delete|add)\(/.test(res),'resultados: so administrador e so leitura');
ok(/where\("campaignOrigin", "==", code\)/.test(res)&&/limit\(LIMIT\)/.test(res),'consulta limitada por link');
const ui=src('src/components/admin/CommercialLinksAdmin.tsx');
ok(/Vendas concluídas/.test(ui)&&/Visitas e conversas no WhatsApp são aproximadas \(cada aparelho conta uma vez a cada 30 minutos\) e não são vendas/.test(ui),'tela separa pedido, venda concluida e o que e aproximado');
console.log(`DC12 origem dos pedidos: ${n} contratos OK`);
