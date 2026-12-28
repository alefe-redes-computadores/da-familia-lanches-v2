"use strict";
// R15 S06: campanha no ar não publica banner que não abre nem botão para área da equipe.
const assert=require("node:assert/strict"),fs=require("node:fs");
const load=require("./lib/ts-module-loader.cjs").loadTs;
const m=load("src/lib/campaignMediaCheck.ts"),v=load("src/lib/visualCampaigns.ts");
const c={id:"a",status:"active",archived:false,destination:"offers",destinationUrl:"",bannerDesktop:"/img/campaign/x.webp",bannerMobile:""};
const probe=(status)=>async()=>({status});
(async()=>{
  assert.equal(await m.unavailableCampaignMedia([c],[],"https://s.test",probe(404)),"CAMPAIGN_IMAGE_UNAVAILABLE");
  assert.equal(await m.unavailableCampaignMedia([c],[],"https://s.test",probe(200)),null);
  assert.equal(await m.unavailableCampaignMedia([c],[c],"https://s.test",probe(404)),null,"o que já estava e não mudou não trava o salvamento");
  assert.equal(await m.unavailableCampaignMedia([{...c,status:"draft"}],[],"https://s.test",probe(404)),null);
  assert.equal(await m.unavailableCampaignMedia([c],[],"https://s.test",async()=>{throw Error("rede")}),null);
  assert.equal(await m.unavailableCampaignMedia([{...c,destination:"url",destinationUrl:"/admin/midia"}],[],"https://s.test",probe(200)),"CAMPAIGN_URL_PRIVATE");
  assert.equal(v.campaignForDisplay({...c,appearance:"details",destination:"url",destinationUrl:"/hml"}).destination,"offers");
  assert.equal(v.campaignForDisplay({...c,appearance:"details",destination:"url",destinationUrl:"/administracao-nao"}).destination,"offers");// R17-S04: página inexistente também não vai ao cliente
  assert.equal(v.privateDestination("/administracao-nao"),false,"prefixo parecido não é área da equipe");
  assert(fs.readFileSync("src/app/api/admin/visual-campaigns/route.ts","utf8").includes("unavailableCampaignMedia("));
  console.log("OK: mídia e destino de campanha");
})();
