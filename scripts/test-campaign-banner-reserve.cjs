'use strict';
/** Home: reserva a altura medida do banner de campanha e do aviso operacional (so neste aparelho) para evitar salto de layout. Hermetico. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; };
const layout = fs.readFileSync('src/app/layout.tsx', 'utf8');
const page = fs.readFileSync('src/app/HomeView.tsx', 'utf8');
const css = fs.readFileSync('src/app/page.module.css', 'utf8');
const script = layout.match(/BANNER_HINT_SCRIPT='.*';/)[0];
ok(script.includes('dfl-reserve-v1') && script.includes('--dfl-banner-reserve') && script.includes('--dfl-notice-reserve'), 'layout aplica as alturas guardadas antes do primeiro desenho');
ok(/try\{[^]*catch\(e\)\{\}/.test(script), 'script protegido contra armazenamento indisponivel');
ok(!/fetch\(|XMLHttpRequest|POST/.test(script), 'script sem rede');
ok(page.includes('localStorage.setItem("dfl-reserve-v1"') && page.includes('data-dfl-campaign-banner') && page.includes('data-dfl-operational-notice'), 'pagina mede banner e aviso e guarda a altura');
ok(/if \(!catalogLoading && campaignSettled\)/.test(page) && /shopStatus\.confirmed === true/.test(page), 'so atualiza a medida depois de ler a configuracao real');
ok(page.includes('campaign-banner-reserve') && page.includes('catalogLoading || !campaignSettled'), 'reserva do banner enquanto carrega');
ok(page.includes('operational-notice-reserve') && /shopStatus\.confirmed !== true && !noticeReserveExpired && isOnline/.test(page), 'reserva do aviso enquanto o horario nao esta confirmado');
ok(css.includes('.campaignReserve,.noticeReserve{display:none}') && css.includes('var(--dfl-banner-reserve)') && css.includes('var(--dfl-notice-reserve)'), 'reservas ocultas por padrao e dimensionadas pela medida guardada');
ok(/noticeReserveExpired/.test(page)&&/setNoticeReserveExpired\(true\)/.test(page)&&/2500/.test(page), "reserva do aviso é devolvida se o horário demora a confirmar (sem buraco fixo no cardápio)");
console.log(`DFL banner reserve: ${n} contratos aprovados.`);
