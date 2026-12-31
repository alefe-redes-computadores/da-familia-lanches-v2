/**
 * R29.6 — Integridade comercial terminal do Bão:
 * - BAO-T01: volume anteposto ("um litro de Coca sem açúcar", "2 garrafas de 1l de Coca Zero")
 *   e proibição de omissão silenciosa de bebida em useBaoAsk.
 * - BAO-T05: hidratação integral de adicionais resolvidos (`addonIds`) de BaoPlanCard -> ProductDetailsModal
 *   testando Bacon (+R$ 2,99) e outro adicional real (Ovo +R$ 2,00).
 * - J5: aviso explícito de indisponibilidade (`unavailableSize: "200ml"`) sem substituição por Coca comum.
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
    removableIngredients: [
      { id: "salsicha", label: "Salsicha" },
      { id: "milho", label: "Milho" },
    ],
  },
  {
    id: "uai",
    name: "Uai",
    category: "tradicionais",
    price: 13,
    disponivel: true,
    removableIngredients: [
      { id: "salsicha", label: "Salsicha" },
      { id: "milho", label: "Milho" },
    ],
  },
  { id: "coca-200", name: "Coca-Cola 200ml", category: "bebidas", price: 4, disponivel: true },
  { id: "coca-310-zero", name: "Coca-Cola 310ml Zero", category: "bebidas", price: 5.5, disponivel: true },
  { id: "coca-1l-zero", name: "Coca-Cola 1L Zero", category: "bebidas", price: 9, disponivel: true },
  { id: "coca-2l-zero", name: "Coca-Cola 2L Zero", category: "bebidas", price: 13, disponivel: true },
];

const ADDONS = () => [
  { id: "bacon", name: "Bacon", price: 2.99, disponivel: true },
  { id: "ovo", name: "Ovo", price: 2.0, disponivel: true },
];

// BAO-T01: 4 redações de volume + frase exata do Muse + quantidade antes do volume
{
  const forms = [
    "Coca sem açúcar de um litro",
    "um litro de Coca sem açúcar",
    "Coca Zero 1L",
    "uma garrafa de um litro de Coca Zero",
    "Eu e meu irmão vamos dividir: um sanduíche pra cada um, sabores distintos, mais um litro de Coca sem açúcar",
  ];
  for (const phrase of forms) {
    const mentions = findBaoMentions(PRODUCTS, phrase);
    assert.equal(mentions.length, 1, `deve achar exatamente 1 bebida em: ${phrase}`);
    assert.equal(mentions[0].candidates.length, 1, `candidato único em: ${phrase}`);
    assert.equal(mentions[0].candidates[0].id, "coca-1l-zero", `deve resolver Coca-Cola 1L Zero em: ${phrase}`);
    assert.equal(mentions[0].unavailableSize, undefined, `sem unavailableSize em: ${phrase}`);
  }
  const musePhrase = forms[forms.length - 1];
  assert.ok(DIFFERENT_SANDWICHES_RE.test(musePhrase), "sabores distintos deve acionar lanches diferentes");

  const twoAnteposed = findBaoMentions(PRODUCTS, "2 garrafas de 1l de Coca Zero");
  assert.equal(twoAnteposed[0]?.candidates[0]?.id, "coca-1l-zero");
  assert.equal(twoAnteposed[0]?.quantity, 2, "quantidade 2 preservada com volume anteposto");
}

// BAO-T05: adicional resolvido no catálogo (Bacon + Ovo) não se perde entre BaoPlanCard e ProductDetailsModal
{
  const base = {
    ...EMPTY_BAO_PLAN,
    lines: [
      { productId: "bao", quantity: 1, without: [] },
      { productId: "uai", quantity: 1, without: [] },
      { productId: "coca-1l-zero", quantity: 1, without: [] },
    ],
  };
  const editedBacon = readBaoPlanTurn(
    base,
    "Na verdade deixa assim: o primeiro lanche sem salsicha; o segundo sem milho e põe bacon nele, e mantém a Coca Zero de 1 litro",
    PRODUCTS,
  );
  const qBacon = quoteBaoPlan(editedBacon.plan, PRODUCTS, ADDONS);
  assert.equal(qBacon.subtotal, 36.99, "Bão sem salsicha (12) + Uai sem milho + bacon (15,99) + Coca Zero 1L (9) = 36,99");
  const uaiBacon = qBacon.rows.find((r) => r.product.id === "uai");
  assert.deepEqual(uaiBacon.addons.map((a) => a.id), ["bacon"], "Bacon resolvido em row.addons");

  const editedOvo = readBaoPlanTurn(
    base,
    "o primeiro lanche sem salsicha; o segundo sem milho e põe ovo nele, e mantém a Coca Zero de 1 litro",
    PRODUCTS,
  );
  const qOvo = quoteBaoPlan(editedOvo.plan, PRODUCTS, ADDONS);
  assert.equal(qOvo.subtotal, 36, "Bão (12) + Uai + ovo (15) + Coca Zero 1L (9) = 36,00");
  assert.deepEqual(qOvo.rows.find((r) => r.product.id === "uai").addons.map((a) => a.id), ["ovo"], "Ovo resolvido em row.addons");

  const planCardSrc = fs.readFileSync(path.join(root, "src/components/layout/DFLAssistPlan.tsx"), "utf8");
  assert.match(planCardSrc, /addonIds:\s*row\.addons\.map\(/, "BaoPlanCard deve repassar addonIds resolvidos ao ProductDetailsModal");

  const modalSrc = fs.readFileSync(path.join(root, "src/components/ui/ProductDetailsModal.tsx"), "utf8");
  assert.match(modalSrc, /intent\?\.addonIds/, "ProductDetailsModal deve hidratar intent.addonIds");

  const useBaoAskSrc = fs.readFileSync(path.join(root, "src/components/layout/bao-chat/useBaoAsk.ts"), "utf8");
  assert.match(useBaoAskSrc, /unresolvedDrinks/, "useBaoAsk não pode omitir bebida ambígua/indisponível em silêncio");
}

// J5: indisponibilidade explícita de Coca Zero 200ml sem substituir por Coca comum
{
  const j5 = readBaoPlanTurn(EMPTY_BAO_PLAN, "Quero uma Coca sem açúcar de 200ml", PRODUCTS);
  assert.equal(j5.plan.lines.length, 0);
  assert.equal(j5.ambiguous?.unavailableSize, "200ml", "J5 deve sinalizar explicitamente 200ml indisponível");
  assert.ok(j5.ambiguous?.options?.length >= 2);
  assert.ok(j5.ambiguous.options.every((id) => id.includes("zero")), "J5 oferece SOMENTE opções Zero");
}

console.log("PASS: test-site-r29-6-bao-integrity (BAO-T01, BAO-T05, J5)");
