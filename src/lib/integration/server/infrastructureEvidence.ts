import "server-only";
import {adminDb} from "@/lib/integration/server/admin";
import {orderMailEnabled, retentionConfig, EMAIL_LIMITS} from "@/lib/customerEmail/policy";
import {pushConfig} from "@/lib/customerPush/policy";
import {r2Config,configuredCdnOrigin} from "@/lib/integration/server/r2Media";

const HOUR=3600000;
type State="verified"|"stale"|"unknown"|"configured"|"disabled"|"review";
type Evidence={id:string;label:string;state:State;detail:string;observedAt?:string};
const count=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0?x:null;
function quota(data:Record<string,unknown>|undefined,exists:boolean,field:string,limit:number){
 const n=exists?count(data?.[field]??0):0;
 return n===null?{state:"unknown" as const,text:"Contador inválido"}:{state:n>=limit?"review" as const:"verified" as const,text:n+" / "+limit+" reservas locais"};
}
export async function readInfrastructureEvidence(now=new Date()){
 const utc=now.toISOString();
 // Explicit operator action only, three bounded document reads; no rebuilds,
 // no provider probes, credentials, customer records, messages or mutations.
 const docs=["public_materialized/catalog_v1","customer_email_budget_v1/"+utc.slice(0,10),"customer_email_budget_v1/month-"+utc.slice(0,7)];
 const results=await Promise.allSettled(docs.map(p=>adminDb.doc(p).get()));
 const catalog=results[0];
 const rows:Evidence[]=[];
 if(catalog.status==="fulfilled"){
  const snap=catalog.value,data=snap.data(),date=Date.parse(String(data?.generatedAt??"")),age=now.getTime()-date;
  const valid=snap.exists&&Array.isArray(data?.products)&&Array.isArray(data?.categories)&&Array.isArray(data?.addons)&&Number.isFinite(date)&&age>=0;
  rows.push({id:"catalog",label:"Catálogo materializado",state:valid?(age<HOUR?"verified":"stale"):"unknown",detail:valid?(age<HOUR?"Fotografia disponível; leitura confirmada.":"Fotografia com mais de uma hora."):"Sem fotografia válida.",...(valid?{observedAt:new Date(date).toISOString()}:{})});
 }else rows.push({id:"catalog",label:"Catálogo materializado",state:"unknown",detail:"Leitura indisponível."});
 for(const [i,label,id,limit] of [[1,"E-mail · dia UTC","email-day",EMAIL_LIMITS.day],[2,"E-mail · mês UTC","email-month",EMAIL_LIMITS.month]] as const){
  const r=results[i];
  if(r.status==="fulfilled"){const q=quota(r.value.data(),r.value.exists,"reserved",limit);rows.push({id,label,state:q.state,detail:q.text+"; não é saldo do provedor.",observedAt:utc});}
  else rows.push({id,label,state:"unknown",detail:"Contador indisponível."});
 }
 const env=process.env;
 const channel=(id:string,label:string,enabled:boolean,detail:string):Evidence=>({id,label,state:enabled?"configured":"disabled",detail:enabled?detail:"Desativado ou configuração incompleta."});
 rows.push(channel("email","E-mail transacional",orderMailEnabled(env),"Habilitado no Site; entrega real não aferida."));
 rows.push(channel("retention","Campanha de retorno",!!retentionConfig(env),"Configuração válida; concessões não aferidas."));
 const push=pushConfig(env);
 rows.push(channel("push","Notificações do cliente",!!push,push?.pilotOnly?"Piloto restrito; recebimento físico não aferido.":"Canal geral configurado; recebimento físico não aferido."));
 rows.push(channel("media","R2 · mídia pública",env.DFL_R2_MEDIA_ENABLED==="true"&&!!r2Config(env),"Configuração presente; redundância real requer evidência externa."));
 rows.push(channel("cdn","CDN de mídia",env.DFL_R2_CDN_ENABLED==="true"&&!!configuredCdnOrigin(env),"Configuração presente; cache e entrega real não aferidos."));
 rows.push({id:"external",label:"VPS, backups e recuperação",state:"unknown",detail:"Sem recibo atualizado do monitor externo nesta consulta. Não constitui aprovação de backup."});
 rows.push({id:"quota",label:"Cota de deploys",state:"unknown",detail:"Consultar Quota Guardian; contador oficial não acessível por este endpoint."});
 return {ok:true as const,checkedAt:utc,rows,scope:"bounded_read_only" as const,providerHealthVerified:false as const};
}
