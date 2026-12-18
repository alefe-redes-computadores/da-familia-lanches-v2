'use strict';
/** DV07 (desenho 21): lista de avisos por pedido, so com pedidos ja carregados. Sem rede, sem escrita. */
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'DV07b: '+l);n++;console.log('OK DV07b:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const cache=new Map();
function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);
 const out=ts.transpileModule(fs.readFileSync(abs,'utf8'),{fileName:abs,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};cache.set(abs,mod.exports);
 const req=spec=>{if(spec.startsWith('.')){const base=path.resolve(path.dirname(abs),spec);for(const e of ['.ts','/index.ts'])if(fs.existsSync(base+e))return load(base+e);}throw Error('import inesperado: '+spec+' em '+file)};
 new Function('module','exports','require',out)(mod,mod.exports,req);cache.set(abs,mod.exports);return mod.exports}
const L=load('src/lib/adminNoticeList.ts');
const now=Date.parse('2026-12-18T15:00:00-03:00');const ago=m=>new Date(now-m*60000).toISOString();
const orders=[
 {id:'a1000000AAAA0001',userName:'Ana Lima',status:'Pendente',data:ago(70)},                       // urgente (aguardando aceite >1h)
 {id:'b1000000BBBB0002',userName:'Bruno',status:'Pendente',data:ago(5)},                            // novo
 {id:'c1000000CCCC0003',userName:'Carla',status:'Em Produção',statusUpdatedAt:ago(40),data:ago(60)}, // atencao
 {id:'d1000000DDDD0004',userName:'Davi',status:'Agendado',scheduledFor:new Date(now-600000).toISOString(),data:ago(300)}, // agendado atrasado
 {id:'e1000000EEEE0005',userName:'Eva',status:'Agendado',scheduledFor:new Date(now+3600000).toISOString(),data:ago(300)}, // agendado futuro: sem aviso
 {id:'f1000000FFFF0006',userName:'Fabio',status:'Finalizado',data:ago(500)},
 {id:'g1000000GGGG0007',userName:'Gil',status:'Cancelado',data:ago(500)},
 {id:'h1000000HHHH0008',userName:'Hugo',status:'Em Produção',statusUpdatedAt:ago(10),data:ago(12)},   // em dia: sem aviso
];
const list=L.buildAdminNotices(orders,now);
ok(list.length===4,'so pedidos que pedem acao viram aviso (finalizado, cancelado, agendado futuro e em dia ficam de fora)');
ok(list.map(x=>x.kind).join()==='atrasado,agendado,atencao,novo','ordem: urgente, agendado atrasado, atencao, novo');
ok(list[0].title==='#1000AAAA'.replace('#1000AAAA','#'+'a1000000AAAA0001'.slice(-8).toUpperCase())+' · Ana Lima','titulo = codigo curto + nome do cliente');
ok(list.every(x=>x.detail&&x.when&&x.orderId&&x.tab),'cada aviso tem explicacao, tempo e destino');
ok(list.find(x=>x.kind==='agendado').tab==='agendados'&&list.find(x=>x.kind==='novo').tab==='cozinha','abre na aba certa do pedido');
ok(L.filterNotices(list,'novos').length===1&&L.filterNotices(list,'atencao').length===3&&L.filterNotices(list,'todos').length===4,'filtros: todos, pedem atencao, novos');
ok(L.buildAdminNotices([],now).length===0,'sem pedidos: lista vazia (sem aviso inventado)');
const many=Array.from({length:80},(_,i)=>({id:'x'+String(i).padStart(15,'0'),userName:'C'+i,status:'Pendente',data:ago(10+i)}));
ok(L.buildAdminNotices(many,now).length===80&&L.MAX_NOTICES===50,'lista longa e cortada na tela em 50 (com aviso de quantos existem)');
// sem leitura nem escrita
const lib=src('src/lib/adminNoticeList.ts');
ok(!/firebase|fetch\(|localStorage|setDoc|addDoc|updateDoc/.test(lib),'a lista nao le nem grava nada');
const ui=src('src/components/admin/AdminNotificationCenter.tsx');
ok(/Avisos agora/.test(ui)&&/Nenhum aviso agora\. Nenhum pedido está esperando ação\./.test(ui)&&/Nenhum aviso neste filtro\./.test(ui),'estados vazios em linguagem simples');
ok(/aria-pressed=\{noticeFilter === key\}/.test(ui)&&/role="group" aria-label="Filtrar avisos"/.test(ui),'filtros acessiveis');
ok(/onOpenOrder\?\.\(notice\.orderId, notice\.tab\)/.test(ui)&&/onClose\(\)/.test(ui.slice(ui.indexOf('notice.orderId')-120,ui.indexOf('notice.orderId')+40)),'tocar no aviso fecha a central e abre o pedido');
ok(/Quando o pedido anda, o aviso some/.test(ui),'a tela diz que nao e historico');
ok(/orders=\{ordersReady\?operationalPedidos:\[\]\}[\s\S]{0,40}onOpenOrder/.test(src('src/app/admin/page.tsx').slice(src('src/app/admin/page.tsx').indexOf('<AdminNotificationCenter'))),'painel entrega os pedidos carregados (so quando confirmados)');
const css=src('src/components/admin/AdminNotificationCenter.module.css');const tail=css.slice(css.indexOf('DV07 desenho 21'));
ok(/\.sheet \.header>button\{min-width:44px;min-height:44px\}/.test(tail)&&!/!important/.test(tail)&&/min-height:44px/.test(tail)&&/min-height:64px/.test(tail),'alvos de toque de 44 px ou mais');
ok(![...tail.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)].some(m=>Number(m[1])<12),'nenhum texto abaixo de 12 px');
console.log(`DV07b lista de avisos: ${n} contratos OK`);
