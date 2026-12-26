require("./lib/feature-source.cjs");
"use strict";
// Convergência seletiva (cherry-pick manual de trechos) da engenharia GPT para o checkout + Design DNA do checkout.
const assert=require("node:assert/strict"),fs=require("node:fs");
const r=p=>fs.readFileSync(p,"utf8");
const checkout=r("src/components/ui/CheckoutModal.tsx"),fence=r("src/lib/checkoutAttemptFence.ts"),methods=r("src/lib/checkoutPaymentMethods.ts");
const css=r("src/components/ui/CheckoutModal.module.css"),help=r("src/components/ui/CheckoutAssistHelp.module.css"),picker=r("src/components/ui/DistrictQuickPicker.tsx");
const wf=r(".github/workflows/one-isolated-contracts.yml"),cart=r("src/components/ui/CartModal.tsx");
// 1) recuperação segura: só consome o carrinho do mesmo recibo/sessão/instantâneo
assert(fence.includes("export async function clearRecoveredCheckoutCart"),"cerca exporta a limpeza segura");
assert(checkout.includes("clearRecoveredCheckoutCart(orderAttemptStorageKey,key,readableCartSnapshot,scopeMatches,clearCart)"),"recuperação usa a limpeza segura");
assert(!/recoverAttempt[\s\S]{0,1800}clearCart\(\)/.test(checkout.slice(checkout.indexOf("const recoverAttempt"),checkout.indexOf("const finishOrder"))),"recuperação nunca chama clearCart direto");
assert(checkout.includes("cartPreserved: !recoveredCartCleared"),"tela de sucesso informa se o carrinho foi preservado de verdade");
assert(wf.includes("scripts/one-checkout-recovery.test.mjs"),"contrato de recuperação registrado no CI isolado");
// 2) formas de pagamento: lista única (contrato existente, sem novo meio)
assert(/CHECKOUT_PAYMENT_METHODS=\["pix","cartao","dinheiro"\]/.test(methods),"mesmos 3 meios de pagamento");
// A lista continua única; o que o administrador desligou sai dela (enabledMethods filtra a mesma constante).
assert(checkout.includes("const paymentFacts = usePaymentFacts();")&&checkout.includes("enabledMethods(paymentFacts)")&&checkout.includes('categorySentence(paymentFacts, "brand")')&&checkout.includes("paymentOptions.map")&&checkout.includes("CHECKOUT_PAYMENT_LABELS[method]"),"checkout usa a lista única");
assert(!checkout.includes('(["pix", "cartao", "dinheiro"] as PaymentMethod[])'),"sem lista duplicada de pagamentos");
// 3) cardápio/preço mudou: recarrega o catálogo público (autoridade única)
assert(/PRICE_CHANGED[\s\S]{0,700}reloadPublicCatalog\(\)/.test(checkout),"preço mudou recarrega o catálogo");
// 4) Design DNA: ação secundária discreta, ajuda sem caixa, avisos em lista plana, ajuda do bairro sem repetição
assert(checkout.includes('title={scheduledFor?`Agendado:')&&checkout.includes('"Receber assim que estiver pronto"'),"agendamento é uma linha contextual discreta");
assert(help.includes("border:0;border-top:1px solid")&&help.includes("background:transparent"),"ajuda do checkout sem caixa própria");
assert(css.includes(".r35NotificationChoice{padding:4px 0 0;border:0"),"avisos do pedido sem caixa dentro de caixa");
assert(!picker.includes("Digite qualquer parte do nome"),"ajuda do bairro não se repete");
assert(checkout.includes("Pode digitar só parte do nome"),"uma ajuda do bairro permanece");
// 5) manutenção: um único aviso na sacola
assert(cart.includes('shopStatus.mode==="test_open"&&!catalogNotice&&'),"aviso de manutenção não duplica");
// 5b) ação coerente com o estado: visitante em manutenção não vê "Continuar" disponível
assert(cart.includes('"Pedidos indisponíveis no momento"')&&cart.includes('shopStatus.mode==="test_open" && !currentUser)}'),"finalizar bloqueado em manutenção para visitante");
// 5c) revisão enxuta: sem eyebrow em caixa alta, sem frase redundante, sem cartão "tudo pronto" quando nada a corrigir, telefone != consentimento
assert(!checkout.includes("CONFIRA SUA ESCOLHA")&&!checkout.includes("Confira produtos, quantidades e adicionais antes de confirmar."),"revisão sem texto redundante");
assert(checkout.includes("{(!finalReview.ready||orderOutcomeUncertain)&&<section"),"cartão de verificação só aparece quando há algo a corrigir");
assert(checkout.includes('<DflField label="Telefone" hint="Para falarmos sobre o pedido. Os avisos você escolhe no fim."'),"telefone de contato distinto do consentimento de avisos");
assert(!css.includes("text-transform:uppercase;letter-spacing:.05em"),"rótulos do formulário não usam caixa alta; campos vêm de DflForm");
assert(checkout.includes('from "@/components/ui/form/DflForm"')&&checkout.includes("<DflSegmented")&&checkout.includes("<DflStepper")&&checkout.includes("<DflFooterBar"),"etapa 1 usa as primitivas compartilhadas");
// 6) fonte mínima 12px nos acréscimos
for(const block of [css.slice(css.indexOf("/* ONE: ações secundárias")),help.slice(help.indexOf("/* ONE: ajuda"))])for(const m of block.matchAll(/font-size:(\d+(?:\.\d+)?)px/g))assert(Number(m[1])>=12,"fonte mínima 12px");
console.log("Convergência de checkout GPT→Site e Design DNA: contratos verificados; nenhum pedido real.");
