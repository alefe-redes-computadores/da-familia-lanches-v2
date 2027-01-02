'use strict';
/** DC02: links curtos /p/<codigo> — configuracao, vigencia, produto canonico, pagina de encerrada. Sem rede. */
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'DC02: '+l);n++;console.log('OK DC02:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const out=ts.transpileModule(src('src/lib/commercialLinks.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function('module','exports',out)(mod,mod.exports);const L=mod.exports;

// 1. os tres links oficiais apontam para os produtos canonicos
const by=Object.fromEntries(L.DEFAULT_COMMERCIAL_LINKS.map(l=>[l.code,l.productId]));
ok(by['5uai']==='combo-5-uai'&&by['bitela']==='combo-bitela-oferta'&&by['artesanal']==='combo-familia-art','3 links oficiais -> 3 combos canonicos');
ok(L.DEFAULT_COMMERCIAL_LINKS.every(l=>l.status==='active'&&!('price' in l)&&!('preco' in l)),'configuracao nao guarda preco');
// 2. vigencia
const now=Date.parse('2026-12-20T12:00:00-03:00');
const mk=o=>({code:'x1',productId:'p',label:'x',status:'active',afterEnd:'offers',...o});
ok(L.commercialLinkState(mk({}),now)==='active','sem datas = ativo');
ok(L.commercialLinkState(mk({status:'paused'}),now)==='paused','pausado');
ok(L.commercialLinkState(mk({startsAt:'2026-12-21T00:00:00-03:00'}),now)==='scheduled','ainda nao comecou');
ok(L.commercialLinkState(mk({endsAt:'2026-12-20T12:00:00-03:00'}),now)==='expired','termina exatamente no fim (exclusivo)');
ok(L.commercialLinkState(mk({endsAt:'2026-12-20T11:59:59-03:00'}),now)==='expired','encerrado');
ok(L.commercialLinkState(mk({startsAt:'2026-12-20T00:00:00-03:00',endsAt:'2026-12-21T00:00:00-03:00'}),now)==='active','dentro da janela');
const page=src('src/app/p/[code]/page.tsx');
// 3. normalizacao defensiva
const norm=L.normalizeCommercialLinks([{code:'  ABC ',productId:'a'},{code:'abc',productId:'b'},{code:'../x',productId:'c'},{code:'ok-1',productId:''},{code:'ok-2',productId:'z',endsAt:'lixo',status:'paused'},null,5]);
ok(norm.length===2&&norm[0].code==='abc'&&norm[0].productId==='a','codigo em minusculas, duplicado e invalido descartados');
ok(norm[1].status==='paused'&&norm[1].endsAt===undefined,'data invalida ignorada, pausa preservada');
ok(L.normalizeCommercialLinks('x').length===0,'entrada nao-lista vira vazio');
ok(L.findCommercialLink(L.DEFAULT_COMMERCIAL_LINKS,' BITELA ')?.code==='bitela','busca ignora caixa e espacos');
ok(L.findCommercialLink(L.DEFAULT_COMMERCIAL_LINKS,'nada')===undefined,'codigo inexistente');
ok(!/Outras ofertas|href=\{`\/p\//.test(page),'links personalizados nunca sao listados para outros visitantes');
ok(!fs.existsSync('src/app/api/public/commercial-links'),'nao existe API publica que liste os links');
ok(!/\/p\b|\/p\//.test(src('src/app/sitemap.ts'))&&/"\/p\/"/.test(src('src/app/robots.ts')),'link fora do mapa do site');
// 4. pagina valida no acesso e nao quebra
ok(/force-dynamic/.test(page)&&/publicSeoCatalog\(\)/.test(page)&&/commercialLinkState\(link\)/.test(page),'valida vigencia e catalogo a cada acesso');
ok(/index:\s*false/.test(page)&&/canonical:\s*SITE_ORIGIN\s*\+\s*productHref/.test(page),'noindex e canonica do produto');
ok(/data-testid="campaign-closed"/.test(page)&&/Ver as ofertas do cardápio/.test(page),'encerrada: aviso + caminho para o cardapio normal');
ok(/ProductPublicPage section=/.test(page)&&!/checkout|createOrder|api\/orders/.test(page),'reusa a pagina de produto, sem checkout paralelo');
ok(!/price|preco|money\(link/.test(src('src/lib/commercialLinks.ts').replace(/\/\/.*$/gm,'')),'logica do link nao calcula preco');
ok(/\(product \|\| !verified\)/.test(page)&&/productId=\{link\.productId\}/.test(page),'catalogo nao confirmado: nao declara indisponivel, a pagina confere ao vivo');
ok(/productId \? item\.id === productId/.test(src('src/components/product/ProductPublicPage.tsx')),'pagina do produto localiza por id quando vem de link');
// 5. origem local sem dado pessoal
const ctx=src('src/components/product/CampaignLinkContext.tsx');
ok(/writeCampaignOrigin\(code\)/.test(ctx)&&/JSON\.stringify\(\{ code, at: now \}\)/.test(src('src/lib/commercialLinks.ts')),'origem guarda so codigo e hora');
ok(/role="note"/.test(ctx),'faixa acessivel');
// 6. API publica sem cache e fallback
ok(/DEFAULT_COMMERCIAL_LINKS/.test(src('src/lib/integration/server/commercialLinks.ts'))&&/degraded: true/.test(src('src/lib/integration/server/commercialLinks.ts')),'sem banco: usa os 3 links oficiais');
console.log(`DC02 links curtos: ${n} contratos OK`);
{ // CX23: semana dos links. Parcial nunca aparece como semana cheia.
  const week = new Function('require','module','exports', out + ';return module.exports;');
  const m = { exports: {} }; const L = week(require, m, m.exports);
  const now = new Date('2026-12-24T12:00:00-03:00');
  ok(L.lastSevenDays(undefined,'view',now)===null,'sem contagem diaria nao inventa semana');
  const partial = L.lastSevenDays({'2026-12-23':{view:3},'2026-12-24':{view:2}},'view',now);
  ok(partial.total===5&&partial.since==='2026-12-23'&&L.sevenDaysLabel(partial)==='Desde 23/12','comeco recente diz desde quando');
  const full = L.lastSevenDays({'2026-12-01':{view:9},'2026-12-20':{view:4},'2026-12-24':{view:1}},'view',now);
  ok(full.total===5&&full.since===null,'soma so os ultimos 7 dias');
}

// R16-S06: link sem produto (ou com produto pausado) não se apresenta como "No ar".
{
  const lib = require("./lib/ts-module-loader.cjs").loadTs("src/lib/commercialLinks.ts");
  const link = { code: "x1", productId: "nao-existe", label: "Oferta", status: "active", afterEnd: "offers" };
  const assert = require("node:assert/strict");
  assert.equal(lib.commercialLinkHealth(link, undefined).label, "Sem produto");
  assert.equal(lib.commercialLinkHealth(link, { disponivel: false }).label, "Produto pausado");
  assert.equal(lib.commercialLinkHealth(link, { disponivel: true }).label, "No ar");
  assert.equal(lib.commercialLinkHealth({ ...link, status: "paused" }, undefined).label, "Pausado");
  console.log("OK: situação do link confere o produto");
}
