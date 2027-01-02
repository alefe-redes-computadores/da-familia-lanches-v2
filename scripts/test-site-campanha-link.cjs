"use strict";
// R17-S04: o botão da campanha só leva a página que o cliente abre.
const assert=require("node:assert/strict"),{loadTs}=require("./lib/ts-module-loader.cjs");
const v=loadTs("src/lib/visualCampaigns.ts");
for(const ok of ["/","/nossa-familia","/nossa-familia/","/atualizacoes?x=1","/lanches/uai","/p/abc123"])assert(v.customerPagePath(ok),ok);
for(const bad of ["","/combos","/ofertas","/admin","/api/x","/hml","//fora.example","https://fora.example","/img/x.webp"])assert(!v.customerPagePath(bad),bad);
const campaign={...v.DEFAULT_VISUAL_CAMPAIGNS[0],destination:"url",destinationUrl:"/combos",status:"active"};
assert.equal(v.campaignForDisplay(campaign).destination,"offers","link inválido já salvo abre as ofertas, nunca uma página de erro");
(async()=>{
  const m=loadTs("src/lib/campaignMediaCheck.ts");
  const probe=async()=>({status:200});
  assert.equal(await m.unavailableCampaignMedia([campaign],[],"https://x.invalid",probe),"CAMPAIGN_URL_MISSING");
  assert.equal(await m.unavailableCampaignMedia([campaign],[campaign],"https://x.invalid",probe),null,"campanha antiga não trava o salvar das outras");
  console.log("OK: link de campanha");
})().catch(e=>{console.error(e);process.exit(1)});
// Preço escrito no anúncio que não existe no cardápio é apontado ao dono.
const priced={...v.DEFAULT_VISUAL_CAMPAIGNS[0],headline:"Combo por R$ 49,99",subtitle:"de R$52,00 por R$ 41,99"};
assert.deepEqual(v.campaignTextPrices(priced,[{price:41.99,oldPrice:52}]),["R$ 49,99"]);
assert.deepEqual(v.campaignTextPrices(priced,[]),[],"sem cardápio confirmado não acusa nada");
