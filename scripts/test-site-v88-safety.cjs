require("./lib/feature-source.cjs");
"use strict";
const fs=require('node:fs'), assert=require('node:assert/strict'), vm=require('node:vm'),ts=require('typescript');
const source=fs.readFileSync('src/lib/checkoutFallbackSafety.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
assert.equal(js.diagnostics?.filter(x=>x.category===1).length,0,'Helper TS sem diagnosticos');
const sandbox={exports:{}}; vm.runInNewContext(js.outputText,sandbox);
const can=sandbox.exports.canOfferManualOrderFallback;
assert.equal(typeof can,'function');
for(const code of ['ORDER_TIMEOUT','ORDER_NETWORK','IDEMPOTENCY_CONFLICT','IDEMPOTENCY_REQUIRED','PRICE_CHANGED','DELIVERY_CHANGED','PRODUCT_UNAVAILABLE','ADDON_SELECTION_INVALID','SCHEDULE_REQUIRED','', 'UNKNOWN_ERROR','COUPON_EXPIRED','SERVICE_BUSY','SERVICE_UNAVAILABLE']) assert.equal(can(code),false,`Fallback proibido: ${code}`);
for(const code of ['SERVICE_CONFIG']) assert.equal(can(code),true,`Recusa explicita: ${code}`);
const checkout=fs.readFileSync('src/components/ui/CheckoutModal.tsx','utf8');
// Extract and execute the actual predicate used to generate the manual fallback.
// Keep the original refusal policy and require the three independent continuity guards.
const match=checkout.match(/setFallbackWhatsAppUrl\((canOfferManualOrderFallback\(code\)[^\n]*?) \? businessWhatsAppUrl\(fallbackMessage\) : ""\);/);
assert.ok(match,'Usa politica no fluxo real');
const predicate=vm.runInNewContext('(canOfferManualOrderFallback,code,orderAttemptRef,readLegacyCheckoutAttempt,orderAttemptStorageKey,hasUnresolvedCheckoutFence)=>('+match[1]+')');
for(const code of ['SERVICE_CONFIG','ORDER_TIMEOUT','ORDER_NETWORK','IDEMPOTENCY_CONFLICT','PRICE_CHANGED','UNKNOWN_ERROR']){
  for(const current of [false,true])for(const legacy of [false,true])for(const journal of [false,true]){
    assert.equal(predicate(can,code,{current:current?'synthetic-key':''},()=>legacy?'synthetic-legacy':null,'synthetic-scope',()=>journal),
      code==='SERVICE_CONFIG'&&!current&&!legacy&&!journal,
      'Fallback real: '+JSON.stringify({code,current,legacy,journal}));
  }
}
assert.ok(checkout.includes('!orderOutcomeUncertain && fallbackWhatsAppUrl && !orderAttemptRef.current && !hasUnresolvedCheckoutFence()'),'Contingencia visual tambem protegida');
assert.ok(checkout.includes('clientRequestId: orderAttemptRef.current'),'Idempotencia preservada');
assert.ok(checkout.includes('clearConfirmedCart()'),'Carrinho apenas apos confirmacao');
assert.ok(checkout.includes('ORDER_TIMEOUT')&&checkout.includes('ORDER_NETWORK'),'Feedback de pedido incerto');
console.log('V88 SEGURANCA CHECKOUT — contratos originais + 48 cenarios de contingencia OK');
