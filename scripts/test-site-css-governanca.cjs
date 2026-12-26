// Governança permanente (AX89–AX94): prioridade forçada só diminui, sem declaração morta e sem ciclo de módulos.
const fs = require("fs"), path = require("path"), assert = require("assert/strict"), postcss = require("postcss");
const walk = (dir, ext) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name), ext) : ext.test(e.name) ? [path.join(dir, e.name)] : []);
const sheets = walk("src", /\.css$/);

// 1) !important: teto por arquivo (exceções comprovadas). Arquivo novo não entra; número só pode cair.
const LIMIT = {
  "src/app/admin/admin-ui.css": 6,
  "src/app/admin/admin.module.css": 179,
  "src/app/globals.css": 16,
  "src/app/not-found.module.css": 1,
  "src/components/admin/AdminPwa.module.css": 32,
  "src/components/admin/CatalogOrganizerAdmin.module.css": 60,
  "src/components/admin/CatalogRemovalOptions.module.css": 3,
  "src/components/admin/ComboUnitPremiumLabAdmin.module.css": 2,
  "src/components/admin/ComboUnitServerQuotePanel.module.css": 4,
  "src/components/admin/ComboUnitV3AcceptancePanel.module.css": 2,
  "src/components/admin/Dfl360OperationsCard.module.css": 2,
  "src/components/admin/MessagingCenterAdmin.module.css": 16,
  "src/components/admin/OperationHealthAdmin.module.css": 5,
  "src/components/admin/R29CertificationCard.module.css": 2,
  "src/components/admin/R32ReadyAuditCard.module.css": 2,
  "src/components/admin/R34MessagingAuditCard.module.css": 2,
  "src/components/admin/ui/AdminChoiceSelect.module.css": 1,
  "src/components/admin/ui/admin-foundation.css": 41,
  "src/components/layout/AppShell.module.css": 3,
  "src/components/layout/DFLAssistInvitation.module.css": 2,
  "src/components/layout/Footer.module.css": 1,
  "src/components/layout/header.module.css": 3,
  "src/components/ui/CartModal.module.css": 3,
  "src/components/ui/CheckoutModal.module.css": 6,
  "src/components/ui/ComboUnitBatchAuditDraft.module.css": 3,
  "src/components/ui/ComboUnitBatchConfiguratorDraft.module.css": 3,
  "src/components/ui/ComboUnitConfiguratorDraft.module.css": 3,
  "src/components/ui/DflToast.module.css": 4,
  "src/components/ui/ModalBase.module.css": 2,
  "src/components/ui/OrderRescueActions.module.css": 1
};
for (const file of sheets) {
  const found = (fs.readFileSync(file, "utf8").match(/!important/g) ?? []).length, limit = LIMIT[file.split(path.sep).join("/")] ?? 0;
  assert(found <= limit, `${file}: ${found} !important (teto ${limit}). Resolva o conflito na regra de origem.`);
}

// 2) Declaração morta: repetida depois, no mesmo seletor e contexto, com importância igual ou maior.
const progressive = /(subgrid|balance|pretty|\d(d|s|l)v[hw]|color-mix\(|env\(|clamp\(|min\(|max\(|:has\(|-webkit-|fit-content|stretch)/;
for (const file of sheets) {
  const rules = [];
  postcss.parse(fs.readFileSync(file, "utf8")).walkRules((rule) => {
    if (rule.parent.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
    const context = []; for (let p = rule.parent; p && p.type !== "root"; p = p.parent) context.push(p.type === "atrule" ? `${p.name} ${p.params}` : p.selector);
    rule.each((decl) => { if (decl.type === "decl" && decl.prop !== "composes") rules.push({ decl, keys: rule.selectors.map((s) => `${context.join("|")}::${s.replace(/\s+/g, " ").trim()}~${decl.prop}`) }); });
  });
  const later = new Map(), dead = [];
  for (const { decl, keys } of rules.reverse()) {
    if (keys.every((k) => { const next = later.get(k); return next && (next.important || !decl.important) && (next.value === decl.value || !progressive.test(next.value)); })) dead.push(`${decl.source.start.line}:${decl.prop}`);
    else for (const k of keys) { const next = later.get(k); if (!next || (decl.important && !next.important)) later.set(k, { important: Boolean(decl.important), value: decl.value }); }
  }
  assert.deepEqual(dead, [], `${file}: declarações que nunca valem (linha:propriedade) ${dead.slice(0, 8).join(" ")}`);
}

// 3) Módulos sem dependência circular (importações de tipo não contam).
const sources = walk("src", /\.tsx?$/).map((f) => f.split(path.sep).join("/")), known = new Set(sources);
const resolve = (from, spec) => { const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? path.posix.join(path.posix.dirname(from), spec) : null; return base && [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((c) => known.has(c)); };
const graph = new Map(sources.map((f) => [f, [...fs.readFileSync(f, "utf8").matchAll(/^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => resolve(f, m[1])).filter(Boolean)]));
const state = new Map(), stack = [];
const visit = (node) => { state.set(node, 1); stack.push(node); for (const next of graph.get(node)) { assert(state.get(next) !== 1, `dependência circular: ${[...stack.slice(stack.indexOf(next)), next].join(" > ")}`); if (!state.get(next)) visit(next); } stack.pop(); state.set(node, 2); };
for (const file of sources) if (!state.get(file)) visit(file);
console.log("ok css-governanca");
