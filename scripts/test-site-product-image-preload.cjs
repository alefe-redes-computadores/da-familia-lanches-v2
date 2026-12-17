/** Preload do LCP na pagina de produto: mesmo endereco que o CatalogImage pede, so para midia direta. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; }; const eq = (a, b, l) => { assert.equal(a, b, l); n++; };

const cache = new Map();
function load(file) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs).exports;
  const out = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { fileName: abs, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} }; cache.set(abs, mod);
  const req = (id) => id.startsWith('@/') ? load('src/' + id.slice(2) + '.ts') : id.startsWith('.') ? load(path.join(path.dirname(abs), id) + '.ts') : require(id);
  new Function('module', 'exports', 'require', out)(mod, mod.exports, req);
  return mod.exports;
}
const { catalogImageSources, preloadableCatalogImage } = load('src/lib/catalogImageSource.ts');
const hash = 'a'.repeat(64);
const media = `https://media.dafamilialanches.com.br/catalog/uai-${hash}.webp`;
const raw = `https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/catalog/uai-${hash}.webp`;

// midia gerenciada (CDN): primeiro candidato = o proprio endereco da midia, servido direto
eq(preloadableCatalogImage(media), media, 'midia gerenciada pre-carrega o endereco da CDN');
// espelho GitHub bruto: o navegador pede primeiro a CDN (cdnReadCandidates)
eq(preloadableCatalogImage(raw), media, 'GitHub bruto -> CDN como primeiro candidato');
// o endereco pre-carregado e exatamente o primeiro candidato que o componente tentaria
for (const src of [media, raw]) { const { candidates, directRemote } = catalogImageSources(src); ok(directRemote, 'direto'); eq(preloadableCatalogImage(src), candidates[0], 'preload == candidates[0]'); }
// caminho local e URL externa nao gerenciada passam pelo otimizador do Next: sem preload (nao daria cache hit)
eq(preloadableCatalogImage('/img/uai.webp'), null, 'local -> sem preload');
eq(preloadableCatalogImage('https://exemplo.com/a.webp'), null, 'externa nao gerenciada -> sem preload');
eq(preloadableCatalogImage(''), null, 'vazio'); eq(preloadableCatalogImage('   '), null, 'espacos');
// fallbackSrc igual ao src e descartado (mesma regra do componente)
eq(catalogImageSources(media, media).candidates.length, catalogImageSources(media).candidates.length, 'fallback igual ao src e ignorado');

// Paridade com CatalogImage (que segue com o calculo inline exigido por outros contratos): mesmas instrucoes.
const squash = (t) => t.replace(/\s+/g, '');
const img = squash(fs.readFileSync('src/components/ui/CatalogImage.tsx', 'utf8'));
const helper = squash(fs.readFileSync('src/lib/catalogImageSource.ts', 'utf8'));
for (const stmt of [
  'constbackup=legacyMediaBackup(source);',
  'constpreferred=resilientMediaSource(backup);',
  'constdirectRemote=/^https:\\/\\/raw\\.githubusercontent\\.com\\//i.test(source)||preferred!==source;',
  'constoriginalCandidates=cdnReadCandidates(mediaFallbacks(preferred,backup,source),backup);',
  'constfallback=requestedFallback===source?"":requestedFallback;',
  'constfallbackBackup=legacyMediaBackup(fallback);',
  'constcandidates=[...newSet([...originalCandidates,...(fallback?cdnReadCandidates(mediaFallbacks(resilientMediaSource(fallbackBackup),fallbackBackup,fallback),fallbackBackup):[])])];',
]) { ok(img.includes(stmt), 'CatalogImage contem: ' + stmt.slice(0, 48)); ok(helper.includes(stmt), 'helper contem: ' + stmt.slice(0, 48)); }
ok(img.includes('unoptimized={directRemote}'), 'CatalogImage serve direto quando directRemote');
// Pagina de produto: so dica de rede, protegida, com o mesmo produto/caminho
const page = fs.readFileSync('src/app/[section]/[slug]/page.tsx', 'utf8');
ok(!/from "react-dom"/.test(page), 'sem ReactDOM.preload (o React nao converte a dica tardia em <link>; elemento <link> e hoisted ao head)');
ok(/preloadableCatalogImage\(product\.image\)/.test(page), 'sem fallbackSrc, igual a ProductPublicPage');
ok(/<link rel="preload" as="image" href=\{image\} fetchPriority="high" \/>/.test(page), 'link preload as image com fetchPriority high');
ok(/\{image && <link/.test(page), 'so emite quando ha imagem direta');
ok(/try \{[\s\S]*publicSeoCatalog\(\)[\s\S]*\} catch \{/.test(page), 'falha do catalogo nao quebra a pagina');
ok(!/fallbackSrc/.test(fs.readFileSync('src/components/product/ProductPublicPage.tsx', 'utf8').split('\n').filter((l) => /CatalogImage src=\{product\.image\}/.test(l)).join('')), 'pagina do produto nao usa fallbackSrc na imagem principal');
console.log(`PRODUCT IMAGE PRELOAD: ${n} verificacoes aprovadas.`);
