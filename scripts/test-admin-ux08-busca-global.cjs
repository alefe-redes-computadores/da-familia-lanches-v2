'use strict';
/** UX08: busca global do painel — pedidos já carregados + ferramentas. Sem rede, sem leitura nova. */
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'UX08: '+l);n++;console.log('OK UX08:',l)};
const cache=new Map();
function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);
 const out=ts.transpileModule(fs.readFileSync(abs,'utf8'),{fileName:abs,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};cache.set(abs,mod.exports);
 const req=spec=>{if(spec.startsWith('.')){const base=path.resolve(path.dirname(abs),spec);for(const e of ['.ts','/index.ts'])if(fs.existsSync(base+e))return load(base+e);}throw Error('import inesperado: '+spec+' em '+file)};
 new Function('module','exports','require',out)(mod,mod.exports,req);cache.set(abs,mod.exports);return mod.exports}
const g=load('src/lib/adminGlobalSearch.ts');
const orders=[
 {id:'abc12345678ZZ01',userName:'Maria Souza',userPhone:'(34) 99911-2233',status:'Pendente',tipoEntrega:'delivery',total:48.9,endereco:'Rua das Flores 10, Alto da Colina'},
 {id:'def12345678YY02',userName:'João Pereira',userPhone:'34988887777',status:'Agendado',tipoEntrega:'pickup',total:30},
 {id:'ghi12345678XX03',userName:'Ana Lima',status:'Pronto',tipoEntrega:'pickup',total:22.5},
 {id:'jkl12345678WW04',userName:'Pedro Maria',status:'Finalizado',tipoEntrega:'delivery',total:70},
 {id:'mno12345678VV05',userName:'Carla Dias',status:'Cancelado',tipoEntrega:'pickup',total:15},
];
const ids=q=>g.searchOrders(orders,q).map(h=>h.id);
ok(ids('maria').length===2,'acha por nome (inclusive no meio do nome)');
ok(ids('MARIA souza').join()==='abc12345678ZZ01','vários termos: todos precisam combinar; ignora maiúsculas');
ok(ids('joao').join()==='def12345678YY02','acha sem acento (João → joao)');
ok(ids('99911').join()==='abc12345678ZZ01','acha por parte do telefone');
ok(ids('ZZ01').join()==='abc12345678ZZ01','acha pelo código curto do pedido');
ok(ids('alto da colina').join()==='abc12345678ZZ01','acha por endereço');
ok(ids('').length===0&&ids('a').length===0,'busca vazia ou de 1 letra não devolve nada');
ok(ids('zzzzqq').length===0,'texto sem relação não devolve falso resultado');
ok(g.searchOrders(orders,'maria',1).length===1,'respeita o limite de resultados');
const hit=g.searchOrders(orders,'ana lima')[0];
ok(hit.title==='#5678XX03 · Ana Lima','título mostra código curto e nome');
ok(/Pronto · Retirada/.test(hit.hint)&&/22,50/.test(hit.hint),'subtítulo mostra situação, retirada/entrega e valor');
const tab=s=>g.orderTabForStatus(s);
ok(tab('Pendente')==='cozinha'&&tab('Em Produção')==='cozinha'&&tab('Agendado')==='agendados'&&tab('Pronto')==='expedicao'&&tab('Saiu para Entrega')==='expedicao'&&tab('Finalizado')==='concluidos'&&tab('Cancelado')==='cancelados','cada pedido abre na aba certa');
const sw=fs.readFileSync('src/components/admin/AdminQuickSwitcher.tsx','utf8'),pg=fs.readFileSync('src/app/admin/page.tsx','utf8');
ok(sw.includes('searchOrders(orders, query)')&&sw.includes('"Pedidos encontrados"'),'seletor rápido mostra grupo "Pedidos encontrados" antes das ferramentas');
ok(sw.includes('if (entry.order) { onOpenOrder?.(entry.order.id, entry.order.tab); return; }'),'escolher um pedido abre o pedido (e só ele)');
ok(pg.includes('orders={ordersReady?operationalPedidos:[]}')&&pg.includes('setSelectedOrderId(id); }}'),'painel entrega só pedidos confirmados e abre o pedido escolhido');
ok(!/fetch\(|getDocs|onSnapshot|firestore/i.test(fs.readFileSync('src/lib/adminGlobalSearch.ts','utf8')),'nenhuma leitura nova: busca só em memória');
ok(sw.includes('role="combobox"')&&sw.includes('aria-activedescendant')&&sw.includes('role="listbox"'),'acessível: combobox, lista e opção ativa anunciadas');
console.log(`UX08 — ${n} contratos OK`);
