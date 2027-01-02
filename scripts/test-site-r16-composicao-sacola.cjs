// R16-S02: sacola e checkout mostram o destino de cada adicional e retirada pela mesma composição do pedido.
const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const { clientLines } = loadTs("src/lib/orderComposition.ts");
const units = [1, 2].map((unit) => ({ unit, removable: [{ id: "cebola", label: "Cebola" }] }));
const bacon = { id: "bacon", name: "Bacon", price: 2.99 };
const item = { name: "Combo", quantity: 1, price: 65.97, selectedAddons: [bacon],
  unitAdditions: [{ unit: 2, added: ["bacon"] }], unitRemovals: [{ unit: 1, removed: ["cebola"] }],
  observation: "" };
const { describeUnitChoices } = loadTs("src/lib/comboRemovals.ts");
item.observation = `${describeUnitChoices(units.map((u) => ({ ...u, name: "Uai" })), item.unitRemovals, item.unitAdditions, [bacon])}. Caprichar`;
const view = clientLines(item, units);
assert.ok(view.lines.some((line) => /^Lanche 1: sem cebola$/.test(line)), view.lines.join(" | "));
assert.ok(view.lines.some((line) => /^Lanche 2: \+ Bacon$/.test(line)), view.lines.join(" | "));
assert.ok(!/Lanche [12]:/.test(view.note), `recado repete a composição: ${view.note}`);
const plain = clientLines({ name: "Uai", quantity: 1, selectedAddons: [bacon], observation: "Bem passado" }, []);
assert.deepEqual(plain, { lines: [], note: "Bem passado" });
for (const file of ["src/components/ui/CartModal.tsx", "src/components/checkout/CheckoutView.tsx"])
  assert.ok(require("node:fs").readFileSync(file, "utf8").includes("clientLines(item"), `${file} usa a composição comum`);
console.log("OK R16-S02: sacola e checkout mostram lanche a lanche");

// A conferência automática do cardápio não pode apagar a escolha por lanche.
{
  const { reconcileCartCatalog } = loadTs("src/lib/cartCatalogReconciliation.ts");
  const uai = { id: "uai", name: "Uai", category: "tradicionais", price: 13, image: "", description: "", removableIngredients: [{ id: "cebola", label: "Cebola" }], addonIds: ["bacon"] };
  const combo = { id: "c2", name: "Combo", category: "combos", price: 30, image: "nova.webp", description: "", bundleItems: [{ productId: "uai", quantity: 2 }], addonIds: ["bacon"] };
  const addon = { id: "bacon", name: "Bacon", price: 2.99 };
  const line = { ...combo, image: "antiga.webp", bundleItems: [{ productId: "uai", quantity: 2 }], cartId: "antigo", quantity: 1, price: 32.99, selectedAddons: [addon], observation: "x",
    unitAdditions: [{ unit: 2, added: ["bacon"] }], unitRemovals: [{ unit: 1, removed: ["cebola"] }] };
  const review = reconcileCartCatalog([line], new Map([[uai.id, uai], [combo.id, combo]]), [addon]);
  assert.ok(review, "houve diferença para conferir");
  assert.deepEqual(review.next[0].unitAdditions, [{ unit: 2, added: ["bacon"] }]);
  assert.deepEqual(review.next[0].unitRemovals, [{ unit: 1, removed: ["cebola"] }]);
  const smaller = reconcileCartCatalog([line], new Map([[uai.id, uai], [combo.id, { ...combo, bundleItems: [{ productId: "uai", quantity: 3 }] }]]), [addon]);
  assert.ok(smaller.material, "combo diferente pede confirmação");
  console.log("OK R16-S02: conferência do cardápio preserva a escolha por lanche");
}
