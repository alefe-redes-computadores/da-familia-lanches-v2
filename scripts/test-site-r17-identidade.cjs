'use strict';
// R17: uma identidade só (cliente, Admin e instalado) e homologação separada dos arquivos oficiais.
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');
// Cada ambiente num processo próprio: o módulo lê a variável uma vez, como no build.
const load = (flag) => JSON.parse(require('node:child_process').execFileSync(process.execPath, ['-e', "const m=require('./scripts/lib/ts-module-loader.cjs').loadTs('src/lib/appIdentity.ts');process.stdout.write(JSON.stringify({APP_IDENTITY:m.APP_IDENTITY,IOS_STARTUP_IMAGES:m.IOS_STARTUP_IMAGES}))"], { env: { ...process.env, NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION: flag }, encoding: 'utf8' }));

const prod = load('');
const prodUrls = [prod.APP_IDENTITY.manifest, prod.APP_IDENTITY.icon192, prod.APP_IDENTITY.icon512, prod.APP_IDENTITY.apple, prod.APP_IDENTITY.adminApple, ...prod.APP_IDENTITY.adminIcons.map((i) => i.src), ...prod.IOS_STARTUP_IMAGES.map((i) => i.url)];
for (const url of prodUrls) assert.ok(!/hml/i.test(url), `produção sem HML: ${url}`);
assert.ok(!/hml/i.test(prod.APP_IDENTITY.title + prod.APP_IDENTITY.adminName));
assert.ok(!/hml/i.test(read('public/manifest.json')));
for (const url of prodUrls) assert.ok(fs.existsSync('public' + url.split('?')[0]), `arquivo publicado: ${url}`);

const hml = load('1');
const hmlUrls = [hml.APP_IDENTITY.icon192, hml.APP_IDENTITY.icon512, hml.APP_IDENTITY.apple, hml.APP_IDENTITY.adminApple, ...hml.APP_IDENTITY.adminIcons.map((i) => i.src)];
for (const url of hmlUrls) { assert.match(url, /^\/hml\//); assert.ok(fs.existsSync('public' + url.split('?')[0]), url); }
assert.match(hml.APP_IDENTITY.title, /HML/);
const manifest = JSON.parse(read('public/' + hml.APP_IDENTITY.manifest.slice(1).split('?')[0]));
assert.match(manifest.name, /HML/);
for (const i of manifest.icons) assert.ok(i.src.startsWith('/hml/') && fs.existsSync('public' + i.src.split('?')[0]), i.src);

// Dentro do app: o símbolo oficial, nunca "DFL" digitado nem a arte antiga como imagem de fundo.
assert.doesNotMatch(read('src/components/layout/Footer.tsx'), />DFL<\/i>/);
assert.match(read('src/components/layout/Footer.tsx'), /<BrandMark \/>/);
assert.doesNotMatch(read('src/components/ui/CartModal.tsx'), />DFL<\/span>/);
assert.doesNotMatch(read('src/app/admin/admin.module.css'), /url\('\/admin-icon/);
// Sem emoji no lugar de ícone e sem código interno em título de tela.
for (const f of ['src/components/home/CustomerExperiencePrompt.tsx', 'src/components/ui/TermsModal.tsx', 'src/components/admin/OperationHealthAdmin.tsx', 'src/components/admin/ComboUnitV3AcceptancePanel.tsx', 'src/components/admin/ComboUnitServerQuotePanel.tsx', 'src/components/admin/ComboUnitPremiumLabAdmin.tsx', 'src/components/ui/ComboUnitBatchConfiguratorDraft.tsx'])
  assert.doesNotMatch(read(f), /[\u{1F300}-\u{1FAFF}✓✦]|DFL LAB|DFL lab|R24\d ·/u, f);
console.log('OK: identidade unificada (R17)');
