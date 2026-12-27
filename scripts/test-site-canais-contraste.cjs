// Os nomes dos aplicativos têm de ser legíveis: tom claro em superfície clara, escuro só em superfície escura.
const fs = require("fs"), assert = require("assert/strict");
const r = (f) => fs.readFileSync(f, "utf8");
const uses = (f) => r(f).match(/<PlatformChannels[^\n]*?\/>/g) ?? [];
for (const f of ["src/components/home/NossaFamilia.tsx", "src/components/layout/DFLAssistHelpDesk.tsx"]) {
  assert(uses(f).length > 0 && uses(f).every((u) => u.includes('tone="light"')), `${f}: superfície clara pede tone="light"`);
}
for (const f of ["src/components/layout/Footer.tsx", "src/components/ui/PlatformPickupNotice.tsx"]) {
  assert(uses(f).length > 0 && uses(f).every((u) => !u.includes('tone="light"')), `${f}: superfície escura mantém o tom escuro`);
}
// Botão "Prefiro pedir agora": texto escuro sobre o cartão claro (antes era amarelo claro, ilegível).
assert.match(r("src/components/ui/CheckoutModal.module.css"), /\n\.scheduleNow\{[^}]*color:var\(--ui-text\)\}/);
// Menu de ações do produto rola para dentro da tela, sem ficar sob a barra de baixo.
assert.match(r("src/components/admin/catalog/CatalogProductsPanel.tsx"), /role="menu" ref=\{\(menu\) => menu\?\.scrollIntoView/);
assert.match(r("src/components/admin/CatalogAdmin.module.css"), /\.ad04Menu\{scroll-margin-bottom:/);
console.log("ok canais-contraste");
