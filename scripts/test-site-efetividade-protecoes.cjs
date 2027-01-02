#!/usr/bin/env node
// Q10: cada reincidência já reprovada é plantada de propósito numa cópia do código; a proteção correspondente
// TEM de reprovar. Proteção que continua verde com o defeito dentro não protege nada.
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const ROOT = path.resolve(__dirname, "..");

const CASES = [
  { name: "cupom 'futuro' de teste vence em dias e passa a valer", file: "src/lib/hmlSeed/policy.ts",
    from: "FUTURE_COUPON_DAYS = 365", to: "FUTURE_COUPON_DAYS = 7", test: "scripts/test-hml-seed-gate.cjs" },
  { name: "servidor aceita cupom antes da validade", file: "src/lib/couponPolicy.ts",
    from: "rules.startsAt && rules.startsAt > now", to: "false && rules.startsAt", test: "scripts/test-site-cupom-bao-autoridade.cjs" },
  { name: "escolher Pix volta a ser informação faltando", file: "src/lib/pixMoment.ts",
    from: 'order?.pixMoment === "antecipado" ? "antecipado" : "entrega"', to: 'order?.pixMoment as PixMoment ?? null', test: "scripts/test-site-pix-momento.cjs" },
  { name: "Pix antecipado volta a sair sem confirmação", file: "src/lib/preparationGaps.ts",
    from: 'blocked.push(PIX_UNCONFIRMED)', to: 'void 0', test: "scripts/test-site-pix-momento.cjs" },
  { name: "Bão volta a tratar a sacola como item do cardápio", file: "src/lib/baoBag.ts",
    from: "const said = plainSpeech(text);", to: "const said = \"\";", test: "scripts/test-site-bao-sacola-multi.cjs" },
  { name: "Bão volta a perder a segunda pergunta", file: "src/lib/baoMultiIntent.ts",
    from: "aceit[a-z]+|", to: "", test: "scripts/test-site-bao-sacola-multi.cjs" },
  // Nome montado em partes: citado por inteiro aqui, contaria como "teste que cita a rota".
  { name: "resposta perdida volta a virar falha sem conferir o servidor", file: "src/lib/adminOrderRequest.ts",
    from: "if (saved === input.expected)", to: "if (false)", test: "scripts/test-site-admin-confirmacao-etapa.cjs" },
  { name: "relatório volta a culpar o Entregas pelo resumo do Site", file: "src/lib/baoDomains.ts",
    from: "O resumo da loja ainda não foi montado.", to: "Os dados do Entregas não chegaram.", test: "scripts/test-site-relatorios-acertos.cjs" },
  { name: "\"Tudo\" volta a cortar o histórico do Entregas", file: "src/app/api/admin/reports/entregas/route.ts",
    from: "all ? { all: true, to }", to: "all ? { from: to, to }", test: "scripts/test-site-relatorios-acertos.cjs" },
  { name: "tela nova sem nenhum teste", file: ["src/app/api", "sem" + "-protecao", "route.ts"].join("/"),
    create: "export async function GET(){return new Response('ok')}\n", test: "scripts/test-site-governanca-qualidade.cjs" },
  { name: "ação contextual volta a ser botão solto", file: "src/components/layout/OrderCard.tsx",
    from: "Perguntar ao cliente</DflContextAction>", to: "Perguntar ao cliente</button>", test: "scripts/test-site-design-acoes.cjs" },
  { name: "tela ganha botão fora do sistema", file: "src/components/layout/OrderCard.tsx",
    from: "Perguntar ao cliente</DflContextAction>", to: "Perguntar ao cliente</DflContextAction><button>x</button><button>y</button><button>z</button>", test: "scripts/test-site-design-acoes.cjs" },
  { name: "avisar o Pix volta a tirar o cliente do pedido", file: "src/components/ui/PixAdvance.tsx",
    from: "if (ok) setTold(true);", to: "if (proofUrl) window.location.assign(proofUrl);\n    if (ok) setTold(true);", test: "scripts/test-site-pix-continuidade.cjs" },
  { name: "cliente deixa de ser avisado do agendado atrasado", file: "src/lib/publicOrderProjection.ts",
    from: 'return isLateSchedule(scheduledFor)?"scheduled_late":', to: "return ", test: "scripts/test-site-r19-convergencia-muse.cjs" },
  { name: "aviso da página inicial volta a ficar parado", file: "src/app/HomeView.tsx",
    from: "void refreshGuestOrder(order)", to: "void Promise.resolve(order)", test: "scripts/test-site-r19-convergencia-muse.cjs" },
  { name: "agendamento vencido deixa de ser barrado", file: "src/lib/scheduledOrderFocus.ts",
    from: "now >= scheduleDeadline(stamp)", to: "false", test: "scripts/test-site-troco-agendamento.cjs" },
  { name: "troco volta a ler 100.50 como dez mil", file: "src/lib/money.ts",
    from: "?? /^(\\d+)\\.(\\d{1,2})$/.exec(text);", to: ";", test: "scripts/test-site-troco-agendamento.cjs" },
  { name: "Bão volta a ignorar quem desiste do combo", file: "src/lib/baoConversation.ts",
    from: "const noCombo = DROP_COMBO.test(said);", to: "const noCombo = false;", test: "scripts/test-site-bao-correcoes-sucessivas.cjs" },
  { name: "falha transitória de aviso volta a ficar sem recuperação", file: "src/lib/integration/server/relay.ts",
    from: "if (outcome.sent > 0) recoverDueOutboxLater();", to: "", test: "scripts/test-site-fila-recuperacao.cjs" },
  { name: "Bão volta a largar o resto da frase ao corrigir pessoas", file: "src/lib/baoConversation.ts",
    from: "if (corrected !== null && !alsoSays)", to: "if (corrected !== null)", test: "scripts/test-site-bao-correcoes-sucessivas.cjs" },
  { name: "nova tentativa confirmada volta a mandar pedir outra", file: "src/lib/deliveryTracking.ts",
    from: "if(asked) return", to: "if(false) return", test: "scripts/test-site-r19-convergencia-muse.cjs" },
  { name: "teste retirado da execução automática", file: "scripts/test-site-solto.cjs",
    create: "process.exit(0)\n", test: "scripts/test-site-governanca-qualidade.cjs" },
];

