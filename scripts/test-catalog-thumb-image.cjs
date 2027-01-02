require("./lib/feature-source.cjs");
'use strict';
/** Miniatura opcional: campo, leitura com reserva, aposentadoria e uso nos cards. Sem thumbImage nada muda. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; }; const eq = (a, b, l) => { assert.deepEqual(a, b, l); n++; };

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
const { validThumbImage, thumbSources } = load('src/lib/catalogThumb.ts');
const legacy = 'https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/main/public/img/catalog/apruma-3e8b8b6161cc.webp';
const { productRetirement } = load('src/lib/mediaRetirement.ts');
const h = (c) => c.repeat(64);
const big = `https://media.dafamilialanches.com.br/catalog/uai-${h('a')}.webp`;
const small = `https://media.dafamilialanches.com.br/catalog/uai-t-${h('b')}.webp`;

// validação
eq(validThumbImage(small), small, 'midia gerenciada vale');
eq(validThumbImage('/img/uai-thumb.webp'), '/img/uai-thumb.webp', 'imagem local webp vale');
eq(validThumbImage('https://evil.example/x.webp'), undefined, 'URL arbitraria nao vale');
eq(validThumbImage(legacy), legacy, 'armazenamento legado GitHub (hash de 12) vale');
eq(validThumbImage(legacy.replace('alefe-redes-computadores','outro')), undefined, 'GitHub de outro repositorio nao vale');
eq(validThumbImage(''), undefined, 'vazio');
eq(validThumbImage(undefined), undefined, 'ausente');
eq(validThumbImage('/img/x.png'), undefined, 'so webp local');

// leitura com reserva
eq(thumbSources({ image: big }), { src: big }, 'sem miniatura = comportamento atual');
eq(thumbSources({ image: big, thumbImage: small }), { src: small, fallbackSrc: big }, 'miniatura com reserva na foto grande');
eq(thumbSources({ image: big, thumbImage: big }), { src: big }, 'miniatura igual a foto = sem reserva');
eq(thumbSources({ image: big, thumbImage: 'lixo' }), { src: big }, 'miniatura invalida ignorada');
eq(thumbSources({ image: big, thumbImage: small }, '/img/camp.webp'), { src: '/img/camp.webp', fallbackSrc: big }, 'variante de campanha tem prioridade');

// aposentadoria
eq(productRetirement('p1', big, big), [], 'sem mudanca');
eq(productRetirement('p1', big, big, small, small), [], 'miniatura mantida');
eq(productRetirement('p1', big, big, undefined, small), [], 'miniatura nova nao aposenta nada');
eq(productRetirement('p1', big, big, small, undefined), [{ key: `catalog/uai-t-${h('b')}.webp`, referenceType: 'product', referenceId: 'p1' }], 'miniatura removida e aposentada');
eq(productRetirement('p1', big, small, undefined, small).length, 1, 'foto trocada aposenta so a antiga');
eq(productRetirement('p1', big, small, undefined, small)[0].key, `catalog/uai-${h('a')}.webp`, 'chave da foto antiga');

// normalizacao no catalogo (leitura)
const catalogSrc = fs.readFileSync('src/lib/catalog.ts', 'utf8');
ok(/validThumbImage\(raw\.thumbImage/.test(catalogSrc) && /\.\.\.\(thumbImage \? \{ thumbImage \} : \{\}\)/.test(catalogSrc), 'catalog.ts le thumbImage');

// servidor: so toca no campo quando declarado e nunca deixa miniatura de foto antiga
const route = fs.readFileSync('src/app/api/admin/catalog/route.ts', 'utf8');
ok(/declaredThumb\?\{thumbImage:/.test(route), 'rota so grava thumbImage se declarado');
ok(/before\.image!==payload\.image/.test(route), 'rota descarta miniatura de foto trocada');

// cards usam CatalogThumb; pagina de produto continua com a imagem grande
const home = fs.readFileSync('src/app/HomeView.tsx', 'utf8');
ok((home.match(/<CatalogThumb /g) || []).length === 4, 'home: 4 usos de CatalogThumb');
ok(!/<CatalogImage /.test(home), 'home sem CatalogImage direto');
ok(!/CatalogThumb/.test(fs.readFileSync('src/components/product/ProductPublicPage.tsx', 'utf8')), 'pagina de produto segue com a foto grande');

// etapa 2: envio gera miniatura
const up = fs.readFileSync('src/app/api/admin/catalog-image/route.ts', 'utf8');
ok(/MAX_THUMB_BYTES = 64 \* 1024/.test(up) && /isThumb \? MAX_THUMB_BYTES : MAX_BYTES/.test(up), 'rota limita miniatura a 64 KB');
ok(/\.slice\(0, 54\)[^;]*\}-t`/.test(up), 'chave da miniatura cabe no limite de 56 caracteres do stem');
ok(/validWebpBytes\(bytes\)/.test(up), 'miniatura passa pela mesma validacao WebP');
const cli = fs.readFileSync('src/lib/catalogImageClient.ts', 'utf8');
ok(/export async function prepareCatalogThumb/.test(cli) && /CATALOG_THUMB_EDGE = 360/.test(cli) && /48 \* 1024/.test(cli), 'cliente gera miniatura de 360 px ate 48 KB');
const adm = fs.readFileSync('src/components/admin/CatalogAdmin.tsx', 'utf8');
ok(/thumbImage: thumbPath/.test(adm) && /variant", "thumb"/.test(adm), 'painel envia a miniatura junto da foto');
ok(/thumbImage: productDraft\.thumbImage\.trim\(\) \|\| null/.test(adm), 'salvar produto envia thumbImage (declarado)');
ok(/image: e\.target\.value, thumbImage: ""/.test(adm), 'trocar o caminho a mao limpa a miniatura');
// a chave da miniatura e aceita como midia gerenciada
const { managedMediaKey } = load('src/lib/mediaReference.ts');
const stem = 'a'.repeat(54) + '-t';
ok(managedMediaKey(`https://media.dafamilialanches.com.br/catalog/${stem}-${h('c')}.webp`) !== null, 'stem de 56 caracteres e valido');

// etapa 3: preenchimento retroativo
const bf = load('src/lib/catalogThumbBackfill.ts');
const prods = [
  { id: 'a', image: big },
  { id: 'b', image: big, thumbImage: small },
  { id: 'c', image: '/img/promo1.webp' },
  { id: 'd', image: 'https://evil.example/x.webp' },
  { id: 'e', image: '' },
  { id: 'f', image: '/img/foto.png' },
];
prods.push({ id: 'g', image: legacy });
eq(bf.thumbBackfillCandidates(prods).map(p => p.id), ['a', 'c', 'g'], 'so produtos sem miniatura e com foto legivel na mesma origem');
eq(bf.thumbBackfillSource(big), `/api/public/media/catalog/uai-${h('a')}.webp`, 'foto gerenciada e lida pela rota da mesma origem');
eq(bf.thumbBackfillSource('/img/promo1.webp'), '/img/promo1.webp', 'foto local e lida direto');
const r2 = fs.readFileSync('src/app/api/admin/catalog/route.ts', 'utf8');
const action = r2.slice(r2.indexOf('action==="setThumbImage"'), r2.indexOf('action==="bulkAvailability"'));
ok(/tx\.update\(ref,\{thumbImage:thumb,updatedAt:FieldValue\.serverTimestamp\(\)\}\)/.test(action), 'setThumbImage toca so em thumbImage e updatedAt');
ok(/storedImage!==expected&&optimizeLegacyCatalogImage\(storedImage\)!==expected\)\|\|current\.thumbImage/.test(action) && /THUMB_STALE/.test(action), 'setThumbImage recusa foto trocada ou miniatura ja existente, mas aceita a forma otimizada (.png -> .webp) da mesma foto');
ok(/PRODUCT_NOT_FOUND/.test(action), 'setThumbImage nao cria documento');
ok(!/\.set\(/.test(action), 'setThumbImage nunca usa set (nao cria nem sobrescreve)');
const bfui = fs.readFileSync('src/components/admin/CatalogThumbBackfill.tsx', 'utf8');
ok(bfui.indexOf('prepareCatalogThumb') < bfui.indexOf('setThumbImage') && /Nada foi gravado ainda/.test(bfui), 'prévia antes de gravar');
ok(/<CatalogThumbBackfill /.test(fs.readFileSync('src/components/admin/CatalogAdmin.tsx', 'utf8')), 'painel do Cardapio exibe o preenchimento');
ok(/error\.code === "THUMB_STALE"/.test(bfui) && /continue;/.test(bfui), 'gravacao pula quem ja tem miniatura em vez de abortar tudo');
ok(/savedIds\.current\.has\(item\.id\)/.test(bfui) && /setPreviews\(remaining\)/.test(bfui), 'apos falha so restam os nao gravados');
ok(/throw error;/.test(bfui), 'outros erros continuam interrompendo a gravacao');
console.log(`test-catalog-thumb-image: ${n} checks PASS`);
