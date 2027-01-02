/** DFL R103 — Campanhas visuais. Nenhuma regra de precificação ou checkout aqui. */
/** Momentos das mensagens sazonais, decoração e modelos editáveis (sem data nem ativação). */
export const CAMPAIGN_MOMENTS = [
  { key: "greeting", label: "Saudação do Bão", channel: "site" },
  { key: "confirmation", label: "Confirmação no Site", channel: "site" },
  { key: "received", label: "Pedido recebido", channel: "bot" },
  { key: "confirmed", label: "Pedido confirmado", channel: "bot" },
  { key: "preparing", label: "Em preparação", channel: "bot" },
  { key: "ready", label: "Pronto para retirada", channel: "bot" },
  { key: "outForDelivery", label: "Saiu para entrega", channel: "bot" },
  { key: "completed", label: "Pedido concluído", channel: "bot" },
] as const;
export type CampaignMoment = (typeof CAMPAIGN_MOMENTS)[number]["key"];
export type CampaignMessages = Partial<Record<CampaignMoment, { on: boolean; text: string }>>;
export type CampaignDecoration = "none" | "christmas" | "newyear" | "party";
export const DECORATIONS: { key: CampaignDecoration; label: string }[] = [
  { key: "none", label: "Marca normal" }, { key: "christmas", label: "Natal" },
  { key: "newyear", label: "Ano Novo" }, { key: "party", label: "Comemoração" },
];
const MAX_TEXT = 280;
const plain = (value: unknown) => String(value ?? "").replace(/[<>]/g, "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, MAX_TEXT);

export function normalizeCampaignMessages(raw: unknown): CampaignMessages {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("CAMPAIGN_MESSAGES_INVALID");
  const out: CampaignMessages = {};
  for (const { key } of CAMPAIGN_MOMENTS) {
    const value = (raw as Record<string, unknown>)[key];
    if (value === undefined) continue;
    if (!value || typeof value !== "object") throw Error("CAMPAIGN_MESSAGES_INVALID");
    const item = value as Record<string, unknown>;
    out[key] = { on: item.on === true, text: plain(item.text) };
  }
  return out;
}

const on = (text: string) => ({ on: true, text });
export const CAMPAIGN_TEMPLATES: Record<"christmas" | "newyear", CampaignMessages> = {
  christmas: {
    greeting: on("O melhor presente é estar juntos. Que nunca faltem amor, união e bons momentos à sua mesa. Feliz Natal!"),
    confirmation: on("Neste Natal, agradecemos por fazer parte da nossa família. Que sua noite seja repleta de amor, alegria e muito sabor!"),
    received: on("Neste Natal, agradecemos por fazer parte da nossa família. Que sua noite seja repleta de amor, alegria e muito sabor!"),
    completed: on("Obrigado por escolher a Da Família Lanches. Que esse Natal seja especial para você e toda a sua família!"),
  },
  newyear: {
    greeting: on("Que o novo ano seja recheado de conquistas, bons momentos e motivos para celebrar. Feliz Ano Novo!"),
    completed: on("Obrigado por fazer parte da nossa história. Que venham novos momentos, novas conquistas e muito sabor!"),
  },
};

export type CampaignStatus = "draft" | "scheduled" | "active" | "paused";
export type CampaignDestination = "offers" | "combos" | "menu" | "none" | "url";
export type CampaignAppearance = "banner" | "details" | "theme";
export type CampaignScope = "header" | "home" | "offers" | "catalog" | "checkout" | "footer";
export type CampaignPalette = {
  background: string; surface: string; text: string; muted: string;
  accent: string; accentText: string; button: string; buttonText: string;
  badge: string; badgeText: string;
};
/** Variações estritamente editoriais. Nenhuma propriedade é aplicada ao produto comercial. */
export type ShowcaseVariant = {
  id:string; productId:string; name:string; title:string; subtitle:string;
  enabled:boolean; priority:number; startsOn:string; endsBefore:string;
  weekdays:number[]; specialDates:string[]; images:string[];
  rotation:"manual"|"daily"; expectedPrice:number|null;
};
export type VisualCampaign = {
  id: string; name: string; publicName: string; slogan: string;
  headline: string; subtitle: string; bannerDesktop: string; bannerMobile: string;
  startsOn: string; endsOn: string; status: CampaignStatus; priority: number;
  palette: CampaignPalette; scopes: CampaignScope[]; appearance?: CampaignAppearance;
  destination: CampaignDestination; destinationUrl: string; cta: string;
  offersTitle: string; badgeLabel: string; seoTitle: string; seoDescription: string;
  // O anúncio da promoção com preço só é mostrado quando coincide com o catálogo.
  requiredOfferName: string; requiredOfferPrice: number | null;
  /** R104: seleção por IDs reais e exclusividade APENAS na vitrine, não na busca/compra. */
  offerProductIds: string[]; exclusiveShowcase: boolean;
  showcaseVariants?: ShowcaseVariant[];
  /** Horário de São Paulo ("HH:MM") no primeiro e no último dia. Sem ele, o dia inteiro. */
  startTime?: string; endTime?: string;
  /** Guardada para reutilizar: nunca aparece no site. */
  archived?: boolean;
  decoration?: CampaignDecoration;
  messages?: CampaignMessages;
};

export const BRAZIL_ZONE = "America/Sao_Paulo";
export const SCOPE_OPTIONS: {key:CampaignScope;label:string}[] = [
  {key:"header",label:"Cabeçalho"},{key:"home",label:"Home"},
  {key:"offers",label:"Ofertas da Família"},{key:"catalog",label:"Cards de produtos"},
  {key:"checkout",label:"Sacola e checkout"},{key:"footer",label:"Rodapé"},
];
const BF_PALETTE: CampaignPalette = {
  background:"#0B0B0D",surface:"#18181B",text:"#FAFAFA",muted:"#A1A1AA",
  accent:"#FACC15",accentText:"#0B0B0D",button:"#FACC15",buttonText:"#0B0B0D",
  badge:"#18181B",badgeText:"#FACC15",
};
const CHRISTMAS_PALETTE: CampaignPalette = {
  background:"#103B2D",surface:"#184B39",text:"#FFF8ED",muted:"#D8E6D9",
  accent:"#E9C46A",accentText:"#103B2D",button:"#C62828",buttonText:"#FFFFFF",
  badge:"#E9C46A",badgeText:"#103B2D",
};
const NEW_YEAR_PALETTE: CampaignPalette = {
  background:"#09090B",surface:"#27272A",text:"#FFFFFF",muted:"#C0C0C0",
  accent:"#C0C0C0",accentText:"#09090B",button:"#FFFFFF",buttonText:"#09090B",
  badge:"#FFFFFF",badgeText:"#09090B",
};
export const DEFAULT_VISUAL_CAMPAIGNS: VisualCampaign[] = [
  {id:"black-friday-da-familia-2026",name:"Black Friday 2026",publicName:"BLACK FRIDAY DA FAMÍLIA",
    slogan:"Uai, que oferta!",headline:"Black Friday da Família",
    subtitle:"Quem disse que lanche não entra na Black Friday, uai?",
    bannerDesktop:"/img/campaign/black-friday-da-familia.webp",bannerMobile:"",
    startsOn:"2026-10-30",endsOn:"2026-11-30",status:"active",priority:100,
    palette:BF_PALETTE,scopes:["header","home","offers","catalog","checkout","footer"],
    destination:"offers",destinationUrl:"",cta:"Ver ofertas",offersTitle:"Ofertas da Família — Especial Black Friday",badgeLabel:"BLACK FRIDAY",
    seoTitle:"Da Família Lanches | Black Friday em Patos de Minas",
    seoDescription:"A Black Friday chegou à Da Família Lanches! Confira ofertas especiais em hambúrgueres e combos. Peça online em Patos de Minas.",
    requiredOfferName:"5 UAI",requiredOfferPrice:49.99,offerProductIds:[],exclusiveShowcase:true},
  {id:"natal-da-familia-2026",name:"Natal da Família 2026",publicName:"NATAL DA FAMÍLIA",
    slogan:"O melhor presente é reunir quem a gente ama!",headline:"Natal da Família",
    subtitle:"Ofertas para compartilhar com quem faz parte da sua história.",
    bannerDesktop:"",bannerMobile:"",startsOn:"2026-12-01",endsOn:"2026-12-25",status:"draft",priority:90,
    palette:CHRISTMAS_PALETTE,scopes:["header","home","offers","catalog","checkout","footer"],
    destination:"offers",destinationUrl:"",cta:"Ver ofertas",offersTitle:"Natal da Família — Ofertas para compartilhar",badgeLabel:"NATAL DA FAMÍLIA",decoration:"christmas",messages:CAMPAIGN_TEMPLATES.christmas,
    seoTitle:"Natal da Família | Hambúrgueres e Combos em Patos de Minas",seoDescription:"Celebre o Natal com a Da Família Lanches.",
    requiredOfferName:"",requiredOfferPrice:null,offerProductIds:[],exclusiveShowcase:false},
  {id:"virada-da-familia-2027",name:"Virada da Família 2027",publicName:"VIRADA DA FAMÍLIA",
    slogan:"Ano novo, fome de coisa boa!",headline:"Comece o ano com sabor de Família",
    subtitle:"Ano novo, fome de coisa boa!",bannerDesktop:"",bannerMobile:"",
    startsOn:"2026-12-26",endsOn:"2027-01-05",status:"draft",priority:80,
    palette:NEW_YEAR_PALETTE,scopes:["header","home","offers","catalog","checkout","footer"],
    destination:"offers",destinationUrl:"",cta:"Ver ofertas",offersTitle:"Virada da Família — Ofertas especiais",badgeLabel:"VIRADA DA FAMÍLIA",decoration:"newyear",messages:CAMPAIGN_TEMPLATES.newyear,
    seoTitle:"Ano Novo na Da Família Lanches | Patos de Minas",seoDescription:"Comece o ano com sabor de Família.",
    requiredOfferName:"",requiredOfferPrice:null,offerProductIds:[],exclusiveShowcase:false},
];

export function brazilDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {timeZone:BRAZIL_ZONE,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  const part=(type:string)=>parts.find(p=>p.type===type)?.value||"";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function isDateISO(s:string):boolean {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===s;
}
export function brazilClock(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB",{timeZone:BRAZIL_ZONE,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);
}
export function isCampaignInPeriod(c:VisualCampaign, today:string, clock:string=brazilClock()):boolean {
  if(c.archived||(c.status!=="active"&&c.status!=="scheduled")||c.startsOn>today||c.endsOn<today)return false;
  if(c.startTime&&c.startsOn===today&&clock<c.startTime)return false;
  return !(c.endTime&&c.endsOn===today&&clock>=c.endTime);
}
export function chooseVisualCampaign(items:VisualCampaign[],today:string=brazilDate(),clock:string=brazilClock()):VisualCampaign|null {
  return [...items].filter(c=>isCampaignInPeriod(c,today,clock))
    .sort((a,b)=>b.priority-a.priority||b.startsOn.localeCompare(a.startsOn)||a.id.localeCompare(b.id))[0]??null;
}
export function campaignStatusLabel(c:VisualCampaign,today:string=brazilDate()):string {
  if(c.archived)return "Arquivada";
  if(c.status==="paused")return "Pausada";
  if(c.status==="draft")return "Rascunho";
  if(c.endsOn<today)return "Encerrada";
  if(c.startsOn>today)return "Agendada";
  return "Ativa";
}
/** Ordem da lista do Admin: o que ainda pode ir ao ar vem antes do que já passou. */
export function compareForAdmin(a:VisualCampaign,b:VisualCampaign,today:string=brazilDate()):number {
  const order=["Ativa","Agendada","Pausada","Rascunho","Encerrada","Arquivada"];
  return Number(a.endsOn<today)-Number(b.endsOn<today)||order.indexOf(campaignStatusLabel(a,today))-order.indexOf(campaignStatusLabel(b,today))||a.startsOn.localeCompare(b.startsOn);
}
function text(v:unknown,max:number):string {return typeof v==="string"?v.trim().slice(0,max):"";}
function color(v:unknown):string {return typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v.toUpperCase():"";}
export function colorContrast(a:string,b:string):number {
  const luminance=(hex:string)=>{
    const values=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
    return values[0]*.2126+values[1]*.7152+values[2]*.0722;
  };
  const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
export function fullThemeContrast(p:CampaignPalette):boolean {
 return [[p.background,p.text],[p.surface,p.text],[p.background,p.muted],[p.surface,p.muted],[p.button,p.buttonText],[p.badge,p.badgeText],[p.accent,p.accentText]].every(([a,b])=>colorContrast(a,b)>=4.5);
}
export function campaignAppearance(c:VisualCampaign|null):CampaignAppearance{return c?.appearance??"details";}
/** Áreas da equipe: um botão de campanha que aponta para elas é um link quebrado para o cliente. */
export const privateDestination=(url:string)=>/^\/(?:admin|hml|api|internal)(?=\/|\?|#|$)/i.test(url);
/** Páginas que o cliente realmente abre. "/combos" e outros atalhos inventados dão "página não encontrada". */
export const customerPagePath=(url:string)=>{
  if(!url.startsWith("/")||url.startsWith("//")||privateDestination(url))return false;
  const path=url.split(/[?#]/)[0].replace(/(?<=.)\/$/,"");
  return /^\/(?:|nossa-familia|acompanhar|termos|privacidade|atualizacoes|preferencias-email|p\/[a-z0-9_-]+|ir\/[a-z0-9_-]+|(?!img\/|api\/|p\/|ir\/)[a-z0-9-]+\/[a-z0-9-]+)$/i.test(path);
};
/** Valores escritos à mão no texto da campanha que não são o preço de nenhum item do cardápio (nem o preço "de").
 * O cliente paga sempre o do cardápio; um número diferente no anúncio é promessa que o fechamento não cumpre. */
export function campaignTextPrices(campaign:VisualCampaign,products:readonly {price:number;oldPrice?:number|null}[]):string[]{
  const known=new Set(products.flatMap(item=>[item.price,item.oldPrice]).filter((value):value is number=>typeof value==="number"&&Number.isFinite(value)).map(value=>Math.round(value*100)));
  if(!known.size)return [];
  const texts=[campaign.headline,campaign.subtitle,campaign.slogan,campaign.cta,campaign.offersTitle,campaign.badgeLabel,...(campaign.showcaseVariants??[]).filter(v=>v.enabled).flatMap(v=>[v.title,v.subtitle])].join(" \n ");
  return [...new Set([...texts.matchAll(/R\$\s*(\d{1,4}(?:,\d{1,2})?)(?![\d.])/g)].map(match=>match[1]))]
    .filter(value=>!known.has(Math.round(Number(value.replace(",","."))*100))).map(value=>`R$ ${Number(value.replace(",",".")).toFixed(2).replace(".",",")}`);
}
export function campaignForDisplay(c:VisualCampaign|null):VisualCampaign|null {
 if(!c)return null;
 if(c.destination==="url"&&!customerPagePath(c.destinationUrl))c={...c,destination:"offers",destinationUrl:""};
 if(c.appearance==="banner")return {...c,scopes:["home"],offersTitle:"",offerProductIds:[],exclusiveShowcase:false,showcaseVariants:[]};
 if(c.appearance==="theme")return {...c,scopes:SCOPE_OPTIONS.map(x=>x.key)};
 return c;
}
export function validCampaignImage(value:unknown):boolean {
  if(value==="")return true;
  if(typeof value!=="string"||value.length>420)return false;
  if(/^\/img\/campaign\/[a-z0-9_-]+\.webp$/i.test(value))return true;
  if(/^https:\/\/(?:media|cdn|midia)\.dafamilialanches\.com\.br\/(?:banners|campaign)\/[a-z0-9][a-z0-9_-]{2,69}-(?:desktop|mobile)-[a-f0-9]{64}\.webp$/.test(value))return true;
  try {
    const u=new URL(value);
    return u.protocol==="https:" && u.hostname==="raw.githubusercontent.com" &&
      u.pathname.startsWith("/alefe-redes-computadores/da-familia-lanches-v2/") &&
      /^\/alefe-redes-computadores\/da-familia-lanches-v2\/[\w-]+\/public\/img\/campaign\/[\w-]+\.webp$/.test(u.pathname);
  }catch {return false;}
}
export function normalizeShowcaseVariants(raw:unknown):ShowcaseVariant[] {
  if(raw===undefined)return [];
  if(!Array.isArray(raw)||raw.length>12)throw Error("CAMPAIGN_VARIANT_LIST_INVALID");
  const seen=new Set<string>();
  return raw.map(value=>{
    if(!value||typeof value!=="object"||Array.isArray(value))throw Error("CAMPAIGN_VARIANT_INVALID");
    const r=value as Record<string,unknown>;
    const id=text(r.id,70),productId=text(r.productId,100),name=text(r.name,90);
    const title=text(r.title,90),subtitle=text(r.subtitle,140);
    const startsOn=text(r.startsOn,10),endsBefore=text(r.endsBefore,10);
    if(!/^[a-z0-9][a-z0-9_-]{2,69}$/.test(id)||seen.has(id)||!/^[a-z0-9_-]{1,100}$/i.test(productId)||!name)throw Error("CAMPAIGN_VARIANT_ID_INVALID");
    seen.add(id);
    if(!isDateISO(startsOn)||!isDateISO(endsBefore)||startsOn>=endsBefore)throw Error("CAMPAIGN_VARIANT_DATE_INVALID");
    if(typeof r.enabled!=="boolean"||typeof r.priority!=="number"||!Number.isInteger(r.priority)||r.priority<0||r.priority>999)throw Error("CAMPAIGN_VARIANT_STATUS_INVALID");
    if(!Array.isArray(r.weekdays)||r.weekdays.length>7||r.weekdays.some(x=>!Number.isInteger(x)||x<0||x>6)||new Set(r.weekdays).size!==r.weekdays.length)throw Error("CAMPAIGN_VARIANT_WEEKDAYS_INVALID");
    if(!Array.isArray(r.specialDates)||r.specialDates.length>31||r.specialDates.some(x=>typeof x!=="string"||!isDateISO(x)||x<startsOn||x>=endsBefore)||new Set(r.specialDates).size!==r.specialDates.length)throw Error("CAMPAIGN_VARIANT_SPECIAL_DATES_INVALID");
    if(!Array.isArray(r.images)||r.images.length>4||r.images.some(x=>typeof x!=="string"||!x||!validCampaignImage(x))||new Set(r.images).size!==r.images.length)throw Error("CAMPAIGN_VARIANT_IMAGES_INVALID");
    if(r.rotation!=="manual"&&r.rotation!=="daily")throw Error("CAMPAIGN_VARIANT_ROTATION_INVALID");
    const price=r.expectedPrice??null;
    if(price!==null&&(typeof price!=="number"||!Number.isFinite(price)||price<0||price>100000))throw Error("CAMPAIGN_VARIANT_PRICE_INVALID");
    return {id,productId,name,title,subtitle,enabled:r.enabled,priority:r.priority,startsOn,endsBefore,weekdays:r.weekdays as number[],specialDates:r.specialDates as string[],images:r.images as string[],rotation:r.rotation,expectedPrice:price as number|null};
  });
}
/** A data é a mesma projeção diária da campanha, em São Paulo. */
export function resolveShowcaseVariant(campaign:VisualCampaign|null, product:{id:string;price:number;disponivel?:boolean},today:string=brazilDate()){
  if(!campaign||!isCampaignInPeriod(campaign,today)||!isDateISO(today)||product.disponivel===false)return null;
  const day=new Date(today+"T12:00:00Z").getUTCDay();
  const rank=(v:ShowcaseVariant)=>v.specialDates.includes(today)?3:v.weekdays.includes(day)?1:!v.specialDates.length&&!v.weekdays.length?2:0;
  const variant=(campaign.showcaseVariants??[]).filter(v=>v.enabled&&v.productId===product.id&&v.startsOn<=today&&today<v.endsBefore&&rank(v)>0&&(v.expectedPrice===null||(Number.isFinite(product.price)&&Math.abs(product.price-v.expectedPrice)<.005))).sort((a,b)=>rank(b)-rank(a)||b.priority-a.priority||a.id.localeCompare(b.id))[0];
  if(!variant)return null;
  const dayIndex=Math.floor(Date.parse(today+"T00:00:00Z")/86400000);
  const image=variant.images.length?variant.images[variant.rotation==="daily"?dayIndex%variant.images.length:0]:"";
  return {id:variant.id,title:variant.title,subtitle:variant.subtitle,image};
}
export function normalizeVisualCampaign(raw:unknown):VisualCampaign {
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("CAMPAIGN_OBJECT_INVALID");
  const r=raw as Record<string,unknown>;
  const id=text(r.id,70);
  if(!/^[a-z0-9][a-z0-9_-]{2,69}$/.test(id))throw Error("CAMPAIGN_ID_INVALID");
  const name=text(r.name,90),publicName=text(r.publicName,100),headline=text(r.headline,130);
  if(!name||!publicName||!headline)throw Error("CAMPAIGN_TITLE_REQUIRED");
  const startsOn=text(r.startsOn,10),endsOn=text(r.endsOn,10);
  if(!isDateISO(startsOn)||!isDateISO(endsOn)||endsOn<startsOn)throw Error("CAMPAIGN_DATE_INVALID");
  const status=r.status;
  if(!["draft","scheduled","active","paused"].includes(String(status)))throw Error("CAMPAIGN_STATUS_INVALID");
  const destination=r.destination;
  if(!["offers","combos","menu","none","url"].includes(String(destination)))throw Error("CAMPAIGN_DESTINATION_INVALID");
  const destinationUrl=text(r.destinationUrl,300);
  if(destination==="url" && (!/^\/(?!\/)[a-z0-9\-\/_?#=&%.]*$/i.test(destinationUrl)||destinationUrl.startsWith("/api/")))throw Error("CAMPAIGN_URL_INVALID");
  const bannerDesktop=text(r.bannerDesktop,420),bannerMobile=text(r.bannerMobile,420);
  if(!validCampaignImage(bannerDesktop)||!validCampaignImage(bannerMobile))throw Error("CAMPAIGN_IMAGE_INVALID");
  const palette=r.palette && typeof r.palette==="object"?r.palette as Record<string,unknown>:{};
  const p={} as CampaignPalette;
  const keys:(keyof CampaignPalette)[]=["background","surface","text","muted","accent","accentText","button","buttonText","badge","badgeText"];
  for(const key of keys){const v=color(palette[key]);if(!v)throw Error(`CAMPAIGN_COLOR_INVALID_${key}`);p[key]=v;}
  if(colorContrast(p.button,p.buttonText)<4.5||colorContrast(p.badge,p.badgeText)<4.5||colorContrast(p.background,p.text)<4.5)throw Error("CAMPAIGN_CONTRAST_INSUFFICIENT");
  const appearance=r.appearance;
  if(appearance!==undefined&&appearance!=="banner"&&appearance!=="details"&&appearance!=="theme")throw Error("CAMPAIGN_APPEARANCE_INVALID");
  if(appearance==="theme"&&!fullThemeContrast(p))throw Error("CAMPAIGN_CONTRAST_INSUFFICIENT");
  const scopes=Array.isArray(r.scopes)?[...new Set(r.scopes.filter((v):v is CampaignScope=>typeof v==="string"&&SCOPE_OPTIONS.some(x=>x.key===v)))]:[];
  const priority=r.priority;
  if(typeof priority!=="number"||!Number.isInteger(priority)||priority<0||priority>999)throw Error("CAMPAIGN_PRIORITY_INVALID");
  if(r.offerProductIds!==undefined && !Array.isArray(r.offerProductIds)) throw Error("CAMPAIGN_OFFER_IDS_INVALID");
  const offerProductIds=Array.isArray(r.offerProductIds)?r.offerProductIds:[];
  if(offerProductIds.length>12 || offerProductIds.some(v=>typeof v!=="string" || !/^[a-z0-9_-]{1,100}$/i.test(v)) || new Set(offerProductIds).size!==offerProductIds.length) throw Error("CAMPAIGN_OFFER_IDS_INVALID");
  if(r.exclusiveShowcase!==undefined && typeof r.exclusiveShowcase!=="boolean") throw Error("CAMPAIGN_EXCLUSIVE_INVALID");
  // Migração de campanhas R103 armazenadas: troca badge amarelo antigo sem mexer na escolha manual posterior.
  if(id==="black-friday-da-familia-2026" && p.badge==="#FACC15" && p.badgeText==="#0B0B0D"){
    p.badge="#18181B"; p.badgeText="#FACC15";
  }
  const requiredOfferName=text(r.requiredOfferName,70);
  const requiredOfferPrice=r.requiredOfferPrice===null||r.requiredOfferPrice===undefined?null:r.requiredOfferPrice;
  if(requiredOfferPrice!==null && (typeof requiredOfferPrice!=="number"||!Number.isFinite(requiredOfferPrice)||requiredOfferPrice<0||requiredOfferPrice>100000))throw Error("CAMPAIGN_OFFER_PRICE_INVALID");
  const time=(v:unknown)=>{if(v===undefined||v==="")return "";if(typeof v!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error("CAMPAIGN_TIME_INVALID");return v;};
  const startTime=time(r.startTime),endTime=time(r.endTime);
  if(startsOn===endsOn&&startTime&&endTime&&endTime<=startTime)throw Error("CAMPAIGN_TIME_INVALID");
  const decoration=r.decoration;
  if(decoration!==undefined&&!["none","christmas","newyear","party"].includes(String(decoration)))throw Error("CAMPAIGN_DECORATION_INVALID");
  // Campos novos só aparecem quando existem: campanhas já gravadas continuam idênticas.
  const extras={...(startTime?{startTime}:{}),...(endTime?{endTime}:{}),...(r.archived===true?{archived:true}:{}),
    ...(decoration===undefined?{}:{decoration:decoration as CampaignDecoration}),...(r.messages===undefined?{}:{messages:normalizeCampaignMessages(r.messages)})};
  return {...extras,id,name,publicName,headline,slogan:text(r.slogan,160),subtitle:text(r.subtitle,240),
    bannerDesktop,bannerMobile,startsOn,endsOn,status:status as CampaignStatus,priority,palette:p,scopes,...(appearance===undefined?{}:{appearance:appearance as CampaignAppearance}),
    destination:destination as CampaignDestination,destinationUrl:destination==="url"?destinationUrl:"",cta:text(r.cta,45),
    offersTitle:text(r.offersTitle,100),badgeLabel:text(r.badgeLabel,36),seoTitle:text(r.seoTitle,130),seoDescription:text(r.seoDescription,200),
    requiredOfferName,requiredOfferPrice:requiredOfferPrice as number|null,
    offerProductIds:offerProductIds as string[],showcaseVariants:normalizeShowcaseVariants(r.showcaseVariants),
    exclusiveShowcase: r.exclusiveShowcase===undefined ? id==="black-friday-da-familia-2026" : r.exclusiveShowcase};
}
export function normalizeCampaignList(raw:unknown):VisualCampaign[] {
  if(!Array.isArray(raw)||raw.length>20)throw Error("CAMPAIGN_LIST_INVALID");
  const list=raw.map(normalizeVisualCampaign);
  if(new Set(list.map(x=>x.id)).size!==list.length)throw Error("CAMPAIGN_DUPLICATE_ID");
  return list;
}
