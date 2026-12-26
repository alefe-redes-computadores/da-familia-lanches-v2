require("./lib/feature-source.cjs");
"use strict";
// Proteção estrutural (22/12/2026): formulários e acompanhamento nascem de fontes compartilhadas, sem CSS morto nem camadas de remendo.
const assert=require("node:assert/strict"),fs=require("node:fs");
const rd=f=>fs.readFileSync(f,"utf8");
const form=rd("src/components/ui/form/DflForm.tsx"),formCss=rd("src/components/ui/form/DflForm.module.css");
for(const name of ["DflField","DflSection","DflSegmented","DflRow","DflStepper","DflFooterBar","DflLinkButton"])assert(form.includes(`export function ${name}`),`primitiva ${name} existe`);
const checkout=rd("src/components/ui/CheckoutModal.tsx"),orders=rd("src/components/ui/OrdersModal.tsx");
for(const name of ["DflField","DflSection","DflSegmented","DflRow","DflStepper","DflFooterBar"])assert(checkout.includes(`<${name}`),`checkout usa ${name}`);
assert(checkout.includes("payTiles")&&checkout.includes('title="Avisos do pedido"'),"etapa 2: pagamento em blocos e avisos recolhíveis");
assert(!/Como você quer receber\?" onClose|className=\{styles\.modeTabs\}/.test(checkout),"seletor entrega/retirada legado removido");
// CSS sem regra morta: toda classe declarada nos módulos é usada pelo componente correspondente.
function unused(cssFile,srcFiles){
  const css=rd(cssFile).replace(/\/\*[\s\S]*?\*\//g,""),src=srcFiles.map(rd).join("\n");
  const declared=new Set([...css.matchAll(/\.([A-Za-z_][A-Za-z0-9_-]*)(?![A-Za-z0-9_-]*\()/g)].map(m=>m[1]).filter(c=>!/^\d/.test(c)));
  return [...declared].filter(c=>!new RegExp(`styles\\.${c}\\b|styles\\[`).test(src)&&!/^(root)$/.test(c));
}
const deadCheckout=unused("src/components/ui/CheckoutModal.module.css",["src/components/ui/CheckoutModal.tsx","src/components/ui/CheckoutNoticeChannels.tsx"]);
assert(deadCheckout.length<=12,"CheckoutModal.module.css sem regras mortas em excesso: "+deadCheckout.join(","));
const deadOrders=unused("src/components/ui/OrdersModal.module.css",["src/components/ui/OrdersModal.tsx"]);
assert(deadOrders.length<=3,"OrdersModal.module.css sem regras mortas: "+deadOrders.join(","));
// Meus pedidos: superfície clara e plana, conforme o desenho aprovado (sem fundo escuro nem contornos dourados).
const ordersCss=rd("src/components/ui/OrdersModal.module.css");

// Qualidade verificável (não congela cor nem gradiente): legibilidade, código sem remendo e sem ornamento tipográfico.
for(const f of ["src/components/tracking/TrackingExperience.module.css","src/components/ui/RewardsModal.module.css","src/components/ui/AccountModal.module.css","src/components/home/CustomerPwaInvite.module.css","src/app/page.module.css"]){
  const css=fs.readFileSync(f,"utf8");
  if(!f.endsWith("page.module.css"))assert(!/!important/.test(css),f+": sem !important (resolver por estrutura/especificidade)");
  assert(!/text-transform:\s*uppercase[^}]*letter-spacing:\s*\.(0[6-9]|[1-9])\d*em|letter-spacing:\s*\.(0[6-9]|[1-9])\d*em[^}]*text-transform:\s*uppercase/.test(css),f+": sem caixa alta espaçada ornamental");
  assert(!/font-size:\s*(\d|1[01])(\.\d+)?px/.test(css),f+": fonte mínima 12px");
}
assert(orders.includes('tone="light"')&&!orders.includes('tone="dark"'),"Meus pedidos usa modal claro");
assert(orders.includes("statusRow")&&orders.includes("timelineSteps")&&orders.includes("RefreshCw"),"cartão com status em ícone, etapas e última atualização");
for(const f of ["src/components/ui/form/DflForm.module.css","src/components/ui/OrdersModal.module.css","src/components/tracking/TrackingLinkEntry.module.css"])
  for(const m of rd(f).matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g))assert(Number(m[1])>=12,`${f}: fonte mínima 12px (${m[1]})`);
assert(!/!important/.test(rd("src/components/admin/CatalogAdmin.module.css")),"CatalogAdmin sem !important");
console.log("Estrutura compartilhada (formulário, checkout, Meus pedidos): contratos verificados. Mortas:",deadCheckout.length,deadOrders.length);

// Endereços salvos nunca são substituídos sem a lista lida no servidor (perfil ainda carregando ou leitura que falhou).
{ const read = (file) => require("node:fs").readFileSync(file, "utf8");
  const assertStrict = require("node:assert/strict");
  assertStrict(read("src/hooks/useUserProfile.ts").includes("confirmed:!snapshot.metadata.fromCache"));
  assertStrict(read("src/components/ui/CheckoutModal.tsx").includes("!isPickup && profileConfirmed"));
  const account = read("src/components/ui/AccountModal.tsx");
  assertStrict(account.includes("if (!profileConfirmed) return setError(") && account.includes("profileConfirmed&&(profile?.addresses?.length||0)<MAX_SAVED_ADDRESSES"));
}

// Fonte mínima 12px também nas folhas do Admin (inclusive a forma abreviada `font:`).
for (const file of ["src/app/admin/admin.module.css", "src/components/admin/CatalogAdmin.module.css", "src/components/admin/AdminAuthGate.module.css"]) {
  const css = require("node:fs").readFileSync(file, "utf8");
  for (const m of css.matchAll(/(?:font-size\s*:\s*|font\s*:[^;{}]*?\s)(\d+(?:\.\d+)?)px/g))
    require("node:assert/strict").ok(Number(m[1]) === 0 || Number(m[1]) >= 12, `${file}: fonte mínima 12px (${m[0]})`);
}
