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
console.log("ok canais-contraste");
