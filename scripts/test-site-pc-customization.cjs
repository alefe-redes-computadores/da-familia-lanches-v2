require("./lib/feature-source.cjs");
'use strict';
/**
 * PC01–PC12 — motor único de personalização: unidades de adicional = porções, atalho "em todos",
 * combos mistos e contrato visual do modal. Roda o TypeScript REAL (loader mínimo) e inspeciona o código.
 * Nunca toca rede, Firebase nem pedidos.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const mod = { exports: {} }; cache.set(file, mod);
  const req = (id) => {
    if (id.startsWith('@/')) return load(resolve(path.join('src', id.slice(2))));
    if (id.startsWith('.')) return load(resolve(path.join(path.dirname(file), id)));
    return require(id);
  };
  new Function('module', 'exports', 'require', code)(mod, mod.exports, req);
  return mod.exports;
}
function resolve(base) { for (const ext of ['.ts', '.tsx', '/index.ts']) if (fs.existsSync(base + ext)) return base + ext; throw new Error('módulo não encontrado: ' + base); }
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const { eligiblePortions, coverageLabel } = load('src/lib/comboPortions.ts');
const q = load('src/lib/addonQuantity.ts');
const addons = [{ id: 'ovo', name: 'Ovo', price: 1.99, disponivel: true }, { id: 'bacon', name: 'Bacon', price: 2.99, disponivel: true }];
const uai = { id: 'uai', name: 'Uai', category: 'tradicionais', price: 13, disponivel: true, addonIds: ['ovo', 'bacon'] };
const kuat = { id: 'kuat', name: 'Kuat', category: 'bebidas', price: 10, disponivel: true };
const artesanal = { id: 'art', name: 'Artesanal', category: 'artesanais', price: 20, disponivel: true, addonIds: ['bacon'] };

// Combo homogêneo: 5 lanches => 5 porções elegíveis; 1 unidade = 1 porção (não 5).
ok(eligiblePortions(addons[0], [{ quantity: 5, product: uai }], addons) === 5, 'combo 5 UAI: 5 lanches elegíveis');
// Produto simples: 1.
ok(eligiblePortions(addons[0], null, addons) === 1 && eligiblePortions(addons[0], [], addons) === 1, 'produto simples = 1 porção');
// Combo misto: bebida não recebe adicional.
ok(eligiblePortions(addons[0], [{ quantity: 1, product: uai }, { quantity: 1, product: kuat }], addons) === 1, 'bebida não conta');
// Combo misto com lanches de regras diferentes: só os compatíveis com cada adicional.
const mixed = [{ quantity: 2, product: uai }, { quantity: 1, product: artesanal }];
ok(eligiblePortions(addons[0], mixed, addons) === 2, 'ovo: só os 2 UAI (artesanal não aceita ovo)');
ok(eligiblePortions(addons[1], mixed, addons) === 3, 'bacon: os 3 lanches');
ok(eligiblePortions(addons[0], [{ quantity: 3 }], addons) === 0, 'item sem produto resolvido não conta');
ok(coverageLabel(2, 5) === '2 de 5 lanches' && coverageLabel(5, 5) === '5 de 5 lanches' && coverageLabel(1, 1) === '', 'rótulo de cobertura');

// Quantidade ligada por padrão; "false" desliga (servidor e cliente).
ok(q.addonQuantityEnabled({}) === true && q.addonQuantityEnabled({ DFL_ADDON_QUANTITY_V1: 'false' }) === false, 'servidor: ligado por padrão, false desliga');
ok(q.clientAddonQuantityEnabled() === true, 'cliente: ligado por padrão');
// Agrupamento mantém a ordem e soma porções (base do resumo e da cozinha).
const units = [addons[0], addons[0], addons[1], addons[0], addons[0], addons[0]];
ok(q.describeAddonUnits(units) === '5× Ovo, Bacon', 'cozinha vê "5× Ovo, Bacon"');
ok(q.groupAddonUnits(units).reduce((s, r) => s + r.price * r.quantity, 0).toFixed(2) === (1.99 * 5 + 2.99).toFixed(2), 'valor por porção');

// Contrato do modal (estrutura, não estética).
const modal = fs.readFileSync('src/components/ui/ProductDetailsModal.tsx', 'utf8');
const comboUi = fs.readFileSync('src/components/ui/ComboAddons.tsx', 'utf8');
ok(modal.includes('<ComboAddons') && modal.includes('units={units}') && comboUi.includes('eligibleUnits(units, addon.id)') && comboUi.includes('setEveryUnit'), 'combo: lanches do cadastro, escolha por lanche e atalho para todos');
ok(comboUi.includes('por porção') && comboUi.includes('de ${units.length} lanches levam') && comboUi.includes('portions(count)') && comboUi.includes('money(addon.price * count)'), 'sem multiplicação silenciosa: porções, lanches e valor à vista');
ok(modal.includes('Cada um dos {quantity}') && modal.includes('Para escolhas diferentes, adicione separadamente'), 'copy: replicação por combo explicada');
ok(modal.includes('<details className={styles.pcObs}'), 'observação recolhível');
ok(modal.includes('groupAddonUnits(selectedAddons)'), 'resumo dinâmico por porção');
ok(!modal.includes('clientAddonQuantityEnabled()&&!product.addonGroups?.length') || modal.includes('quantityMode'), 'modo quantidade preservado');
// Carrinho, pedido e cozinha preservam a distribuição (leem a lista expandida).
for (const [f, needle] of [['src/lib/thermalReceipt.ts', 'kitchenLines(raw)'], ['src/components/layout/OrderCard.tsx', '<OrderComposition'], ['src/components/ui/OrdersModal.tsx', '<OrderComposition'], ['src/lib/orderComposition.ts', 'found.quantity += 1'], ['src/components/ui/CartModal.tsx', 'describeAddonUnits'], ['src/components/ui/CheckoutModal.tsx', 'describeAddonUnits'], ['src/lib/orderWhatsApp.ts', 'groupedAddonNames']]) {
  ok(fs.readFileSync(f, 'utf8').includes(needle), f + ' agrupa unidades de adicional');
}
// Comportamento (mandato de autoridade comercial): porção cobrada nunca some e "nos lanches" grava a distribuição.
ok(comboUi.includes('data-loose={loose}') && modal.includes('disabled={!addOk || awaitingPlace}') && modal.includes('setRemoved(next.keys)'), 'porção avulsa visível e distribuição gravada');
const server = fs.readFileSync('src/app/api/orders/route.ts', 'utf8');
ok(server.includes('selectedAddons.reduce') && server.includes('addonSelections: groupAddonUnits(selectedAddons)'), 'servidor recalcula preço por unidade e grava snapshot agrupado');
const page = fs.readFileSync('src/components/product/ProductPublicPage.tsx', 'utf8');
ok(page.includes('!privacyInView') && page.includes('Aviso de privacidade'), 'barra de compra não cobre o aviso de cookies');
console.log('PC customization: ' + n + ' contratos OK');
;(function(){const fs=require("fs"),a=require("assert");const c=fs.readFileSync("src/components/layout/Footer.module.css","utf8");
a.ok(/a\[data-brand=whatsapp\] svg\{color:#25d366\}/.test(c),"rodapé: ícone do WhatsApp verde (#25d366)");
a.ok(/a\[data-brand=whatsapp\]\{background:rgba\(37,211,102/.test(c),"rodapé: botão do WhatsApp com fundo verde suave");
console.log("ok footer whatsapp verde");})();

;(function(){const fs=require("fs"),a=require("assert");const c=fs.readFileSync("src/components/product/ProductPublicPage.module.css","utf8");
const i=c.indexOf("ONE DFL — SUPERFÍCIE ÚNICA ESCURA");a.ok(i>0,"produto: bloco de superfície escura");const b=c.slice(i);
a.ok(/\.hero\.hero\{[^}]*background:#161616/.test(b),"produto: cartão escuro");
a.ok(/\.ingredients li\+li::before,[^{]*\{content:" · "/.test(b),"produto: ingredientes em linha única");
a.ok(!/font-size:(9|10|11)px/.test(b),"produto: fonte mínima 12px");
console.log("ok produto superfície escura");})();

;(function(){const a=require("assert"),t=require("fs").readFileSync("src/components/product/ProductPublicPage.tsx","utf8");
a.ok(t.includes('replace(/^\\s*acompanha(m)?:?\\s+/i'),"produto: sem 'Acompanha: Acompanha' repetido");console.log("ok acompanha sem repetição");})();

;(function(){const a=require("assert"),c=require("fs").readFileSync("src/components/product/ProductPublicPage.module.css","utf8");
a.ok(/\.page\.page\{padding-bottom:calc\(28px/.test(c),"produto: sem vão morto antes do rodapé");console.log("ok sem vão morto");})();

;(function(){const fs=require("fs"),a=require("assert");
const g=fs.readFileSync("src/app/globals.css","utf8");
for(const [k,v] of [["whatsapp","#25d366"],["instagram","#e1306c"],["ifood","#ea1d2c"],["food99","#ffc400"],["keeta","#ffd100"],["maps","#5b9cff"]]){a.ok(g.includes("--dfl-brand-"+k+":"+v),"marca "+k+" definida em um só lugar");}
const f=fs.readFileSync("src/components/layout/Footer.tsx","utf8");
// Os canais passaram a sair de um único ajudante (Central de canais): a marca continua obrigatória em cada chip.
a.ok(f.includes('data-brand={brand} data-brand-chip="true"'),"rodapé: chip de canal carrega a marca");
for(const k of ["whatsapp","instagram"])a.ok(f.includes('"'+k+'")}'),"rodapé usa a marca "+k);
// Os aplicativos passaram ao seletor compartilhado: a marca continua vindo da mesma variável única.
a.ok(f.includes("<PlatformChannels"),"rodapé usa o seletor de plataformas");const pm=fs.readFileSync("src/components/ui/PlatformChannels.module.css","utf8");for(const k of ["ifood","food99","keeta"])a.ok(pm.includes("var(--dfl-brand-"+k),"seletor usa a marca "+k);
a.ok(f.includes('data-brand="maps" data-brand-chip="true"'),"rodapé usa a marca maps");
a.ok(fs.readFileSync("src/components/product/CampaignLinkContext.tsx","utf8").includes('data-brand="whatsapp" data-brand-chip="true"'),"campanha: botão do WhatsApp verde");
a.ok(fs.readFileSync("src/components/ui/OrderSuccessModal.tsx","utf8").includes('data-brand="whatsapp"'),"sucesso do pedido: WhatsApp verde");
a.ok(fs.readFileSync("src/components/ui/OrderRescueActions.tsx","utf8").includes('data-brand="whatsapp"'),"resgate do pedido: WhatsApp verde");
a.ok(fs.readFileSync("src/components/ui/CheckoutNoticeChannels.tsx","utf8").includes('data-brand="email"'),"avisos: e-mail com cor própria");
console.log("ok identidade de marca única");})();

;(function(){const fs=require("fs"),a=require("assert");const t=fs.readFileSync("src/components/home/CustomerEmailPreference.tsx","utf8"),c=fs.readFileSync("src/components/home/CustomerEmailPreference.module.css","utf8");
a.ok(!/style=\{\{/.test(t),"preferência de e-mail: sem estilo solto no código");
a.ok(t.includes('role="switch"')&&t.includes('data-brand="email"'),"preferência de e-mail: interruptor com a marca do canal");
a.ok(/min-height:44px/.test(c)&&!/font-size:(9|10|11)px/.test(c),"preferência de e-mail: alvo 44px e fonte mínima 12px");
console.log("ok preferência de e-mail redesenhada");})();

;(function(){const fs=require("fs"),a=require("assert");const t=fs.readFileSync("src/components/ui/DflNotice.tsx","utf8"),c=fs.readFileSync("src/components/ui/DflNotice.module.css","utf8");
a.ok(t.includes('role={tone === "error" || tone === "warning" ? "alert" : "status"}'),"aviso padrão: alert para erro/atenção, status para o resto");
for(const k of ["error","success","warning","info"])a.ok(t.includes(k),"aviso padrão: tom "+k);
a.ok(/data-surface=dark/.test(c)&&!/font-size:(9|10|11)px/.test(c)&&!/!important/.test(c),"aviso padrão: claro e escuro, fonte mínima 12px, sem !important");
console.log("ok aviso padrão");})();

;(function(){const fs=require("fs"),a=require("assert");
for(const f of ["src/components/ui/AccountModal.tsx","src/components/ui/CheckoutModal.tsx","src/components/auth/LoginModal.tsx","src/components/ui/CartModal.tsx","src/components/ui/OrdersModal.tsx"])a.ok(fs.readFileSync(f,"utf8").includes("<DflNotice"),f+" usa o aviso padrão");
a.ok(fs.readFileSync("src/components/ui/CheckoutModal.tsx","utf8").includes('<DflButton brand="whatsapp" surface="light"'),"checkout: contingência pelo WhatsApp em verde, pelo botão padrão");a.ok(fs.readFileSync("src/components/ui/DflButton.tsx","utf8").includes("brand?:DflBrand"),"botão padrão aceita marca");
console.log("ok avisos padrão (2ª leva)");})();

;(function(){const fs=require("fs"),a=require("assert"),path=require("path");
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):e.name.endsWith(".tsx")?[path.join(d,e.name)]:[]);
const bad=walk("src/components").filter(f=>/<p (className=\{styles\.(error|alert)\} role="alert"|role="alert" className=\{styles\.(error|alert)\})>\s*<(AlertCircle|AlertTriangle|ShieldAlert)/.test(fs.readFileSync(f,"utf8")));
a.deepStrictEqual(bad,[],"erros feitos à mão (parágrafo + ícone) não devem voltar: use DflNotice");
console.log("ok sem erro feito à mão");})();

;(function(){const fs=require("fs"),a=require("assert");
a.ok(fs.readFileSync("src/components/ui/DflNotice.tsx","utf8").includes("onClose"),"aviso padrão: aceita fechar");
const c=fs.readFileSync("src/components/admin/CatalogAdmin.tsx","utf8");a.ok(c.includes("<DflNotice surface=\"dark\"")&&!c.includes("styles.message}"),"catálogo: mensagem de resultado pelo aviso padrão");
console.log("ok aviso com fechar no catálogo");})();

;(function(){const fs=require("fs"),a=require("assert");
const bad=[["src/components/ui/TermsModal.tsx",/style=\{\{/],["src/components/admin/CatalogThumbBackfill.tsx",/style=\{\{/],["src/components/ui/DistrictQuickPicker.tsx",/style=\{\{/],["src/components/layout/DFLAssistOffers.tsx",/background:"#fffaf0"/]];
for(const [f,re] of bad)a.ok(!re.test(fs.readFileSync(f,"utf8")),f+": sem cor/estilo solto no código");
console.log("ok sem estilo solto (9 pontos)");})();

;(function(){const fs=require("fs"),a=require("assert");
a.ok(fs.readFileSync("src/components/admin/MediaCenterAdmin.tsx","utf8").includes("<BaoNote"),"mídia: falha de consulta avisada pelo Bão");
for(const f of ["admin/CatalogLaunchCenter","admin/InfrastructureEvidenceCard","admin/ComboUnitServerQuotePanel","admin/AdminNotificationCenter","admin/CatalogOrganizerAdmin","admin/CatalogBulkOperations","admin/VisualCampaignsAdmin","admin/CommercialLinksAdmin","admin/MessagingCenterAdmin","layout/AdminPixConfirmation","tracking/TrackingLinkEntry"])a.ok(fs.readFileSync("src/components/"+f+".tsx","utf8").includes("<DflNotice"),f+" usa o aviso padrão");
console.log("ok 12 mensagens no aviso padrão");})();

;(function(){const fs=require("fs"),a=require("assert");
const r=f=>fs.readFileSync("src/components/ui/"+f+".tsx","utf8");
a.ok(r("AccountModal").includes('<DflButton variant="primary" surface="light" onClick={() => openModal("login"'),"conta: Entrar com Google pelo botão padrão");
a.ok(r("CartModal").includes('<DflButton variant="secondary" surface="light" className={styles.guestContinue}'),"carrinho: Agora não pelo botão padrão");
a.ok(r("OrdersModal").includes('<DflButton variant="danger" surface="light"'),"pedidos: cancelar pelo botão padrão");
a.ok(r("ProductDetailsModal").includes('<DflButton variant="primary" surface="light" onClick={handleUpsell}'),"produto: oferta pelo botão padrão");
// Atualizado (22/12): "Voltar ao cardápio" é ação secundária em texto (uma só ação principal na confirmação).
a.ok(r("OrderSuccessModal").includes('className={styles.link} onClick={closeModal}>Voltar ao cardápio</button>'),"sucesso: voltar ao cardápio como ação secundária discreta");
console.log("ok botões de ação das telas de compra");})();

;(function(){const fs=require("fs"),a=require("assert");
const c=fs.readFileSync("src/components/ui/OrdersModal.module.css","utf8");
a.ok(!/cancelActions button:(first|last)-child/.test(c),"cancelar pedido: cores vêm do botão padrão, não de regra solta");
console.log("ok cancelar pedido sem cor solta");})();

;(function(){const fs=require("fs"),a=require("assert");
for(const f of ["CatalogRemovalOptions","AddonGroupsEditor","ComboUnitV3AcceptancePanel","CatalogLaunchCenter","StoreOperationAdmin"])a.ok(fs.readFileSync("src/components/admin/"+f+".tsx","utf8").includes("<DflNotice"),f+" usa o aviso padrão");
// Exceções de layout próprio (decisão registrada): faixa de manutenção/offline/cardápio da vitrine (page.tsx), carregamento do painel (AdminLoadingState), cartão de preferência de notificação do cliente.
console.log("ok 5 avisos do painel no aviso padrão");})();

;(function(){const fs=require("fs"),a=require("assert");
const f=fs.readFileSync("src/components/layout/Footer.module.css","utf8"),s=fs.readFileSync("src/components/layout/AppShell.module.css","utf8");
a.ok(/\.footer\.footer\{padding-bottom:22px!important\}/.test(f),"rodapé: sem folga grande embutida");
a.ok(s.includes('[data-dfl-site-shell=true]::after{content:"";display:block;flex:none;height:calc(72px'),"folga da barra de baixo fica uma só vez, no fim da página");
console.log("ok sem sobra preta no rodapé");})();

;(function(){const s=require("fs").readFileSync("src/components/layout/AppShell.module.css","utf8");
const bg=/\.footer\{[^}]*background:(#[0-9a-f]{6})/.exec(require("fs").readFileSync("src/components/layout/Footer.module.css","utf8"))[1];require("assert").ok(s.includes(".shell[data-dfl-site-shell=true]{background:"+bg+"}"),"fim da página na mesma cor do rodapé em todas as rotas");
console.log("ok fim da página no preto do rodapé");})();

;(function(){const fs=require("fs"),a=require("assert");
for(const f of ["src/lib/firebaseAuth.ts","src/lib/firebase.ts"]){const s=fs.readFileSync(f,"utf8");a.ok(/typeof process !== "undefined" && process\.env\.NEXT_PUBLIC_DFL_EMULATOR === "1"/.test(s),f+": emulador só com a variável de teste");}
a.ok(!fs.readFileSync("vercel.json","utf8").includes("NEXT_PUBLIC_DFL_EMULATOR"),"vercel.json não liga o emulador");
console.log("ok emulador de teste só local");})();
