"use strict";
// Laboratório de robustez (tools/lab-continuidade/robustez.cjs) transformado em proteção permanente.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

// Armazenamento que recusa gravar: adicionar item não pode lançar erro.
global.localStorage = { getItem: () => null, setItem() { throw new Error("cheio"); }, removeItem() {} };
const { useCartStore, readStoredCartItems, cartSaveFailed } = loadTs(path.join(root, "src/store/cart.store.ts"));
assert.doesNotThrow(() => useCartStore.getState().addItem({ id: "p1", name: "Bitela", price: 22 }));
assert.equal(useCartStore.getState().items.length, 1);
assert.equal(cartSaveFailed(), true);

// Dado guardado em formato errado nunca derruba a tela nem inventa preço ou quantidade.
for (const bad of [null, undefined, "nao-e-lista", {}, 7]) assert.deepEqual(readStoredCartItems(bad), []);
const kept = readStoredCartItems([null, { id: "x" }, { id: "p", cartId: "c", name: "Ok", price: 10, quantity: 1 }, { id: "p", cartId: "n", name: "Sem preço", price: -1, quantity: 1 }]);
assert.equal(kept.length, 1);
assert.deepEqual(kept[0].selectedAddons, []);

assert.match(read("src/components/layout/AppShell.tsx"), /allSettled\(\[loadProduct\(\), loadCart\(\)\]\)/, "produto e sacola chegam antes de uma queda de conexão");
assert.match(read("src/components/ui/CartModal.tsx"), /cartSaveFailed\(\) && <BaoNote/);
console.log("Sacola robusta: aparelho cheio, dado corrompido e queda de conexão protegidos.");
