/**
 * R29.5 — Regressões comportamentais estruturais do Bão (BAO-T01..BAO-T08).
 * Valida catálogo representativo HML, paráfrases naturais, edições coletivas,
 * ambiguidade + esclarecimento curto, substituição silenciosa de embalagem,
 * coerência narrativa e preservação do plano/editCartId na transferência para a sacola.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, parent, isMain, opts) {
  if (req.startsWith("@/")) {
    const base = path.join(root, "src", req.slice(2));
    for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
      if (fs.existsSync(base + ext)) return origResolve.call(this, base + ext, parent, isMain, opts);
    }
  }
  return origResolve.call(this, req, parent, isMain, opts);
};
require.extensions[".ts"] = (mod, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  });
  mod._compile(outputText, filename);
};

const {
  EMPTY_BAO_PLAN,
  DIFFERENT_SANDWICHES_RE,
  SAME_SANDWICHES_RE,
  findBaoMentions,
  readBaoPlanTurn,
  quoteBaoPlan,
} = require("@/lib/baoPlan");

const PRODUCTS = [
  {
    id: "bao",
    name: "Bão",
    category: "tradicionais",
    price: 12,
    disponivel: true,
    description: "Pão, hambúrguer, salsicha, alface, milho e presunto",
    removableIngredients: [
      { id: "salsicha", label: "Salsicha" },
      { id: "alface", label: "Alface" },
      { id: "milho", label: "Milho" },
      { id: "presunto", label: "Presunto" },
    ],
  },
  {
    id: "uai",
    name: "Uai",
    category: "tradicionais",
    price: 13,
    disponivel: true,
    description: "Pão, hambúrguer, alface, milho e presunto",
    removableIngredients: [
      { id: "alface", label: "Alface" },
      { id: "milho", label: "Milho" },
      { id: "presunto", label: "Presunto" },
    ],
  },
  {
    id: "coca-200",
    name: "Coca-Cola 200ml",
    category: "bebidas",
    price: 4,
    disponivel: true,
  },
  {
    id: "coca-310",
    name: "Coca-Cola 310ml",
    category: "bebidas",
    price: 5.5,
    disponivel: true,
  },
  {
    id: "coca-310-zero",
    name: "Coca-Cola 310ml Zero",
    category: "bebidas",
    price: 5.5,
    disponivel: true,
  },
  {
    id: "coca-1l-zero",
    name: "Coca-Cola 1L Zero",
    category: "bebidas",
    price: 9,
    disponivel: true,
  },
  {
    id: "coca-2l-zero",
    name: "Coca-Cola 2L Zero",
    category: "bebidas",
    price: 13,
    disponivel: true,
  },
  {
    id: "kuat-2l",
    name: "Kuat Guaraná 2L",
    category: "bebidas",
    price: 10,
    disponivel: true,
  },
];

const ADDONS = () => [{ id: "bacon", name: "Bacon", price: 2.99, disponivel: true }];

// BAO-T01: Paráfrases naturais J1 não viram produto desconhecido nem plano parcial só com bebida
{
  const p1 = "Monta pra mim e pra minha esposa: um lanche pra cada, cada um de um tipo, e uma Coca sem açúcar de um litro";
  const p2 = "Pra duas pessoas aqui em casa, monta dois lanches que não sejam iguais e junto uma Coca Zero garrafa de 1 litro";
  assert.ok(DIFFERENT_SANDWICHES_RE.test(p1), "J1 paráfrase 1 deve reconhecer lanches diferentes");
  assert.ok(DIFFERENT_SANDWICHES_RE.test(p2), "J1 paráfrase 2 deve reconhecer lanches diferentes");
  const t1 = readBaoPlanTurn(EMPTY_BAO_PLAN, p1, PRODUCTS);
  const t2 = readBaoPlanTurn(EMPTY_BAO_PLAN, p2, PRODUCTS);
  assert.equal(t1.plan.lines.length, 0, "J1 paráfrase 1 delega ao montador de grupo sem plano parcial só bebida");
  assert.equal(t2.plan.lines.length, 0, "J1 paráfrase 2 delega ao montador de grupo sem plano parcial só bebida");
  assert.equal(t1.ambiguous, undefined, "palavra 'tipo' não pode gerar ambiguidade/produto desconhecido");
  assert.equal(t2.ambiguous, undefined, "palavra 'garrafa' não pode gerar ambiguidade/produto desconhecido");

  const m1 = findBaoMentions(PRODUCTS, p1).filter((m) => !m.unavailableSize && m.candidates.length === 1);
  assert.equal(m1[0]?.candidates[0]?.id, "coca-1l-zero", "Coca sem açúcar de um litro -> Coca-Cola 1L Zero");
  const m2 = findBaoMentions(PRODUCTS, p2).filter((m) => !m.unavailableSize && m.candidates.length === 1);
  assert.equal(m2[0]?.candidates[0]?.id, "coca-1l-zero", "Coca Zero garrafa de 1 litro -> Coca-Cola 1L Zero");
}

// BAO-T01 (J4 paráfrase): "o mesmo lanche duas vezes, nenhum dos dois com presunto, acompanhado de duas garrafas de Coca Zero de um litro"
{
  const j4p = "Quero o mesmo lanche duas vezes, nenhum dos dois com presunto, acompanhado de duas garrafas de Coca Zero de um litro";
  assert.ok(SAME_SANDWICHES_RE.test(j4p), "J4 paráfrase deve reconhecer dois lanches iguais");
  const turn = readBaoPlanTurn(EMPTY_BAO_PLAN, j4p, PRODUCTS);
  assert.equal(turn.ambiguous?.said, "lanche", "deve perguntar qual lanche sem tratar 'garrafas' como produto");
  assert.equal(turn.ambiguous?.quantity, 2, "quantidade 2 preservada na pergunta");
  assert.match(turn.ambiguous?.note ?? "", /sem presunto/i, "exclusão 'nenhum dos dois com presunto' preservada");
  const drinkLine = turn.plan.lines.find((l) => l.productId === "coca-1l-zero");
  assert.ok(drinkLine && drinkLine.quantity === 2, "2× Coca-Cola 1L Zero preservadas no plano durante a pergunta");

  // Resposta "Bão" completa o plano integralmente (2× Bão sem presunto + 2× Coca-Cola 1L Zero = R$ 42,00)
  const done = readBaoPlanTurn(turn.plan, "Bão", PRODUCTS);
  const q = quoteBaoPlan(done.plan, PRODUCTS, ADDONS);
  assert.equal(q.subtotal, 42, "J4 paráfrase total = R$ 42,00");
  assert.equal(q.rows.find((r) => r.product.id === "bao")?.quantity, 2);
  assert.ok(q.rows.find((r) => r.product.id === "bao")?.removable.includes("presunto"));
  assert.equal(q.rows.find((r) => r.product.id === "coca-1l-zero")?.quantity, 2);
}

// BAO-T03 (J2 coletiva): "Nos dois tira a alface"
{
  const base = {
    ...EMPTY_BAO_PLAN,
    lines: [
      { productId: "bao", quantity: 1, without: [] },
      { productId: "uai", quantity: 1, without: [] },
      { productId: "coca-1l-zero", quantity: 1, without: [] },
    ],
  };
  const turn = readBaoPlanTurn(base, "Nos dois tira a alface", PRODUCTS);
  assert.equal(turn.unhandled, undefined, "edição coletiva não pode virar unhandled");
  const q = quoteBaoPlan(turn.plan, PRODUCTS, ADDONS);
  assert.ok(q.rows.find((r) => r.product.id === "bao")?.removable.includes("alface"), "Bão sem alface");
  assert.ok(q.rows.find((r) => r.product.id === "uai")?.removable.includes("alface"), "Uai sem alface");
  assert.equal(q.rows.find((r) => r.product.id === "coca-1l-zero")?.quantity, 1, "Coca Zero 1L preservada");
}

// BAO-T05 / BAO-T06 (J3 ambiguidade + esclarecimento curto)
{
  const base = {
    ...EMPTY_BAO_PLAN,
    lines: [
      { productId: "bao", quantity: 1, without: [] },
      { productId: "uai", quantity: 1, without: [] },
      { productId: "coca-1l-zero", quantity: 1, without: [] },
    ],
  };
  const ambig = readBaoPlanTurn(base, "Tira o milho dele", PRODUCTS);
  assert.ok(ambig.plan.pendingUnit, "referência ambígua deve gravar pendingUnit");
  assert.equal(ambig.plan.pendingUnit.action, "remove");
  assert.deepEqual(ambig.plan.pendingUnit.terms, ["milho"]);
  assert.equal(ambig.changed.length, 0, "não altera nenhum lanche antes do esclarecimento");

  const resolved = readBaoPlanTurn(ambig.plan, "Do segundo lanche", PRODUCTS);
  assert.equal(resolved.plan.pendingUnit, undefined, "pendingUnit limpo após esclarecimento");
  const q = quoteBaoPlan(resolved.plan, PRODUCTS, ADDONS);
  assert.deepEqual(q.rows.find((r) => r.product.id === "bao")?.without ?? [], [], "1º lanche (Bão) intacto");
  assert.ok(q.rows.find((r) => r.product.id === "uai")?.removable.includes("milho"), "2º lanche (Uai) sem milho");
  assert.equal(q.rows.find((r) => r.product.id === "coca-1l-zero")?.quantity, 1, "Coca Zero 1L intacta");
}

// BAO-T07 (Sentinela "2 guaraná lata" — sem substituição silenciosa) & preservação "duas coca lata"
{
  const guarana = readBaoPlanTurn(EMPTY_BAO_PLAN, "2 guaraná lata", PRODUCTS);
  assert.equal(guarana.plan.lines.length, 0, "não pode inserir Kuat 2L silenciosamente");
  assert.equal(guarana.ambiguous?.unavailableSize, "lata", "deve sinalizar embalagem 'lata' indisponível");
  assert.equal(guarana.ambiguous?.quantity, 2);
  assert.deepEqual(guarana.ambiguous?.options, ["kuat-2l"], "oferece alternativa real do catálogo");

  const cocaLata = readBaoPlanTurn(EMPTY_BAO_PLAN, "duas coca lata", PRODUCTS);
  assert.equal(cocaLata.ambiguous, undefined);
  assert.equal(cocaLata.plan.lines.length, 1);
  assert.equal(cocaLata.plan.lines[0].productId, "coca-310");
  assert.equal(cocaLata.plan.lines[0].quantity, 2);
}

// J5 preservado: Coca sem açúcar 200ml não substitui por comum
{
  const j5 = readBaoPlanTurn(EMPTY_BAO_PLAN, "Quero uma Coca sem açúcar de 200ml", PRODUCTS);
  assert.equal(j5.plan.lines.length, 0);
  assert.ok(j5.ambiguous?.options?.length >= 2);
  assert.ok(j5.ambiguous.options.every((id) => id.includes("zero")), "J5 oferece SOMENTE opções Zero");
}

// Contratos estáticos de transferência atômica / sem duplicação / narrativa coerente (BAO-T02, T04, T08)
{
  const sources = fs.readFileSync(path.join(root, "src/components/layout/bao-chat/useBaoSources.ts"), "utf8");
  assert.match(sources, /priorPlan/, "useBaoSources deve preservar plan no turno kind:'bag'");

  const turn = fs.readFileSync(path.join(root, "src/components/layout/bao-chat/BaoTurn.tsx"), "utf8");
  assert.match(turn, /planIsActive/, "BaoTurn deve manter o último cartão de plano ativo após turnos bag");

  const planCard = fs.readFileSync(path.join(root, "src/components/layout/DFLAssistPlan.tsx"), "utf8");
  assert.match(planCard, /editCartId/, "BaoPlanCard deve passar editCartId ao editar item já presente na sacola");

  const useBaoAsk = fs.readFileSync(path.join(root, "src/components/layout/bao-chat/useBaoAsk.ts"), "utf8");
  assert.match(useBaoAsk, /note:\s*undefined/, "useBaoAsk deve limpar note stale ao promover ask -> plan");
}

console.log("PASS: test-site-r29-5-bao-closure (BAO-T01..BAO-T08)");
