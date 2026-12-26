export type StoreMode="auto"|"force_open"|"force_closed"|"test_open"|"platforms_pickup_only";
export type DayKey="sun"|"mon"|"tue"|"wed"|"thu"|"fri"|"sat";
export type DaySchedule={enabled:boolean;open:string;close:string};
export type StoreException={date:string;closed:boolean;open?:string;close?:string;label?:string};
export type OperationalNoticeKind="reduced"|"extended"|"last_route"|"pickup"|"return"|"neutral";
export type OperationalNotice={kind:OperationalNoticeKind;startsAt:number;expiresAt:number;mode?:StoreMode;title?:string;support?:string;image?:string;neutralImageApproved?:true};
/** Only safe editorial phrases can override the title. Operational facts always remain visible. */
export const OPERATIONAL_EDITORIAL_TITLES:Record<OperationalNoticeKind,readonly string[]>={
 reduced:["Preparo com previsão reduzida","Menor previsão de preparo"],
 extended:["Prazo de preparo maior","Atenção ao prazo de preparo"],
 last_route:["Última rota de entregas","Janela final de entregas confirmada"],
 pickup:["Retirada no balcão","Prefere retirar seu pedido?"],
 return:["Próximo atendimento","Nosso próximo expediente"],
 neutral:["Da Família Lanches","Aqui o sabor é de casa"]
};
export const OPERATIONAL_EDITORIAL_SUPPORT=["","Obrigado pela compreensão.","Aqui o sabor é de casa.","Estamos à disposição para atender você."] as const;
export function operationalNoticeMaxMinutes(kind:OperationalNoticeKind){return kind==="last_route"?15:kind==="reduced"?30:60;}
export type StoreSettings={mode:StoreMode;timezone:string;schedule:Record<DayKey,DaySchedule>;exceptions:StoreException[];testAllowedEmails:string[];platformReplyEnabled?:boolean;platformReplyDelaySeconds?:0|10|30;operationalNotice?:OperationalNotice|null};

export const DAYS:Array<{key:DayKey;label:string}>=[
 {key:"sun",label:"Domingo"},{key:"mon",label:"Segunda"},{key:"tue",label:"Terça"},
 {key:"wed",label:"Quarta"},{key:"thu",label:"Quinta"},{key:"fri",label:"Sexta"},{key:"sat",label:"Sábado"}
];
export const DEFAULT_STORE_SETTINGS:StoreSettings={mode:"auto",timezone:"America/Sao_Paulo",schedule:{
// Horário regular autorizado pelo proprietário (21/12/2026): qui–dom 18h–23h; seg–qua fechado. É só o ponto de partida:
// a autoridade é a configuração do Admin (dias, exceções e feriados), que pode voltar a quarta–segunda sem mexer no código.
 sun:{enabled:true,open:"18:00",close:"23:00"},mon:{enabled:false,open:"18:00",close:"23:00"},
 tue:{enabled:false,open:"18:00",close:"23:00"},wed:{enabled:false,open:"18:00",close:"23:00"},
 thu:{enabled:true,open:"18:00",close:"23:00"},fri:{enabled:true,open:"18:00",close:"23:00"},
 sat:{enabled:true,open:"18:00",close:"23:00"}},exceptions:[],testAllowedEmails:[]};

const time=(v:unknown):v is string=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const mins=(v:string)=>{const [h,m]=v.split(":").map(Number);return h*60+m};

