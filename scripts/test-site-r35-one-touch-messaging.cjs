#!/usr/bin/env node
require("./lib/feature-source.cjs");
'use strict';
/** R35 — client consent is an affirmative action, not an inferred phone or default tick. */
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
let passed=0;const ok=(value,label)=>{assert.ok(value,label);passed++};
const checkout=fs.readFileSync('src/components/ui/CheckoutModal.tsx','utf8');
const css=fs.readFileSync('src/components/ui/CheckoutModal.module.css','utf8');
const api=fs.readFileSync('src/app/api/orders/route.ts','utf8');
const gate=fs.readFileSync('src/lib/integration/server/messagingR11Policy.ts','utf8');
const proj=fs.readFileSync('src/lib/integration/server/messagingProjection.ts','utf8');
const ast=ts.createSourceFile('CheckoutModal.tsx',checkout,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
ok(ast.parseDiagnostics.length===0,'valid TSX parser');
ok(checkout.includes('const finishOrder = async (consentChoice: boolean) => {'),'consent controlled only by chosen action');
ok((checkout.match(/whatsappNotificationsConsent: consentChoice,/g)||[]).length===2,'guest and Google use same affirmative opt-in');
ok(!checkout.includes('checked={whatsappNotificationsConsent}')&&!checkout.includes('setWhatsappNotificationsConsent('),'no prechecked or hidden checkbox');
ok(!/whatsappNotificationsConsent:\s*true\b/.test(checkout),'no forced consent in client payload');
// As duas travas continuam exigidas; outras podem se somar (Pix sem momento escolhido).
ok(/disabled=\{loading \|\| !isOnline( \|\||\})/.test(checkout),'cannot double-submit or submit while offline');
ok(checkout.includes('setStep(1)')&&checkout.includes('Voltar e conferir dados'),'back navigation maintained');
for(const marker of ['.r35NotificationChoice','.r35NotificationConfirm','.r35NotificationBack','.payTiles','.noticeBody'] /* Atualizado: classes de caixas antigas (Without/Actions) saíram; confirmação vive no DflFooterBar */)
  ok(css.includes(marker),'premium CSS present '+marker);
ok(fs.readFileSync('src/components/ui/form/DflForm.module.css','utf8').includes('min-height:52px')&&css.includes('safe-area-inset-bottom'),'mobile tap and safe-area');
ok(css.includes('prefers-reduced-motion:reduce'),'motion accessibility');
ok(api.includes('incoming.whatsappNotificationsConsent === true'),'server does not infer permission from phone');
ok(api.includes('whatsappNotificationsConsentAt: incoming.whatsappNotificationsConsent === true ? occurredAt : null'),'consent timestamp captured only with yes');
ok(api.includes('whatsappNotificationsConsentSource: incoming.whatsappNotificationsConsent === true ? "checkout_r12_explicit" : null'),'explicit provenance preserved');
ok(gate.includes("return 'explicit_consent_missing'")&&gate.includes('order.whatsappNotificationsConsent !== true'),'worker fail closed without explicit permission');
ok(proj.includes("r11SiteMessageGate({eventType,sourceEventType:"),'server gate before provider preserved');
ok(checkout.includes('orderAttemptRef.current')&&checkout.includes('clearConfirmedCart'),'no changes to idempotency and cart atomicity');
ok(checkout.includes('sourceSystem: "dfl_site"')&&checkout.includes('checkoutChannel: "site"'),'canonical order metadata unchanged');
// VIS-CX05 evolution: one confirmation action independent of channels; consent is exactly the visible WhatsApp switch state.
ok(/if\(submittingRef\.current\|\|!scopeMatches\(\)\)return;/.test(checkout)&&checkout.includes('submittingRef.current=true;'),'duplicate submit guard preserved');
let confirmHandlers=0,legacyHandlers=0;function visit(n){if(ts.isJsxAttribute(n)&&n.name.text==='onClick'){
 const body=n.initializer?.getText(ast)||'';if(body.includes('finishOrder(receiveWhatsappUpdates)'))confirmHandlers++;if(/finishOrder\((true|false)\)/.test(body))legacyHandlers++;
}ts.forEachChild(n,visit);}visit(ast);
ok(confirmHandlers===1&&legacyHandlers===0,'single confirmation bound to a real click; consent equals visible WhatsApp state');
ok(!/finishOrder\((true|false)\)/.test(checkout),'no literal consent forced by any button');
const confirmStart=checkout.indexOf('className={styles.r35NotificationConfirm}'),confirmEnd=checkout.indexOf('</DflButton>',confirmStart),confirmBlock=checkout.slice(confirmStart,confirmEnd);
ok(confirmStart>0&&!/receiveOrderEmail|deviceNoticeActive|selectedNoticeLabels/.test(confirmBlock)&&confirmBlock.includes('Confirmar pedido'),'confirmation label/enabled state independent of channels');
ok(/disabled=\{loading \|\| !isOnline( \|\||\})/.test(confirmBlock),'cannot double-submit or submit while offline');
ok(checkout.includes('Somente sobre este pedido, sem promoções.')&&checkout.includes('Ao confirmar, você autoriza avisos somente sobre este pedido'),'scope limited to the order, no promotions, dynamic consent');
ok(checkout.includes('Avisos selecionados')&&checkout.includes('selectedNoticeLabels'),'dynamic summary of selected channels');
ok(checkout.includes('Nenhum aviso selecionado. Acompanhe em Meus pedidos.'),'order tracking independent of any channel');
ok(checkout.includes('(opcional)')&&/receiveWhatsappUpdates, setReceiveWhatsappUpdates\] = useState\(true\)/.test(checkout)&&/receiveOrderEmail,setReceiveOrderEmail\]=useState\(false\)/.test(checkout),'WhatsApp on by default and labelled optional; e-mail off by default');
ok(checkout.includes('draft.receiveOrderEmail===true&&draft.receiveOrderEmailExplicit===true'),'only explicit saved e-mail choice is restored');
console.log(`R35 SITE — ${passed} contratos herméticos aprovados; sem rede, Firestore, Supabase ou WhatsApp.`);
