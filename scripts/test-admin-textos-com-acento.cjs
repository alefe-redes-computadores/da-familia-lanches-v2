require("./lib/feature-source.cjs");
const fs=require('fs');
const checks=[['src/app/admin/page.tsx',['preparo ainda não iniciado','Aguardando gravação segura; não toque']],
['src/components/admin/ScheduledReminderSettings.tsx',['não são uma promessa de notificação']],
['src/components/admin/CatalogConversionPulse.tsx',['Diagnóstico editorial (não representa vendas)','histórico de pedidos']],
['src/components/admin/OperationHealthAdmin.tsx',['pedidos já carregados']],
['src/components/admin/CatalogAdmin.tsx',['sem copiar preço ou promoção']]];
for(const [f,ts] of checks){const s=fs.readFileSync(f,'utf8');for(const t of ts) if(!s.includes(t)) throw new Error(f+': falta acento em "'+t+'"');}
console.log('Painel: textos com acento OK');
