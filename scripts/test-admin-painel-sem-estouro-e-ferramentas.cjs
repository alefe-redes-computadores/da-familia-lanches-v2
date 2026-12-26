require("./lib/feature-source.cjs");
// Trava as correções visuais do painel (celular): Ordem sem estouro, Ferramentas do catálogo enxutas,
// oferta vinculada empilhada, campanha encerrada explicada e cartão da loja em largura total.
const fs=require('fs'),assert=require('assert');
const r=p=>fs.readFileSync(p,'utf8');
const org=r('src/components/admin/CatalogOrganizerAdmin.module.css');
assert(/\.root\{min-width:0;max-width:100%;box-sizing:border-box\}/.test(org),'Ordem: cartão não pode passar da tela');
const cat=r('src/components/admin/CatalogAdmin.tsx'),catCss=r('src/components/admin/CatalogAdmin.module.css');
assert(/\.root>\*\{min-width:0;max-width:100%\}/.test(catCss),'Cardápio: filhos da grade com min-width 0');
assert(!cat.includes('Antes de abrir a loja'),'sem o bloco duplicado "Antes de abrir a loja"');
assert((cat.match(/styles\.toolSummary/g)||[]).length===1,'um único resumo de números');
assert(cat.includes('title="Diagnóstico técnico"')&&cat.includes('title="Revisão e qualidade"'),'diagnósticos recolhidos');
for(const x of ['CatalogConversionPulse','CatalogQualityPanel','CatalogBulkOperations','CatalogThumbBackfill','CatalogLaunchCenter','r90BundleAudit','r91CommercialPanel','r93LaunchChecks','r89CommandBar'])assert(cat.includes(x),'ferramenta preservada '+x);
const pulse=r('src/components/admin/CatalogConversionPulse.tsx');
assert(!pulse.includes('Copiar diagnostico')&&pulse.includes('Copiar relatório'),'acento em "relatório"');
assert(!pulse.includes('Base de contingência'),'sem jargão "contingência"');
assert(/div\[data-editor-step="opcoes"\]\.commercialBlock \.priceFields\{grid-template-columns:minmax\(0,1fr\)/.test(catCss),'oferta vinculada empilhada');
const camp=r('src/components/admin/VisualCampaignsAdmin.tsx');
assert(camp.includes('<BaoNote')&&camp.includes('terminou em')&&camp.includes('Escolher novas datas'),'campanha encerrada explica o que fazer');
const store=r('src/components/admin/StoreOperationAdmin.module.css');
assert(/\.current\{display:grid/.test(store),'cartão do estado da loja em largura total');
console.log('ok painel: sem estouro, ferramentas enxutas, encerrada explicada');
