#!/usr/bin/env node
/** A homologação nunca abre o app, o painel ou o site reais por um botão, aviso ou compartilhamento. Produção não muda. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const load = (p, req, env = {}) => { const m = { exports: {} }; new Function("module", "exports", "require", "process", ts.transpileModule(read(p), { compilerOptions: { module: 1, target: 9 } }).outputText)(m, m.exports, req, { env }); return m.exports; };

for (const homologation of ["1", undefined]) {
  const links = load("src/lib/environmentLinks.ts", require, { NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION: homologation });
  const bridge = load("src/lib/adminDeliveryBridge.ts", () => links);
  const url = decodeURIComponent(bridge.dflEntregasIntentUrl("d1", "o1"));
  if (homologation) {
    assert.ok(url.includes("package=com.dfl.entregas.hml;") && url.includes("scheme=dflentregashml;"), "homologação abre só o app de teste");
    assert.ok(bridge.dflEntregasLauncherIntentUrl().includes("package=com.dfl.entregas.hml;"));
    assert.ok(!/dafamilialanches\.com\.br/.test(url + JSON.stringify(links.LINKS)), "nenhum endereço real na homologação");
  } else {
    assert.ok(url.includes("package=com.dfl.entregas;") && url.includes("scheme=dflentregas;") && url.includes("https://admin.dafamilialanches.com.br/admin?stage=expedicao&order=o1"));
    assert.equal(links.LINKS.site, "https://dafamilialanches.com.br");
  }
}
// Os pontos de ação usam a autoridade única, sem endereço fixo.
for (const file of ["src/lib/adminDeliveryBridge.ts", "src/lib/adminPush/server.ts", "src/components/layout/MobileDrawerMenu.tsx", "src/components/product/ProductPublicPage.tsx"]) {
  const source = read(file);
  assert.match(source, /@\/lib\/environmentLinks/, file);
  assert.doesNotMatch(source, /https:\/\/(admin\.)?dafamilialanches\.com\.br/, file);
}
console.log("OK: links de ação por ambiente");
