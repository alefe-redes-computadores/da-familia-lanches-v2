'use strict';
/** Home: reserva o espaco do banner de campanha (so para quem ja viu um) para evitar salto de layout. Hermetico. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; };
const layout = fs.readFileSync('src/app/layout.tsx', 'utf8');
const provider = fs.readFileSync('src/components/layout/VisualCampaignProvider.tsx', 'utf8');
const page = fs.readFileSync('src/app/page.tsx', 'utf8');
const css = fs.readFileSync('src/app/page.module.css', 'utf8');
ok(layout.includes('dfl-campaign-banner-hint') && layout.includes('data-dfl-banner-hint'), 'layout le a lembranca local antes do primeiro desenho');
ok(/try\{[^]*catch\(e\)\{\}/.test(layout.match(/BANNER_HINT_SCRIPT=.*/)[0]), 'script protegido contra armazenamento indisponivel');
ok(provider.includes('useVisualCampaignSettled') && provider.includes('localStorage.setItem(HINT_KEY,"1")') && provider.includes('localStorage.removeItem(HINT_KEY)'), 'provedor grava e apaga a lembranca conforme a configuracao real');
ok(/if\(!settled\)return;/.test(provider), 'lembranca so muda depois de ler a configuracao real');
ok(page.includes('campaign-banner-reserve') && page.includes('catalogLoading || !campaignSettled'), 'pagina reserva enquanto carrega');
ok(/!search\.trim\(\) && activeCategory === "todos"/.test(page.slice(page.indexOf('campaign-banner-reserve') - 200, page.indexOf('campaign-banner-reserve'))), 'so reserva onde o banner apareceria');
ok(css.includes('.campaignReserve{display:none}') && css.includes('aspect-ratio:3/1'), 'reserva oculta por padrao e com proporcao 3:1 do banner');
ok(!/POST|fetch\(/.test(layout.match(/BANNER_HINT_SCRIPT=.*/)[0]), 'script sem rede');
console.log(`DFL banner reserve: ${n} contratos aprovados.`);
