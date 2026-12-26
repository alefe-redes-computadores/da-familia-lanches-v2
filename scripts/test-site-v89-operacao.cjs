"use strict";
const fs=require('node:fs'), assert=require('node:assert/strict'),vm=require('node:vm'),ts=require('typescript');
const src=fs.readFileSync('src/lib/adminOrderStageFocus.ts','utf8');
const transpiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
assert.equal(transpiled.diagnostics?.filter(x=>x.category===1).length,0);
const context={exports:{}};vm.runInNewContext(transpiled.outputText,context);
const {orderMatchesStageFocus:matches,stageFocusForTab:select}=context.exports;
assert.equal(select('pendentes','cozinha'),'pendentes');assert.equal(select('prontos','cozinha'),'all');
assert.equal(select('producao','expedicao'),'all');assert.equal(select('rota','expedicao'),'rota');
assert.equal(select('prontos','cancelados'),'all');
for(const [focus,status,expected] of [['pendentes','Pendente',true],['pendentes','Em Produção',false],['producao','Em Produção',true],['prontos','Pronto',true],['rota','Saiu para Entrega',true],['rota','Pendente',false],['all','Cancelado',true],['all','Agendado',true]]) assert.equal(matches(focus,status),expected,focus+' '+status);
const page=fs.readFileSync('src/app/admin/page.tsx','utf8');const css=fs.readFileSync('src/app/admin/admin.module.css','utf8');
for(const marker of ['orderMatchesStageFocus(visibleStageFocus, status)','stageFocusForTab(stageFocus, tab)','<OrderPulse','setStageFocus("all")']) assert.ok(page.includes(marker),marker);
// 22/12: o filtro de etapa passou a ser o próprio bloco de contagens (um controle, não dois).
const pulse=fs.readFileSync('src/components/admin/OrderPulse.tsx','utf8'),pulseCss=fs.readFileSync('src/components/admin/OrderPulse.module.css','utf8');
assert.ok(pulse.includes('aria-pressed={active === key}')&&pulse.includes('active === key ? "all" : key'),'etapa alterna e limpa no mesmo controle');
assert.ok(pulseCss.includes('.stages button[aria-pressed="true"]'));
assert.ok(!src.includes('firebase')&&!src.includes('onSnapshot'),'Sem backend e sem novos listeners');
console.log('V89 ADMIN ETAPAS — 20 contratos OK');
