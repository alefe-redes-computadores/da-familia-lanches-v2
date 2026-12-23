import fs from "node:fs";

const read = (p) => fs.readFileSync(p, "utf8");
const ok = (v, m) => {
  if (!v) throw new Error(`V34.4: ${m}`);
};

const tsx = read("src/components/admin/DeliveryRatesAdmin.tsx");
const css = read("src/components/admin/DeliveryRatesAdmin.module.css");
const orders = read("src/hooks/useAdminOrders.ts");

ok(
  tsx.includes("rateIdentity"),
  "identidade compacta do bairro ausente",
);

ok(
  tsx.includes("rateIdentity") && !tsx.includes("<small>Taxa de entrega</small>"),
  "subtítulo da linha ausente",
);

ok(
  tsx.includes("editCue"),
  "ação discreta de edição ausente",
);

ok(
  !css.includes("!important") && /\.rateView\{[^}]*min-height:56px/.test(css),
  "linha do bairro compacta, em folha única",
);

ok(
  /\.rateView b\{[^}]*font-size:15px/.test(css),
  "preço precisa de destaque na linha",
);

ok(
  !/\.list\{[^}]*max-height/.test(css),
  "lista não pode ter rolagem interna",
);

ok(
  (orders.match(/onSnapshot\s*\(/g) || []).length === 1,
  "listener operacional foi alterado",
);

console.log("DFL ADMIN V34.4 — DELIVERY DENSITY — ZERO ERROS");
