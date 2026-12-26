require("./lib/feature-source.cjs");
'use strict';
/** DC13: Meta Pixel desligado por padrao, so com ID configurado + aceite, sem dado pessoal. Sem rede. */
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'DC13: '+l);n++;console.log('OK DC13:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const js=ts.transpileModule(src('src/lib/metaPixel.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function load(id,consent){
  const store={};if(consent)store['dfl-ads-consent-v1']=consent;
  const appended=[];const calls=[];
  global.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=v}};
  global.window={dispatchEvent(){},fbq:undefined};
  global.CustomEvent=class{constructor(t,o){this.type=t;this.detail=o&&o.detail}};
  global.document={createElement:()=>({}),head:{appendChild:s=>appended.push(s.src)}};
  const prev=process.env.NEXT_PUBLIC_META_PIXEL_ID;if(id===undefined)delete process.env.NEXT_PUBLIC_META_PIXEL_ID;else process.env.NEXT_PUBLIC_META_PIXEL_ID=id;
  const mod={exports:{}};new Function('module','exports','process',js)(mod,mod.exports,process);
  if(prev===undefined)delete process.env.NEXT_PUBLIC_META_PIXEL_ID;else process.env.NEXT_PUBLIC_META_PIXEL_ID=prev;
  return {M:mod.exports,appended,store};
}
let t=load(undefined,'granted');
ok(!t.M.metaPixelConfigured()&&t.M.loadMetaPixel()===false&&t.appended.length===0,'sem ID configurado: nada carrega, mesmo com aceite');
t=load('abc','granted');ok(!t.M.metaPixelConfigured(),'ID invalido e ignorado');
t=load('123456789012345',null);t.M.trackPixel('PageView');ok(t.appended.length===0&&!global.window.fbq,'com ID mas sem aceite: nada carrega');
t=load('123456789012345','denied');t.M.trackPixel('PageView');ok(t.appended.length===0,'recusou: nada carrega');
t=load('123456789012345','granted');t.M.trackPixel('ViewContent',{content_ids:['combo-bitela-oferta'],content_name:'Bitela',phone:'34999999999',email:'a@b.c',value:72.99});
ok(t.appended.length===1&&t.appended[0]==='https://connect.facebook.net/en_US/fbevents.js','com ID e aceite: carrega o script oficial uma vez');
t.M.trackPixel('PageView');ok(t.appended.length===1,'nao carrega duas vezes');
const q=global.window.fbq.queue;
ok(q.some(a=>a[0]==='set'&&a[1]==='autoConfig'&&a[2]===false),'correspondencia avancada automatica desligada');
const view=q.find(a=>a[0]==='track'&&a[1]==='ViewContent');
ok(view&&JSON.stringify(Object.keys(view[2]).sort())==='["content_ids","content_name"]','so parametros genericos de catalogo seguem');
ok(!JSON.stringify(q).match(/34999999999|a@b\.c|72\.99/),'telefone, e-mail e valor nunca vao');
ok(JSON.stringify(t.M.safePixelParams({content_ids:[1,'x'],content_type:'product',order:{total:1}}))==='{"content_ids":["x"],"content_type":"product"}','filtro descarta o que nao esta na lista');
// ligacoes
const banner=src('src/components/ui/PrivacyBanner.tsx');
ok(/Só o necessário/.test(banner)&&/Aceitar medição/.test(banner)&&/writeAdsConsent\("denied"\)/.test(banner)&&/writeAdsConsent\("granted"\)/.test(banner),'aviso oferece aceitar e recusar com o mesmo destaque de escolha');
ok(/Usamos apenas o necessário/.test(banner),'sem pixel o aviso continua igual ao de hoje');
const shell=src('src/components/layout/AppShell.tsx');
ok(shell.indexOf('<MetaPixelRuntime />')>shell.indexOf('if (isAdmin)'),'painel administrativo nunca carrega o pixel');
ok(!/fbq|facebook/i.test(src('src/components/ui/CheckoutModal.tsx')+src('src/app/api/orders/route.ts')+src('src/components/ui/OrderSuccessModal.tsx')),'checkout e pedidos nao tem nenhuma chamada do pixel (compra medida so pelo sistema proprio)');
ok(/connect\.facebook\.net/.test(src('next.config.ts')),'politica de seguranca (modo relatorio) prevê o dominio');
ok(/Medição de anúncios \(opcional\)/.test(src('src/app/privacidade/page.tsx')),'politica de privacidade descreve a medicao');
ok(/trackPixel\("ViewContent"/.test(src('src/components/product/CampaignLinkContext.tsx')),'link de campanha envia so a visita do produto');
console.log(`DC13 Meta Pixel: ${n} contratos OK`);