const copy = fs.mkdtempSync(path.join(os.tmpdir(), "dfl-efetividade-"));
fs.cpSync(ROOT, copy, { recursive: true, filter: (source) => !/[\\/](node_modules|\.next|\.git|platform-browser-evidence)$/.test(source) });
fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(copy, "node_modules"), "dir");
const run = (test) => spawnSync(process.execPath, [test], { cwd: copy, timeout: 120000, encoding: "utf8" }).status;

const weak = [];
try {
  for (const item of CASES) {
    const target = path.join(copy, item.file);
    assert.equal(run(item.test), 0, `${item.test} precisa passar sem defeito plantado`);
    const original = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    if (item.create) { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, item.create); }
    else {
      // Se o trecho mudou, o caso precisa ser atualizado junto: nunca é pulado em silêncio.
      assert.ok(original?.includes(item.from), `caso desatualizado (${item.name}): trecho não está em ${item.file}`);
      fs.writeFileSync(target, original.replace(item.from, item.to));
    }
    if (run(item.test) === 0) weak.push(`${item.name} → ${item.test} continuou verde`);
    else console.log("DETECTOU", item.name);
    if (original === null) fs.rmSync(target); else fs.writeFileSync(target, original);
  }
} finally { fs.rmSync(copy, { recursive: true, force: true }); }
assert.deepEqual(weak, [], "proteções que não detectam o defeito");
// Uma esteira com chave repetida é recusada inteira pelo GitHub e nenhuma proteção dela roda: conferido aqui, fora dela.
const workflows = ".github/workflows";
for (const name of fs.readdirSync(workflows)) {
  const steps = fs.readFileSync(`${workflows}/${name}`, "utf8").split(/^\s*- (?=name:|uses:|run:)/m).slice(1);
  for (const step of steps) assert.ok((step.match(/^(?: {8})?run:/gm) ?? []).length <= 1, `${name}: passo com dois "run:"\n${step.slice(0, 200)}`);
}
console.log(`OK efetividade: ${CASES.length} defeitos plantados, ${CASES.length} detectados`);
