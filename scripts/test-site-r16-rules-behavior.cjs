#!/usr/bin/env node
// Aplica somente firestore.rules em projeto demo; nunca lê nem grava produção.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { initializeApp: initAdmin, deleteApp: deleteAdmin } = require("firebase-admin/app");
const { getFirestore: adminFirestore } = require("firebase-admin/firestore");
const { initializeApp, deleteApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } = require("firebase/auth");
const { getFirestore, connectFirestoreEmulator, doc, getDoc, updateDoc, setDoc, deleteDoc, terminate } = require("firebase/firestore");
const projectId = "demo-dfl-r16";
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
const admin = initAdmin({ projectId });
const db = adminFirestore(admin);
const apps = [];
let n = 0;
const yes = async (fn, label) => { await fn(); n++; console.log("OK", label); };
const no = async (fn, label) => {
  await assert.rejects(fn, (e) => e.code === "permission-denied", label);
  n++; console.log("OK negado", label);
};
async function client(name, email) {
  const app = initializeApp({ projectId, apiKey: "demo-key", authDomain: "demo-dfl-r16.firebaseapp.com" }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const store = getFirestore(app);
  connectFirestoreEmulator(store, "127.0.0.1", 8080);
  apps.push({ app, store });
  const user = email ? (await createUserWithEmailAndPassword(auth, email, "synthetic-test-password")).user : null;
  return { store, uid: user?.uid };
}
(async () => {
  // Mesmo papel do Admin produtivo, somente identidade sintética no Auth Emulator.
  const allowedEmail = fs.readFileSync("firestore.rules", "utf8").match(/request\.auth\.token\.email\.matches\("\(\?i\)([^"]+)"\)/)?.[1];
  assert.ok(allowedEmail, "admin de referência nas regras");
  const staff = await client("admin", allowedEmail);
  const customer = await client("customer", "cliente-r16@example.invalid");
  const other = await client("other", "outro-r16@example.invalid");
  const anon = await client("anon");
  await db.doc("Pedidos/fixture").set({ userId: customer.uid, status: "Pendente", total: 25 });
  const order = (who) => doc(who.store, "Pedidos/fixture");
  await yes(() => getDoc(order(customer)), "cliente lê o próprio pedido");
  await yes(() => getDoc(order(staff)), "admin lê pedido");
  await no(() => getDoc(order(other)), "outra conta não lê");
  await no(() => getDoc(order(anon)), "anônimo não lê");
  await no(() => updateDoc(order(customer), { status: "Cancelado" }), "cliente não grava diretamente");
  await no(() => setDoc(doc(staff.store, "Pedidos/novo"), { status: "Pendente" }), "criação somente servidor");
  await yes(() => updateDoc(order(staff), { observacao: "conferido" }), "edição administrativa não restrita");
  for (const status of ["Em Produção", "Pronto", "Saiu para Entrega", "Finalizado"]) {
    await no(() => updateDoc(order(staff), { status }), "avanço direto " + status);
  }
  for (const field of ["acceptedAt", "acceptedWithGaps", "stageConfirmedGaps"]) {
    await no(() => updateDoc(order(staff), { [field]: ["sintético"] }), "protege " + field);
    await no(() => updateDoc(order(staff), { status: "Cancelado", [field]: ["sintético"] }), "cancelamento não contorna " + field);
  }
  for (const status of ["Agendado", "Cancelado", "Pendente"]) {
    await yes(() => updateDoc(order(staff), { status }), "transição administrativa preservada " + status);
  }
  await yes(() => setDoc(doc(staff.store, "integration_outbox/demo"), { event: "fixture" }), "outbox de Admin preservada");
  await no(() => setDoc(doc(customer.store, "integration_outbox/demo2"), { event: "fixture" }), "cliente não cria outbox");
  await yes(() => setDoc(doc(staff.store, "schedule_slots/demo"), { used: 1 }), "agenda de Admin preservada");
  await no(() => setDoc(doc(customer.store, "schedule_slots/demo"), { used: 0 }), "cliente não altera slot diretamente");
  await yes(() => db.doc("Pedidos/fixture").update({ status: "Pronto", acceptedAt: 1, stageConfirmedGaps: ["conferido"] }), "servidor pode materializar avanço");
  await yes(async () => assert.equal((await getDoc(order(customer))).data().status, "Pronto"), "cliente lê avanço aplicado");
  await yes(() => deleteDoc(order(staff)), "exclusão administrativa preservada em fixture");
  console.log(`R16_RULES_OK ${n} verificações reais`);
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await Promise.all(apps.map(async ({ app, store }) => { await terminate(store); await deleteApp(app); }));
  await db.terminate();
  await deleteAdmin(admin);
});
