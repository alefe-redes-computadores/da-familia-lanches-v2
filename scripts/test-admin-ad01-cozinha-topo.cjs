// AD01/AD02: topo da Cozinha sem mensagens duplicadas; lembretes só aparecem quando relevantes.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const page = fs.readFileSync("src/app/admin/page.tsx", "utf8");
const rem = fs.readFileSync("src/components/admin/ScheduledReminderSettings.tsx", "utf8");
let n = 0; const ok = (v, l) => { assert.ok(v, "AD01 " + l); n++; console.log("OK:", l); };
ok(!page.includes("`Loja ${storeState.label.toLowerCase()} · ${storeState.detail}`"), "estado da loja não se repete dentro do resumo");
const pulse = fs.readFileSync("src/components/admin/OrderPulse.tsx", "utf8");
// 22/12: o topo da fila virou um único controle (OrderPulse) que substitui hero, indicadores e filtro de etapa.
ok(page.includes("calm={storeState.detail}") && pulse.includes("Fila zerada · {calm}"), "resumo mostra só quando a loja abre");
ok(pulse.includes("aria-pressed={active === key}") && !page.includes("stageFocusBar"), "etapa num só controle, sem filtro duplicado");
ok(!page.includes("Fila limpa. Novos pedidos aparecem aqui em tempo real."), "texto de fila vazia não se repete");
ok(page.includes("{queueContext.detail && <p>{queueContext.detail}</p>}"), "linha vazia não ocupa espaço");
ok(page.includes("Cozinha zerada."), "tela vazia da cozinha preservada");
ok(page.includes("alwaysShow={tab === \"agendados\"}"), "lembretes sempre visíveis na aba Agendados");
ok(rem.includes("if (pending === 0 && !alwaysShow) return null;"), "lembretes escondidos quando não há agendamento");
ok(rem.indexOf("dueScheduledReminder(order, nowMs, settings)") < rem.indexOf("if (pending === 0 && !alwaysShow) return null;"), "avisos continuam funcionando mesmo com o painel escondido");
ok(rem.includes("quietDay === today()") && rem.includes("Silenciar até amanhã"), "lembretes podem ser silenciados só por hoje");
for (const t of ["Novos", "Preparo", "Prontos", "Em rota"]) ok(pulse.includes(`"${t}"`), "contador " + t);
ok(page.includes('className={styles.mobileBell}') && page.includes('className={styles.mobileStore}'), "sino e estado da loja no cabeçalho");
console.log("AD01 OK", n);
