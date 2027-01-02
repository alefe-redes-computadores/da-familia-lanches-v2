import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {attentionOrderIds}=require('./lib/ts-module-loader.cjs').loadTs('src/lib/adminNoticeList.ts');
const now=Date.parse('2026-12-30T18:00:00Z'), iso=delta=>new Date(now+delta*60000).toISOString();
const scheduled=[{id:'late',status:'Agendado',scheduledFor:iso(-10),createdAt:iso(-60)},{id:'future',status:'Agendado',scheduledFor:iso(60),createdAt:iso(-60)},{id:'done',status:'Finalizado',createdAt:iso(-60)},{id:'cancelled',status:'Cancelado',createdAt:iso(-60)}];
assert.deepEqual([...attentionOrderIds(scheduled,now)],['late']);
const read=p=>fs.readFileSync(p,'utf8');
const admin=read('src/app/admin/page.tsx'),css=read('src/app/admin/admin.module.css'),feedback=read('src/components/home/CustomerExperiencePrompt.tsx');
// DFL R5 R4: validar o comportamento e as dependencias, nao a quantidade literal de filtros.
const filterStart=admin.indexOf('  const filtered = useMemo(() => {');
const filterEnd=admin.indexOf('  const queueDensity =',filterStart);
const filteredMemo=filterStart>=0&&filterEnd>filterStart?admin.slice(filterStart,filterEnd):'';
const filterDeps=(filteredMemo.match(/},\s*\[([^\]]+)\]\);/)?.[1]||'').split(',').map(s=>s.trim()).filter(Boolean);
const tests=[
 ['Admin desacopla digitacao de busca pesada',admin.includes('useDeferredValue')&&admin.includes('normalizeSearch(deferredSearch)')],
 ['Admin usa filtro diferido sem alterar busca historica',
   admin.includes('searchHistoryIdentifier(term),550') &&
   filteredMemo.includes('normalizeSearch(deferredSearch)') &&
   filteredMemo.includes('adminOrderSearchText(pedido).includes(term)') &&
   filteredMemo.includes('.sort(compareOperationalOrders)') &&
   ['operationalPedidos','deferredSearch','tab','serviceFilter','attentionOnly','now'].every(dep=>filterDeps.includes(dep))],
 ['relogio operacional pausa no segundo plano',admin.includes('if (document.visibilityState === "visible") setNow(Date.now())')],
 ['relogio atualiza na volta ao PWA e limpa listener',admin.includes('visibilitychange", updateClock')&&admin.includes('removeEventListener("visibilitychange", updateClock)')],
 ['prioridade operacional encontra mais antigo em alerta',admin.includes('sort((a, b) => (orderAgeMinutes(b, now) ?? 0) - (orderAgeMinutes(a, now) ?? 0))')],
 ['atencao inclui agendado vencido e exclui futuro/concluidos/cancelados',admin.includes('attentionOrderIds(operationalPedidos, now).size')&&filteredMemo.includes('attentionOrderIds([pedido], now).size')&&admin.includes('"Pendente", "Agendado", "Em Produção", "Pronto", "Saiu para Entrega"')],
 ['notificacao mobile acessivel e informa contagem',admin.includes('counts.attention} pedidos precisam de atenção')],
 ['acoes mobile mantem toque confortavel',/\.primaryNav button \{[^}]*height: 4[4-9]px/.test(css)],
 ['feedback bloqueia disparo em duplicidade',feedback.includes('submitting.current = true')&&feedback.includes('if (!id || submitting.current) return')],
 ['feedback possui limite de espera e abort controlado',feedback.includes('new AbortController()')&&feedback.includes('9000')],
 ['feedback nao marca sucesso em falha HTTP',feedback.indexOf('if (!response.ok) throw')<feedback.indexOf('markExperienceAnswered(id)')],
 ['feedback conserva estado e possibilidade de reenviar',feedback.includes('setError("Não foi possível enviar agora.')&&feedback.includes('submitting.current = false')],
 ['API e contrato de satisfacao anteriores preservados',feedback.includes('/api/experience-feedback')&&feedback.includes('experienceVersion: "v56.2"')&&feedback.includes('customerMode: "guest"')],
 ['R1 protegendo painel de Gestao',admin.includes('AdminSectionBoundary section="Saúde e relatórios"')],
 ['R3 mantem filtros e inspecao',admin.includes('className={styles.filterSummary}')&&admin.includes('data-admin-inspector-close="true"')],
 ['R9 preserva exibicao apenas de categorias ativas',read('src/app/HomeView.tsx').includes('activeCategories: categories') && read('src/app/HomeView.tsx').includes('new Set(categories.map((category) => category.id))')],
 ['impressao automatica permanece desligada',read('src/lib/printOrder.ts').includes('buildThermalReceipt')||read('src/lib/thermalReceipt.ts').includes('window.print();')],
];
for(const [name,pass] of tests){assert.ok(pass,'R10: '+name);console.log('✓',name)}
console.log('DFL SITE V85.1 R10 — 17 CONTRATOS APROVADOS');