export function normalizeOperationalNotice(raw:unknown):OperationalNotice|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;
 if(typeof r.kind!=="string"||!Object.prototype.hasOwnProperty.call(OPERATIONAL_EDITORIAL_TITLES,r.kind))return null;
 const kind=r.kind as OperationalNoticeKind;
 if(typeof r.startsAt!=="number"||typeof r.expiresAt!=="number"||!Number.isSafeInteger(r.startsAt)||!Number.isSafeInteger(r.expiresAt)||r.startsAt<=0||r.expiresAt<=r.startsAt)return null;
 const max=operationalNoticeMaxMinutes(kind)*60000;
 if(r.expiresAt-r.startsAt>max)return null;
 return{kind,startsAt:r.startsAt,expiresAt:r.expiresAt,...(r.mode==="auto"||r.mode==="force_open"||r.mode==="platforms_pickup_only"?{mode:r.mode}:{}),...(typeof r.title==="string"&&OPERATIONAL_EDITORIAL_TITLES[kind].includes(r.title)?{title:r.title}:{}),...(typeof r.support==="string"&&r.support&&OPERATIONAL_EDITORIAL_SUPPORT.some(text=>text===r.support)?{support:r.support}:{}),...(r.neutralImageApproved===true&&typeof r.image==="string"&&r.image.length>0&&r.image.length<=420?{image:r.image,neutralImageApproved:true as const}:{})};
}
type NoticeStatus={confirmed?:boolean;isOpen:boolean;mode?:string;source?:string;nextOpenLabel?:string;operationalNotice?:OperationalNotice|null;publicSchedule?:Pick<StoreSettings,"schedule"|"exceptions">&{timezone?:string}};
type ResolvedOperationalNotice={kind:OperationalNoticeKind;title:string;description:string;support?:string;image?:string};
/** Presentation only; the commercial/checkout authority is unchanged. */
export function resolveOperationalNotice(status:NoticeStatus,now=Date.now()):ResolvedOperationalNotice|null{
 if(status.confirmed!==true||status.mode==="test_open"||status.mode==="force_closed"||status.mode==="platforms_pickup_only")return null;
 // Re-evaluate the SAME confirmed agenda at local time; no new reader or calendar.
 if(status.publicSchedule&&status.mode==="auto"){
  const settings=normalizeStoreSettings({...status.publicSchedule,mode:status.mode});
  status={...status,...evaluateStoreStatus(settings,new Date(now))};
 }
 const notice=normalizeOperationalNotice(status.operationalNotice);
 const live=notice&&now>=notice.startsAt&&now<notice.expiresAt&&(!notice.mode||notice.mode===status.mode)?notice:null;
 const resolve=(kind:OperationalNoticeKind,description:string):ResolvedOperationalNotice=>{
  const editorial=live?.kind===kind?live:null;
  return{kind,title:editorial?.title??OPERATIONAL_EDITORIAL_TITLES[kind][0],description,...(editorial?.support?{support:editorial.support}:{}),...(editorial?.neutralImageApproved&&editorial.image?{image:editorial.image}:{})};
 };
 if(!status.isOpen)return status.nextOpenLabel?resolve("return",`Abertura prevista ${status.nextOpenLabel}. Já dá para agendar.`):null;
 if(!live)return null;
 switch(live.kind){
  case "last_route":return resolve(live.kind,"A equipe confirmou a janela final de entregas. Confira a disponibilidade ao fazer seu pedido.");
  case "reduced":return resolve(live.kind,"A cozinha informou um prazo de preparo menor que o habitual. O tempo final depende do seu pedido.");
  case "extended":return resolve(live.kind,"A cozinha informou um prazo acima do habitual. Obrigado pela compreensão.");
  case "pickup":return resolve(live.kind,"Você também pode retirar seu pedido na loja, sem taxa de entrega.");
  case "neutral":return resolve(live.kind,"Confira o cardápio e as modalidades disponíveis para seu pedido.");
  default:return null;
 }
}
/** Validate a new announcement against the actual store state at commit time. */
export function prepareOperationalNotice(settings:StoreSettings,input:{kind:OperationalNoticeKind;minutes:number;title?:string;support?:string;image?:string;neutralImageApproved?:boolean},now=Date.now()){
 if(!Number.isInteger(input.minutes)||input.minutes<1||input.minutes>operationalNoticeMaxMinutes(input.kind))return null;
 const notice=normalizeOperationalNotice({kind:input.kind,startsAt:now,expiresAt:now+input.minutes*60000,mode:settings.mode,title:input.title,support:input.support,image:input.image,neutralImageApproved:input.neutralImageApproved});
 if(!notice)return null;
 const view=resolveOperationalNotice({...evaluateStoreStatus(settings,new Date(now)),confirmed:true,operationalNotice:notice},now);
 return view?.kind===input.kind?notice:null;
}
/** Facts for public Q&A require explicit data, never the normalization defaults. */
export function hasPublishedStoreAuthority(raw:unknown):boolean {
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const r=raw as Record<string,unknown>;
 if(r.mode==="force_open"||r.mode==="force_closed"||r.mode==="test_open"||
    (r.mode===undefined&&typeof r.isOpen==="boolean"))return true;
 if(r.mode!==undefined&&r.mode!=="auto"&&r.mode!=="platforms_pickup_only")return false;
 if(!r.schedule||typeof r.schedule!=="object"||Array.isArray(r.schedule))return false;
 const schedule=r.schedule as Record<string,unknown>;
 return DAYS.every(({key})=>{
  const day=schedule[key];
  if(!day||typeof day!=="object"||Array.isArray(day))return false;
  const d=day as Record<string,unknown>;
  return typeof d.enabled==="boolean"&&time(d.open)&&time(d.close);
 });
}
export function normalizeStoreSettings(raw:unknown):StoreSettings{
 const o=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
 const rs=o.schedule&&typeof o.schedule==="object"?o.schedule as Record<string,unknown>:{};
 const schedule={...DEFAULT_STORE_SETTINGS.schedule};
 for(const {key} of DAYS){const d=rs[key]&&typeof rs[key]==="object"?rs[key] as Record<string,unknown>:{};
  schedule[key]={enabled:typeof d.enabled==="boolean"?d.enabled:schedule[key].enabled,open:time(d.open)?d.open:schedule[key].open,close:time(d.close)?d.close:schedule[key].close};}
 const exceptions=Array.isArray(o.exceptions)?o.exceptions.flatMap((v):StoreException[]=>{if(!v||typeof v!=="object")return[];const e=v as Record<string,unknown>;
  if(typeof e.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(e.date))return[];
  return[{date:e.date,closed:e.closed===true,...(time(e.open)?{open:e.open}:{}),...(time(e.close)?{close:e.close}:{}),...(typeof e.label==="string"?{label:e.label.trim()}:{})}]}):[];
 const mode: StoreMode = o.mode==="force_open"||o.mode==="force_closed"||o.mode==="test_open"||o.mode==="platforms_pickup_only"||o.mode==="auto"?o.mode:(typeof o.isOpen==="boolean"?(o.isOpen?"force_open":"force_closed"):"auto");
 const testAllowedEmails=Array.isArray(o.testAllowedEmails)?[...new Set(o.testAllowedEmails.map(v=>String(v??"").trim().toLowerCase()).filter(v=>v&&v.includes("@")))]:[];
 return{mode,timezone:typeof o.timezone==="string"&&o.timezone?o.timezone:DEFAULT_STORE_SETTINGS.timezone,schedule,exceptions,testAllowedEmails,platformReplyEnabled:o.platformReplyEnabled!==false,platformReplyDelaySeconds:o.platformReplyDelaySeconds===0||o.platformReplyDelaySeconds===30?o.platformReplyDelaySeconds:10,...(o.operationalNotice!==undefined?{operationalNotice:normalizeOperationalNotice(o.operationalNotice)}:{})};
}
// Criar um formatador custa caro no celular; um por fuso basta (a vitrine recalcula o estado muitas vezes).
const zoneFormatters=new Map<string,Intl.DateTimeFormat>();
const zoneFormatter=(tz:string)=>{let f=zoneFormatters.get(tz);if(!f){f=new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});zoneFormatters.set(tz,f);}return f;};
function readParts(date:Date,tz:string){const f=zoneFormatter(tz);
 const p=Object.fromEntries(f.formatToParts(date).map(x=>[x.type,x.value]));const map:Record<string,DayKey>={Sun:"sun",Mon:"mon",Tue:"tue",Wed:"wed",Thu:"thu",Fri:"fri",Sat:"sat"};
 return{date:`${p.year}-${p.month}-${p.day}`,day:map[p.weekday]??"sun",minutes:Number(p.hour)*60+Number(p.minute)};}
