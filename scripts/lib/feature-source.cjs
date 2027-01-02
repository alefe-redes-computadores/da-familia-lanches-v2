// Três áreas grandes passaram a ser vários módulos por responsabilidade. Quem lê o código de uma delas pelo arquivo de
// entrada recebe a entrada e os módulos, na ordem em que o código roda: as garantias (e proibições) valem para a área toda.
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "../..");
const AREAS = {
  "src/components/ui/CheckoutModal.tsx": ["src/components/checkout", ["checkoutShared", "useCheckoutSession", "useCheckoutForm", "useCheckoutPricing", "useCheckoutDraft", "useCheckoutStore", "useCheckoutAddress", "useCheckoutCoupon", "useCheckoutReview", "useCheckoutSubmit", "CheckoutView"]],
  "src/components/admin/CatalogAdmin.tsx": ["src/components/admin/catalog", ["catalogShared", "useCatalogState", "useCatalogInsights", "useCatalogMaintenance", "useCatalogProductEditor", "useCatalogCategoryActions", "useCatalogAddonActions", "useCatalogSheets", "CatalogAdminView", "CatalogProductsPanel", "CatalogCategoriesPanel", "CatalogAddonsPanel", "CatalogAdvancedTools", "CatalogCategoryEditor", "CatalogRestoreDialog", "CatalogStandardizeDialog", "CatalogProductEditor", "CatalogAddonEditor"]],
  "src/components/layout/DFLAssistOffers.tsx": ["src/components/layout/bao-chat", ["baoChatShared", "useBaoSources", "useBaoAnswers", "useBaoContinuity", "useBaoAsk", "useBaoCards", "useBaoPlanCards", "BaoConversationView", "BaoContextBar", "BaoHome", "BaoTurn", "BaoCouponAnswer", "BaoBagAnswer", "BaoComposer"]],
};
const read = fs.readFileSync;
const modules = (dir, names) => {
  const found = fs.readdirSync(path.join(root, dir));
  const listed = names.map((name) => found.find((file) => file.replace(/\.tsx?$/, "") === name));
  if (listed.some((file) => !file) || listed.length !== found.length) throw new Error(`${dir}: lista de módulos desatualizada em scripts/lib/feature-source.cjs`);
  return listed.map((file) => path.join(root, dir, file));
};
fs.readFileSync = function (file, options) {
  const out = read.call(fs, file, options);
  const key = typeof file === "string" || file instanceof URL ? path.relative(root, path.resolve(file instanceof URL ? file.pathname : file)).split(path.sep).join("/") : "";
  const area = AREAS[key];
  if (!area || typeof out !== "string") return out;
  return [out, ...modules(...area).map((module) => read.call(fs, module, "utf8"))].join("\n");
};
module.exports = { AREAS };
