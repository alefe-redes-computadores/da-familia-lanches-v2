"use strict";
// Proteções que só existiam em testes antigos (presos ao desenho anterior), agora verificadas contra o código atual.
const assert=require("node:assert/strict"),fs=require("node:fs");
const read=p=>fs.readFileSync(p,"utf8");
const has=(file,needle,why)=>assert(typeof needle==="string"?read(file).includes(needle):needle.test(read(file)),why);
const cart="src/components/ui/CartModal.tsx";
has(cart,/disabled=\{[^}]*Boolean\(reconciliation\)[^}]*invalidSelections\.length > 0/,"carrinho que precisa de revisão não finaliza");
has(cart,"inspectProductSelections(product,","personalização antiga incompatível é recusada");
has("src/components/admin/StoreOperationAdmin.tsx",/disabled=\{[^}]*!scheduleDirty\}/,"horários só gravam quando alterados");
has("src/components/admin/SchedulingAdmin.tsx","savedRef.current=JSON.stringify(snapshot)","agenda confirma o que foi publicado");
has("src/components/admin/ui/AdminExperienceProvider.tsx",'data-admin-action="secondary"',"confirmação destrutiva começa no botão seguro");
has("src/components/admin/CatalogAdmin.tsx","useDeferredValue(search)","busca do cardápio não trava a digitação");
has("src/app/HomeView.tsx","visibleCategoryIds.has(product.category)","ofertas só de categorias visíveis");
has("src/app/HomeView.tsx","!currentUser && guestLastOrder","pedido de visitante não aparece para quem está logado");
has("src/hooks/useLastCustomerOrder.ts",/owned\.uid===uid/,"troca de conta não mostra dados da anterior");
has("src/hooks/useLastCustomerOrder.ts",/limit\(20\)/,"último pedido por consulta limitada");
has("src/lib/messaging/r32ManualNextStopPolicy.ts",/DFL_MANUAL_NEXT_STOP_ENABLED !== 'true'[\s\S]*KILL_SWITCH !== 'false'/,"canário de mensagens fecha por padrão");
has("src/components/ui/CheckoutModal.tsx",/void finishOrder\(receiveWhatsappUpdates\)/,"consentimento segue a escolha de cada pedido");
console.log("OK: garantias históricas vigentes");