// O resultado só muda a cada minuto; a busca da próxima abertura repete os mesmos dias muitas vezes.
const partsCache=new Map<string,ReturnType<typeof readParts>>();
function parts(date:Date,tz:string){const key=`${tz}|${Math.floor(date.getTime()/60000)}`;let value=partsCache.get(key);if(!value){if(partsCache.size>400)partsCache.clear();value=readParts(date,tz);partsCache.set(key,value);}return value;}
function nextOpen(s:StoreSettings,now:Date){const current=parts(now,s.timezone);for(let i=0;i<=31;i++){const p=parts(new Date(now.getTime()+i*86400000),s.timezone);const ex=s.exceptions.find(e=>e.date===p.date);if(ex?.closed)continue;
 const d=s.schedule[p.day],open=ex?.open??d.open,enabled=ex?.open&&ex?.close?true:d.enabled;if(!enabled)continue;if(i===0&&current.minutes>=mins(open))continue;
 if(i===0)return`hoje às ${open}`;if(i===1)return`amanhã às ${open}`;if(i>=7)return`${p.date.slice(8,10)}/${p.date.slice(5,7)} às ${open}`;return`${DAYS.find(x=>x.key===p.day)?.label.toLowerCase()} às ${open}`;}return undefined;}
export type StoreEvaluation={isOpen:boolean;message:string;mode:StoreSettings["mode"];source:"manual"|"exception"|"schedule";nextOpenLabel?:string;nextCloseLabel?:string;outsideHours?:boolean};
export function evaluateStoreStatus(s:StoreSettings,now=new Date()):StoreEvaluation{
 if(s.mode==="force_open"){const outsideHours=!evaluateStoreStatus({...s,mode:"auto"},now).isOpen;return{isOpen:true,message:outsideHours?"Aberto excepcionalmente":"Aberto agora",mode:s.mode,source:"manual" as const,outsideHours};}
 if(s.mode==="force_closed")return{isOpen:false,message:"Fechado temporariamente",mode:s.mode,source:"manual" as const};
 if(s.mode==="test_open")return{isOpen:false,message:"Loja em manutenção • pedidos indisponíveis",mode:s.mode,source:"manual" as const};
 const p=parts(now,s.timezone),ex=s.exceptions.find(e=>e.date===p.date);
 if(ex?.closed)return{isOpen:false,message:ex.label||"Fechado excepcionalmente",nextOpenLabel:nextOpen(s,now),mode:s.mode,source:"exception" as const};
 const d=s.schedule[p.day],open=ex?.open??d.open,close=ex?.close??d.close,enabled=ex?.open&&ex?.close?true:d.enabled;
 const openMin=mins(open),closeMin=mins(close);
 // R77: janela que ultrapassa meia-noite pertence ao DIA DA ABERTURA,
 // nunca abre artificialmente o proximo dia antes de seu proprio expediente.
 const openFromToday=Boolean(enabled)&&(p.minutes>=openMin)&&(closeMin<=openMin||p.minutes<closeMin);
 const yesterday=new Date(`${p.date}T12:00:00Z`);yesterday.setUTCDate(yesterday.getUTCDate()-1);
 const previousISO=yesterday.toISOString().slice(0,10),previousDay=DAYS[yesterday.getUTCDay()].key;
 const prevEx=s.exceptions.find(e=>e.date===previousISO),prevSchedule=s.schedule[previousDay];
 const prevOpen=prevEx?.open??prevSchedule.open,prevClose=prevEx?.close??prevSchedule.close;
 const prevEnabled=prevEx?.closed?false:(prevEx?.open&&prevEx?.close?true:prevSchedule.enabled);
 const openFromYesterday=!openFromToday&&Boolean(prevEnabled)&&mins(prevClose)<=mins(prevOpen)&&p.minutes<mins(prevClose);
 const isOpen=openFromToday||openFromYesterday,next=isOpen?undefined:nextOpen(s,now);
 const nextCloseLabel=isOpen ? (openFromYesterday?`hoje às ${prevClose}`:
     closeMin<=openMin?`amanhã às ${close}`:`hoje às ${close}`) : undefined;
 return{isOpen,message:isOpen?(s.mode==="platforms_pickup_only"?"Aberto · somente retirada":"Aberto agora"):`Fechado${next?` • ${next}`:""}${s.mode==="platforms_pickup_only"?" · somente retirada":""}`,nextOpenLabel:next,nextCloseLabel,mode:s.mode,source:ex?"exception" as const:"schedule" as const};
}

export function canPlaceImmediateTestOrder(settings:StoreSettings,email:unknown){
 if(settings.mode!=="test_open")return false;
 const normalized=typeof email==="string"?email.trim().toLowerCase():"";
 return Boolean(normalized)&&settings.testAllowedEmails.includes(normalized);
}
