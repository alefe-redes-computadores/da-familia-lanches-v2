'use strict';
/** DC03: gestao dos links personalizados na Central de Campanhas. Sem rede, sem escrita. */
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'DC03: '+l);n++;console.log('OK DC03:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const mod={exports:{}};new Function('module','exports',ts.transpileModule(src('src/lib/commercialLinks.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);const L=mod.exports;
// datas em horario de Brasilia
ok(L.dayToStartISO('2026-12-20')==='2026-12-20T03:00:00.000Z','inicio = meia-noite de Brasilia');
ok(L.dayToEndISO('2026-12-20')==='2026-12-21T03:00:00.000Z','"ate dia 20" vale o dia 20 inteiro');
ok(L.startISOToDay(L.dayToStartISO('2026-12-20'))==='2026-12-20'&&L.endISOToDay(L.dayToEndISO('2026-12-20'))==='2026-12-20','ida e volta preserva o dia');
ok(L.dayToStartISO('')===undefined&&L.dayToEndISO('lixo')===undefined,'data vazia ou invalida = sem data');
const link={code:'a1',productId:'p',label:'x',status:'active',afterEnd:'offers',endsAt:L.dayToEndISO('2026-12-20')};
ok(L.commercialLinkState(link,Date.parse('2026-12-20T23:59:00-03:00'))==='active','ainda vale as 23:59 do ultimo dia');
ok(L.commercialLinkState(link,Date.parse('2026-12-21T00:00:00-03:00'))==='expired','encerra a meia-noite');
ok(L.slugifyLinkCode('Natal 2026 — Família!')==='natal-2026-familia','endereco amigavel sem acento ou simbolos');
// API admin
const api=src('src/app/api/admin/commercial-links/route.ts');
ok(/verifyIdToken\(bearer,\s*true\)/.test(api)&&/isAdminEmail/.test(api)&&/AUTH_REQUIRED/.test(api),'API exige administrador');
ok(/LINKS_REVISION_CONFLICT/.test(api)&&/expectedRevision/.test(api),'protege contra sobrescrever alteracao de outra pessoa');
ok(/revalidateTag\("dfl-commercial-links"/.test(api)&&/no-store/.test(api),'salvar vale no site e nao fica em cache');
ok(!/orders|products|visualCampaigns/.test(api.replace(/commercial-links/g,'')),'nao mexe em pedidos, produtos nem campanhas visuais');
// tela
const ui=src('src/components/admin/CommercialLinksAdmin.tsx');
ok(/Novo link/.test(ui)&&/Copiar link/.test(ui)&&/Compartilhar/.test(ui)&&/Ver como cliente/.test(ui)&&/Pausar/.test(ui)&&/Reativar/.test(ui)&&/Excluir/.test(ui),'criar, copiar, compartilhar, ver, pausar/reativar, excluir');
ok(/não aparecem no site/.test(ui),'avisa que os links sao privados');
ok(/useCatalog/.test(ui)&&!/price:\s*\d|preco/.test(ui.replace(/p\.price|product\.price/g,'')),'preco so e lido do catalogo');
ok(/problems\.length > 0/.test(ui)&&/disabled=\{!dirty \|\| busy \|\| problems\.length > 0\}/.test(ui),'nao salva com erro');
const dflNotice=require('fs').readFileSync('src/components/ui/DflNotice.tsx','utf8');
ok((/role="alert"/.test(ui)||ui.includes('<DflNotice'))&&(/role="status"/.test(ui)||ui.includes('<DflNotice'))&&/"alert"/.test(dflNotice)&&/"status"/.test(dflNotice),'avisos acessiveis (aviso padrão com alert/status)');
ok(/CommercialLinksAdmin/.test(src('src/app/admin/page.tsx')),'aparece na Central de Campanhas');
const css=src('src/components/admin/CommercialLinksAdmin.module.css');
ok(!/!important/.test(css)&&/min-height:44px/.test(css),'alvos de toque de 44 px');
ok(![...css.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)].some(m=>Number(m[1])<12),'nenhum texto abaixo de 12 px');
ok(/@media\(max-width:560px\)\{\.dates\{grid-template-columns:1fr\}\}/.test(css),'datas empilham no celular');
console.log(`DC03 links personalizados: ${n} contratos OK`);
