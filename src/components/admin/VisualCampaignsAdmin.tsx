"use client";

import { plural } from "@/lib/plural";
import { useDialogKeys } from "@/hooks/useDialogKeys";
import { AdminNumberField } from "@/components/admin/ui/AdminNumberField";
import { confirmAction } from "@/components/ui/confirmAction";
import { DflNotice } from "@/components/ui/DflNotice";
import { noticeTone } from "@/lib/noticeTone";
import { useEffect, useMemo, useRef, useState } from "react";
import { prepareCampaignDraft } from "@/lib/campaignRevision";
import { auth } from "@/lib/firebase";
import { useCatalog } from "@/hooks/useCatalog";
import { prepareCampaignBanner } from "@/lib/campaignImageClient";
import {
  DEFAULT_VISUAL_CAMPAIGNS, SCOPE_OPTIONS, brazilDate, campaignStatusLabel, chooseVisualCampaign, compareForAdmin,
  colorContrast, fullThemeContrast, campaignAppearance, isDateISO, normalizeCampaignList, normalizeVisualCampaign,
  type CampaignPalette, type CampaignScope, type VisualCampaign, type ShowcaseVariant, resolveShowcaseVariant, validCampaignImage, customerPagePath, campaignTextPrices } from "@/lib/visualCampaigns";
import { Archive, ArrowLeft, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Copy, Eye, ImagePlus, Monitor, PauseCircle, Plus, RotateCcw, Save, Smartphone, Sparkles, X } from "lucide-react";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import { BaoNote } from "@/components/ui/BaoNote";
import { useAdminDraft } from "@/components/admin/useAdminDraft";
import { DraftOffer } from "@/components/admin/DraftOffer";
import { clearDraft } from "@/lib/adminDraft";
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import styles from "./VisualCampaignsAdmin.module.css";
import { AdminChoiceSelect } from "./ui/AdminChoiceSelect";
import { CampaignDecorationPicker, CampaignMessagesEditor } from "./CampaignMessagesEditor";

/** No ar primeiro; arquivadas por último. */
type ColorKey=keyof CampaignPalette;
const COLOR_FIELDS:{key:ColorKey;title:string}[]=[
 {key:"background",title:"Fundo principal"},{key:"surface",title:"Superfícies"},
 {key:"text",title:"Texto principal"},{key:"muted",title:"Texto secundário"},
 {key:"accent",title:"Destaque"},{key:"accentText",title:"Texto do destaque"},
 {key:"button",title:"Botões"},{key:"buttonText",title:"Texto dos botões"},
 {key:"badge",title:"Etiquetas"},{key:"badgeText",title:"Texto das etiquetas"},
];
const COLORS=["#0B0B0D","#18181B","#FACC15","#EAB308","#FAFAFA","#A1A1AA","#103B2D","#C62828","#E9C46A","#FFF8ED","#09090B","#FFFFFF","#C0C0C0","#27272A","#2563EB","#1D4ED8","#166534","#000000"];
function DateDialog({value,onPick,onClose,label}:{value:string;onPick:(value:string)=>void;onClose:()=>void;label:string}){
 const [month,setMonth]=useState(()=>value.slice(0,7));
 const box=useRef<HTMLDivElement>(null);useDialogKeys(box,onClose);
 const first=new Date(`${month}-01T12:00:00Z`);
 const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const offset=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),1)).getUTCDay();
 const move=(delta:number)=>{const d=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+delta,1));setMonth(d.toISOString().slice(0,7))};
 return <div className={styles.modalBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div ref={box} className={styles.calendarDialog} role="dialog" aria-modal="true" aria-label={`Escolher ${label}`}>
    <header><strong>{label}</strong><button type="button" aria-label="Fechar calendário" onClick={onClose}><X size={18}/></button></header>
    <div className={styles.monthNav}><button type="button" onClick={()=>move(-1)} aria-label="Mês anterior"><ChevronLeft size={18}/></button><strong>{first.toLocaleDateString("pt-BR",{timeZone:"UTC",month:"long",year:"numeric"})}</strong><button type="button" onClick={()=>move(1)} aria-label="Próximo mês"><ChevronRight size={18}/></button></div>
    <div className={styles.calendarGrid}>{["D","S","T","Q","Q","S","S"].map((v,i)=><small key={`${i}-${v}`}>{v}</small>)}
      {Array.from({length:offset},(_,i)=><span key={`empty-${i}`}/>)}
      {Array.from({length:count},(_,i)=>{
        const day=`${month}-${String(i+1).padStart(2,"0")}`;
        return <button type="button" key={day} data-selected={day===value} data-today={day===brazilDate()} onClick={()=>{onPick(day);onClose()}} aria-label={new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR",{timeZone:"UTC",dateStyle:"full"})}>{i+1}</button>;
      })}</div>
    <button type="button" className={styles.today} onClick={()=>{onPick(brazilDate());onClose()}}>Selecionar hoje</button>
  </div>
 </div>;
}
function ColorDialog({name,value,onPick,onClose}:{name:string;value:string;onPick:(value:string)=>void;onClose:()=>void}){
 const [candidate,setCandidate]=useState(value);
 const box=useRef<HTMLDivElement>(null);useDialogKeys(box,onClose);
 const valid=/^#[0-9a-f]{6}$/i.test(candidate);
 return <div className={styles.modalBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div ref={box} className={styles.colorDialog} role="dialog" aria-modal="true" aria-label={`Cor: ${name}`}>
    <header><strong>{name}</strong><button type="button" onClick={onClose} aria-label="Fechar seleção de cor"><X size={18}/></button></header>
    <p>Escolha uma cor da paleta ou digite um código hexadecimal.</p>
    <div className={styles.swatches}>{COLORS.map(c=><button key={c} type="button" style={{background:c}} aria-label={`Usar cor ${c}`} data-selected={candidate.toUpperCase()===c} onClick={()=>setCandidate(c)}/>)}</div>
    <label>Cor hexadecimal<input value={candidate} maxLength={7} onChange={e=>setCandidate(e.target.value.toUpperCase())} placeholder="#FACC15"/></label>
    <button type="button" className={styles.apply} disabled={!valid} onClick={()=>{onPick(candidate.toUpperCase());onClose()}}>Aplicar cor</button>
  </div>
 </div>;
}
const cloneCampaign=(source:VisualCampaign,nonce:number):VisualCampaign=>({...source,id:`campanha-${nonce}`,name:`Cópia de ${source.name}`,publicName:`${source.publicName} — CÓPIA`,status:"draft",priority:Math.max(0,source.priority-1),palette:{...source.palette},scopes:[...source.scopes],offerProductIds:[],showcaseVariants:(source.showcaseVariants??[]).map(v=>({...v,enabled:false})),exclusiveShowcase:false,bannerDesktop:"",bannerMobile:"",requiredOfferName:"",requiredOfferPrice:null});
// Campanha nova nasce em branco (rascunho), não como cópia de um modelo com nome e textos de outra data.
const newCampaign=(nonce:number):VisualCampaign=>{const today=brazilDate();return{...cloneCampaign(DEFAULT_VISUAL_CAMPAIGNS[0],nonce),name:"Nova campanha",publicName:"NOVIDADE DA FAMÍLIA",headline:"Novidade da Família",slogan:"",subtitle:"",startsOn:today,endsOn:brazilDate(new Date(Date.now()+7*86400000)),priority:10,scopes:["home"],destination:"menu",destinationUrl:"",cta:"Ver cardápio",offersTitle:"Ofertas da Família",badgeLabel:"",seoTitle:"",seoDescription:"",showcaseVariants:[],messages:undefined,decoration:undefined}};

export function VisualCampaignsAdmin(){
 const { products:catalogProducts, source:catalogSource } = useCatalog();
 const catalogOffers=useMemo(()=>catalogProducts.filter(p=>p.disponivel!==false&&typeof p.oldPrice==="number"&&p.oldPrice>p.price),[catalogProducts]);
 const [items,setItems]=useState<VisualCampaign[]>(DEFAULT_VISUAL_CAMPAIGNS);
 const [selectedId,setSelectedId]=useState(DEFAULT_VISUAL_CAMPAIGNS[0].id);
 const [loaded,setLoaded]=useState(false);
 const [savedHash,setSavedHash]=useState("");
 const [revision,setRevision]=useState("");
 const [previous,setPrevious]=useState<VisualCampaign[]|null>(null);
 const [conflict,setConflict]=useState(false);
 const [reloadEpoch,setReloadEpoch]=useState(0);
 const saving=useRef(false);
 const [busy,setBusy]=useState(false);
 const [step,setStep]=useState<"geral"|"visual"|"ofertas"|"mensagens"|"previa">("geral");
 const [uploading,setUploading]=useState<"desktop"|"mobile"|null>(null);
 const [notice,setNotice]=useState("");
 const [preview,setPreview]=useState<"mobile"|"desktop">("desktop");
 const [colorPicker,setColorPicker]=useState<ColorKey|null>(null);
 const [datePicker,setDatePicker]=useState<"startsOn"|"endsOn"|null>(null);
 const [showAdvanced,setShowAdvanced]=useState(false);
 const selected=items.find(i=>i.id===selectedId)||items[0];
 const active=useMemo(()=>chooseVisualCampaign(items),[items]);
 const dirty=JSON.stringify(items)!==savedHash;
 const stored=useAdminDraft<VisualCampaign[]>(loaded?"campaigns":null,loaded?items:null,savedHash);
 const patch=(p:Partial<VisualCampaign>)=>{if(saving.current)return;setItems(prev=>prev.map(i=>i.id===selectedId?{...i,...p}:i))};
 useEffect(()=>{
  let mounted=true;
  const load=async()=>{
   try{
    await auth.authStateReady();const u=auth.currentUser;if(!u)throw Error("AUTH_REQUIRED");
    const token=await u.getIdToken();const response=await fetch("/api/admin/visual-campaigns",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
    const payload=await response.json() as {items?:unknown;ok?:boolean;revision?:string;previous?:unknown};
    if(!response.ok||!payload.ok||!payload.revision||!(/^[a-f0-9]{64}$/).test(payload.revision))throw Error("CAMPAIGN_READ_FAILED");
    const loadedItems=normalizeCampaignList(payload.items);
    if(mounted){setItems(loadedItems);setSavedHash(JSON.stringify(loadedItems));setRevision(payload.revision);setPrevious(payload.previous==null?null:normalizeCampaignList(payload.previous));setSelectedId((chooseVisualCampaign(loadedItems)??[...loadedItems].sort((a,b)=>compareForAdmin(a,b))[0])?.id||"");setConflict(false);setLoaded(true);setNotice("");}
   }catch{if(mounted){setNotice("Não foi possível carregar as campanhas da nuvem. Publicação bloqueada; confira a conexão.");setLoaded(false);}}
  };
  void load();return()=>{mounted=false};
 },[reloadEpoch]);
 const save=async()=>{
  if(!loaded||busy||saving.current||conflict||!revision)return;
  saving.current=true;setBusy(true);setNotice("");
  try{
    const safe=prepareCampaignDraft(items);
    await auth.authStateReady();const u=auth.currentUser;if(!u)throw Error("AUTH_REQUIRED");
    const token=await u.getIdToken();
    const response=await fetch("/api/admin/visual-campaigns",{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({items:safe,expectedRevision:revision})});
    const payload=await response.json() as {ok?:boolean;error?:string;revision?:string;items?:unknown;previous?:unknown;cacheInvalidated?:boolean};
    if(response.status===409){setConflict(true);setNotice("Outra edição foi confirmada. Seu rascunho continua aqui; revise e recarregue antes de publicar.");return;}
    if(!response.ok||!payload.ok||!payload.revision)throw Error(payload.error||"CAMPAIGN_SAVE_FAILED");
    const saved=normalizeCampaignList(payload.items);
    clearDraft("campaigns");
    setRevision(payload.revision);setPrevious(payload.previous==null?null:normalizeCampaignList(payload.previous));
    setSavedHash(JSON.stringify(saved));setItems(current=>{try{return JSON.stringify(prepareCampaignDraft(current))===JSON.stringify(safe)?saved:current}catch{return current}});
    setNotice(payload.cacheInvalidated===false?"Configuração confirmada. A atualização da vitrine aguarda expiração do cache.":"Configuração confirmada na nuvem. A vitrine atualiza conforme seu cache; preços e pedidos não mudaram.");
  }catch(error){
   const code=error instanceof Error?error.message:"";
   setNotice(code==="CAMPAIGN_IMAGE_UNAVAILABLE"?"O banner de uma campanha no ar não abre para o cliente. Envie a imagem de novo antes de publicar."
    :code==="CAMPAIGN_URL_MISSING"?"O botão de uma campanha aponta para uma página que não existe. Use, por exemplo, /nossa-familia, ou escolha Ofertas, Combos ou Cardápio."
    :code==="CAMPAIGN_URL_PRIVATE"?"O botão de uma campanha aponta para uma área da equipe. Escolha uma página que o cliente consiga abrir."
    :"Não foi possível confirmar o salvamento. Seu rascunho foi preservado; confira a versão antes de tentar novamente.");}
  finally{saving.current=false;setBusy(false)};
 };
 const upload=async(file:File,variant:"desktop"|"mobile")=>{
  if(!selected||!loaded||uploading||busy)return;
  setUploading(variant);setNotice("");
  try{
   await auth.authStateReady();const u=auth.currentUser;if(!u)throw Error("AUTH_REQUIRED");
   const prepared=await prepareCampaignBanner(file);
   const form=new FormData();form.set("file",prepared);form.set("campaignId",selected.id);form.set("variant",variant);
   const response=await fetch("/api/admin/visual-campaign-image",{method:"POST",headers:{Authorization:`Bearer ${await u.getIdToken()}`},body:form});
   const payload=await response.json() as {ok?:boolean;url?:string;error?:string;redundancy?:string};
   if(!response.ok||!payload.ok||!payload.url)throw Error(payload.error||"CAMPAIGN_UPLOAD_FAILED");
   patch(variant==="desktop"?{bannerDesktop:payload.url}:{bannerMobile:payload.url});
   setNotice(`Imagem ${variant==="desktop"?"horizontal":"mobile"} otimizada e enviada. ${payload.redundancy==="verified"?"Duas cópias verificadas.":"Cópia R2 ainda não certificada."} Clique em Salvar e publicar para publicar o vínculo.`);
  }catch(error){setNotice(`${adminErrorMessage(error,"Não foi possível enviar a imagem.")} O banner anterior foi preservado.`);}
  finally{setUploading(null)};
 };
 if(!selected)return <section className={styles.root}><strong>Nenhuma campanha cadastrada.</strong>{loaded&&<><button type="button" className={styles.advancedToggle} onClick={()=>{setItems(normalizeCampaignList(DEFAULT_VISUAL_CAMPAIGNS));setSelectedId(DEFAULT_VISUAL_CAMPAIGNS[0].id)}}>Preparar modelos padrão</button>{previous&&<button type="button" className={styles.advancedToggle} onClick={()=>{setItems(previous);setSelectedId(previous[0]?.id||"")}}>Recuperar versão anterior</button>}</>}{notice&&<p role="status">{notice}</p>}</section>;
 const appearance=campaignAppearance(selected);
 const contrastOk=(appearance!=="theme"||fullThemeContrast(selected.palette))&&colorContrast(selected.palette.button,selected.palette.buttonText)>=4.5 && colorContrast(selected.palette.background,selected.palette.text)>=4.5 && colorContrast(selected.palette.badge,selected.palette.badgeText)>=4.5;
 const setPalette=(key:ColorKey,v:string)=>patch({palette:{...selected.palette,[key]:v}});
 // Depois de criar, o editor vem para a tela: sem isso o toque parece não fazer nada.
 const showEditor=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById("campaign-editor")?.scrollIntoView({block:"start"})));
 const add=()=>{const fresh=newCampaign(Date.now());setItems(p=>[...p,fresh]);setSelectedId(fresh.id);setStep("geral");showEditor();setNotice("Nova campanha criada como rascunho. Envie sua arte e salve para publicar.")};
 const duplicate=()=>{const copy=cloneCampaign(selected,Date.now());setItems(p=>[...p,copy]);setSelectedId(copy.id);showEditor();setNotice("Cópia criada em rascunho, sem banner. Salve para publicar.")};
 return <section className={styles.root} data-step={step}>
   <div className={styles.liveCard} data-live={active?"true":"false"} data-testid="campaign-live-card"><span className={styles.liveTag}><Sparkles size={15} aria-hidden="true"/>{active?"Em exibição":"Sem campanha em exibição"}</span><strong>{active?.publicName||"Identidade padrão DFL"}</strong>{active?<small>{active.startsOn.split("-").reverse().join("/")} a {active.endsOn.split("-").reverse().join("/")}</small>:<small>O site usa o visual padrão da loja.</small>}<em>Hoje em Brasília: {brazilDate().split("-").reverse().join("/")}</em></div>
   {stored.recoverable&&<DraftOffer onRecover={()=>{if(stored.recoverable)setItems(stored.recoverable)}} onDiscard={stored.discard}/>}
   {dirty&&loaded&&<p className={styles.notice} role="status">Alterações não salvas: o site público só muda depois que você tocar em Salvar e publicar.</p>}
   {items.some(c=>["Ativa","Agendada"].includes(campaignStatusLabel(c))) && <button type="button" className={styles.advancedToggle} onClick={()=>{setItems(prev=>prev.map(c=>c.status==="active"||c.status==="scheduled"?{...c,status:"paused"}:c));setNotice("Todas as campanhas foram pausadas no rascunho. Salve para restaurar o tema padrão no site.")}} disabled={!loaded||busy}><RotateCcw size={16}/> Pausar campanhas e restaurar tema padrão</button>}
   <div className={styles.listHead}><strong>Campanhas cadastradas</strong><button type="button" disabled={!loaded||items.length>=20||busy} onClick={add}><Plus size={15}/> Nova campanha</button></div>
   <div className={styles.campaignList}>{[...items].sort((a,b)=>compareForAdmin(a,b)).map(c=>{const label=campaignStatusLabel(c);return <button key={c.id} type="button" className={styles.campaignCard} disabled={!!uploading||busy} data-active={selected.id===c.id} aria-pressed={selected.id===c.id} onClick={()=>setSelectedId(c.id)}><span className={styles.campaignCardTop}><strong>{c.name}</strong><em className={styles.statusChip} data-state={label==="Ativa"?"ativa":label==="Agendada"?"agendada":label==="Pausada"?"pausada":label==="Encerrada"?"encerrada":"rascunho"}>{label}</em></span><small><CalendarDays size={13} aria-hidden="true"/> {c.startsOn.split("-").reverse().join("/")} a {c.endsOn.split("-").reverse().join("/")}{c.endsOn<brazilDate()&&label==="Rascunho"?" · período já passou":""}{label==="Ativa"&&campaignAppearance(c)!=="theme"&&!c.bannerDesktop&&!c.bannerMobile?" · sem banner: o cliente não vê imagem":""}</small></button>})}</div>
   <div className={styles.editHead} id="campaign-editor"><div><span>Editor de campanha</span><h4>{selected.name}</h4></div><button type="button" onClick={duplicate} disabled={!loaded||items.length>=20||busy}><Copy size={15}/> Duplicar</button><button type="button" disabled={!loaded||busy} onClick={()=>{const archived=!selected.archived;patch(archived?{archived:true,status:"paused"}:{archived:undefined});setNotice(archived?"Campanha arquivada no rascunho. Salve para confirmar.":"Campanha de volta, pausada. Confira as datas e salve.")}}><Archive size={15}/> {selected.archived?"Desarquivar":"Arquivar"}</button></div>
   {campaignStatusLabel(selected)==="Encerrada"&&<BaoNote headline="Esta campanha já terminou" action={{label:"Escolher novas datas",onClick:()=>setStep("geral")}}>Ela terminou em {selected.endsOn.split("-").reverse().join("/")} e não aparece no site. Com novas datas, volta ao ar.</BaoNote>}
   <div className={styles.statusChoices} role="group" aria-label="Situação da campanha" data-ended={campaignStatusLabel(selected)==="Encerrada"?"true":"false"}>{(["draft","scheduled","active","paused"] as const).map(st=><button type="button" key={st} data-active={selected.status===st} onClick={()=>patch({status:st})}>{st==="draft"?"Rascunho":st==="scheduled"?"Agendar":st==="active"?"Ativar ao salvar":"Pausar"}</button>)}</div>
   <div className={styles.stepTabs} role="tablist" aria-label="Etapas da campanha">{([["geral","Geral"],["visual","Visual"],["ofertas","Ofertas"],["mensagens","Mensagens"],["previa","Prévia"]] as const).map(([key,label])=><button type="button" role="tab" key={key} aria-selected={step===key} data-active={step===key} onClick={()=>setStep(key)}>{label}</button>)}</div>
   <div className={styles.formGrid} data-step-group="geral">
     <label>Nome interno<input value={selected.name} maxLength={90} onChange={e=>patch({name:e.target.value})}/></label>
     <label>Nome público<input value={selected.publicName} maxLength={100} onChange={e=>patch({publicName:e.target.value})}/></label>
     <label>Título principal<input value={selected.headline} maxLength={130} onChange={e=>patch({headline:e.target.value})}/></label>
     <label>Slogan<input value={selected.slogan} maxLength={160} onChange={e=>patch({slogan:e.target.value})}/></label>
     <label className={styles.wide}>Subtítulo<textarea rows={2} value={selected.subtitle} maxLength={240} onChange={e=>patch({subtitle:e.target.value})}/></label>
     <div className={styles.dateField}><span>Começa em</span><button type="button" onClick={()=>setDatePicker("startsOn")}><CalendarDays size={16}/>{selected.startsOn.split("-").reverse().join("/")}</button></div>
     <div className={styles.dateField}><span>Termina em (inclusive)</span><button type="button" onClick={()=>setDatePicker("endsOn")}><CalendarDays size={16}/>{selected.endsOn.split("-").reverse().join("/")}</button></div>
     <div className={styles.dateField}><span>Hora de início (opcional)</span><AdminDateField type="time" label="Hora de início" value={selected.startTime??""} onChange={v=>patch({startTime:v||undefined})}/></div>
     <div className={styles.dateField}><span>Hora de término (opcional)</span><AdminDateField type="time" label="Hora de término" value={selected.endTime??""} onChange={v=>patch({endTime:v||undefined})}/></div>
     <p className={styles.scopeDisclaimer}>Horário de Brasília. Sem hora, vale o dia inteiro.</p>
     <label>Prioridade (0–999)<AdminNumberField max={999} value={selected.priority} onChange={raw=>patch({priority:Number(raw)})}/></label>
     <div><AdminChoiceSelect label="Destino do banner" value={selected.destination} onChange={(destination:VisualCampaign["destination"])=>patch({destination})} options={[
       {value:"offers",label:"Ofertas da Família"},{value:"combos",label:"Buscar combos"},
       {value:"menu",label:"Cardápio"},{value:"url",label:"Página do próprio site"},{value:"none",label:"Sem ação"}
     ]}/></div>
     {selected.destination==="url"&&<label className={styles.wide}>Caminho interno (ex.: /nossa-familia)<input value={selected.destinationUrl} onChange={e=>patch({destinationUrl:e.target.value})} placeholder="/"/>{!customerPagePath(selected.destinationUrl)&&<small role="alert">Esta página não existe no site. Escolha outro destino.</small>}</label>}
     {(()=>{const wrong=campaignTextPrices(selected,catalogSource==="hybrid"?catalogProducts:[]);return wrong.length?<p className={styles.wide} role="alert">O texto da campanha cita {wrong.join(" e ")}, que não é o preço de nenhum item do cardápio. O cliente sempre paga o preço do cardápio: confira antes de publicar.</p>:null;})()}
     <label>Texto do botão<input value={selected.cta} maxLength={45} onChange={e=>patch({cta:e.target.value})}/></label>
     <label>Nome da seção de ofertas<input value={selected.offersTitle} maxLength={100} onChange={e=>patch({offersTitle:e.target.value})}/></label>
     <label>Etiqueta promocional<input value={selected.badgeLabel} maxLength={36} onChange={e=>patch({badgeLabel:e.target.value})}/></label>
   </div>
   <div className={styles.section} data-step-group="visual"><div><strong>Enfeite da marca</strong><small>A marca não muda; o enfeite some quando a campanha termina.</small></div><CampaignDecorationPicker value={selected.decoration} onChange={decoration=>patch({decoration})}/></div>
   <div className={styles.section} data-step-group="visual"><div><strong>Banners otimizados</strong><small>JPG/PNG/WebP até 12 MB; compressão local para WebP. A imagem atual nunca é apagada ao trocar.</small></div>
     <div className={styles.uploadGrid}>{(["desktop","mobile"] as const).map(variant=><div key={variant} className={styles.uploadCard}><span>{variant==="desktop"?<Monitor size={17}/>:<Smartphone size={17}/>} Banner {variant==="desktop"?"horizontal":"mobile opcional"}</span><label><ImagePlus size={16}/>{uploading===variant?"Otimizando e enviando…":"Enviar imagem"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={!!uploading||busy||!loaded} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file,variant);e.target.value=""}}/></label><small>{variant==="desktop"?selected.bannerDesktop||"Sem banner":"Versão mobile usa horizontal caso não configurada"}</small></div>)}</div>
   </div>
   <div className={styles.section} data-step-group="visual"><div><strong>Como aplicar a campanha?</strong><small>Escolha uma arte pontual ou uma identidade visual para toda a loja. Preços, pedidos e estados operacionais não mudam.</small></div>
     <div className={styles.statusChoices} role="group" aria-label="Abrangência da campanha">{(["banner","details","theme"] as const).map(mode=><button type="button" key={mode} aria-pressed={appearance===mode} data-active={appearance===mode} onClick={()=>patch({appearance:mode})}>{mode==="banner"?"Só banner":mode==="details"?"Áreas selecionadas":"Tema completo"}</button>)}</div>
     {appearance==="details"&&<div className={styles.scopes}>{SCOPE_OPTIONS.map(({key,label})=><label key={key}><input type="checkbox" checked={selected.scopes.includes(key)} onChange={e=>patch({scopes:e.target.checked?[...selected.scopes,key]:selected.scopes.filter(s=>s!==key)})}/><span>{label}</span>{selected.scopes.includes(key)&&<Check size={16}/>}</label>)}</div>}
   </div>
   <details className={styles.section} data-step-group="ofertas" open={selected.exclusiveShowcase||selected.offerProductIds.length>0}>
     <summary className={styles.foldSummary}><strong>Vitrine exclusiva de ofertas</strong><small>Até 12 produtos identificados pelos IDs reais. Apenas itens disponíveis e com desconto válido são exibidos; busca, links e checkout continuam intactos.</small></summary>
     <label className={styles.exclusiveToggle}><input type="checkbox" checked={selected.exclusiveShowcase} onChange={e=>patch({exclusiveShowcase:e.target.checked})}/><span>Não repetir produtos desta vitrine nas seções comuns enquanto a campanha estiver ativa e a busca vazia.</span></label>
     <div className={styles.offerSelectionHead}><strong>{selected.offerProductIds.length ? plural(selected.offerProductIds.length, "selecionado", "selecionados") : "Seleção automática: seis ofertas atuais"}</strong><button type="button" disabled={catalogSource!=="hybrid"} onClick={()=>patch({offerProductIds:catalogOffers.slice(0,6).map(p=>p.id)})}>Selecionar seis atuais</button><button type="button" disabled={!selected.offerProductIds.length} onClick={()=>patch({offerProductIds:[...selected.offerProductIds].sort((left,right)=>{const a=catalogOffers.find(p=>p.id===left);const b=catalogOffers.find(p=>p.id===right);return (a?.price??Number.MAX_SAFE_INTEGER)-(b?.price??Number.MAX_SAFE_INTEGER)||(a?.name||left).localeCompare(b?.name||right,"pt-BR")})})}>Menor preço primeiro</button><button type="button" onClick={()=>patch({offerProductIds:[]})}>Automático</button></div>
     {selected.offerProductIds.length>0&&<div className={styles.r276OfferOrder} aria-label="Ordem manual da vitrine">
       <div className={styles.r276OfferOrderHead}><strong>Ordem de exibição no Site</strong><small>Use as setas para definir a sequência. A ordem só muda após salvar a campanha.</small></div>
       {selected.offerProductIds.map((id,index)=>{const product=catalogOffers.find(p=>p.id===id);const label=product?.name||id;return <div className={styles.r276OfferOrderItem} key={id}>
         <b>{index+1}</b><span><strong>{label}</strong><small>{product?`R$ ${product.price.toFixed(2).replace(".",",")}`:"Produto fora do catálogo carregado"}</small></span>
         <button type="button" aria-label={`Subir ${label} na vitrine`} title="Subir" disabled={index===0} onClick={()=>{const ids=[...selected.offerProductIds];[ids[index-1],ids[index]]=[ids[index],ids[index-1]];patch({offerProductIds:ids})}}>↑</button>
         <button type="button" aria-label={`Descer ${label} na vitrine`} title="Descer" disabled={index===selected.offerProductIds.length-1} onClick={()=>{const ids=[...selected.offerProductIds];[ids[index+1],ids[index]]=[ids[index],ids[index+1]];patch({offerProductIds:ids})}}>↓</button>
       </div>})}
     </div>}
     {catalogSource!=="hybrid"?<p className={styles.notice}>Cardápio confirmado ainda não carregado. A escolha de produtos abre quando o cardápio carregar.</p>:<div className={styles.offerSelections} role="group" aria-label="Participantes da vitrine promocional">
       {catalogOffers.map(product=><label key={product.id}><input type="checkbox" disabled={!selected.offerProductIds.includes(product.id)&&selected.offerProductIds.length>=12} checked={selected.offerProductIds.includes(product.id)} onChange={e=>patch({offerProductIds:e.target.checked?[...selected.offerProductIds,product.id]:selected.offerProductIds.filter(id=>id!==product.id)})}/><span><strong>{product.name}</strong><small>{product.id} · R$ {product.price.toFixed(2).replace(".",",")}</small></span></label>)}
     </div>}
     <small className={styles.scopeDisclaimer}>Ao desativar a campanha, os itens voltam automaticamente para as seções normais do catálogo. A busca nunca é filtrada.</small>
   </details>
   <details className={styles.section} data-step-group="ofertas" open={(selected.showcaseVariants?.length??0)>0}>
     <summary className={styles.foldSummary}><strong>Variações de vitrine por produto</strong><small>Somente apresentação. Use mídia aprovada sem preço/texto gravado ou informe o preço correspondente à arte. As regras valem somente durante esta campanha e não mudam o catálogo.</small></summary>
     <button type="button" className={styles.advancedToggle} disabled={!loaded||busy||catalogSource!=="hybrid"||(selected.showcaseVariants?.length??0)>=12||!catalogProducts.length||!isDateISO(selected.startsOn)||!isDateISO(selected.endsOn)||selected.endsOn<selected.startsOn} onClick={()=>{const product=catalogProducts[0];if(!product)return;const end=new Date(selected.endsOn+"T12:00:00Z");end.setUTCDate(end.getUTCDate()+1);patch({showcaseVariants:[...(selected.showcaseVariants??[]),{id:"var-"+Date.now(),productId:product.id,name:"Nova variação",title:"",subtitle:"",enabled:false,priority:0,startsOn:selected.startsOn,endsBefore:end.toISOString().slice(0,10),weekdays:[],specialDates:[],images:[],rotation:"manual",expectedPrice:null}]})}}>+ Nova variação</button>
     {(selected.showcaseVariants??[]).map((variant,index)=>{
       const update=(value:Partial<ShowcaseVariant>)=>patch({showcaseVariants:(selected.showcaseVariants??[]).map((v,i)=>i===index?{...v,...value}:v)});
       const product=catalogProducts.find(p=>p.id===variant.productId);
       const previewImage=variant.images[0]&&validCampaignImage(variant.images[0])?variant.images[0]:product?.image;
       const projection=product?resolveShowcaseVariant({...selected,status:"active",showcaseVariants:[{...variant,enabled:true}]},product,variant.startsOn):null;
       return <div key={variant.id} className={styles.variantEditor}>
         <label>Ativar nesta campanha <input type="checkbox" checked={variant.enabled} onChange={e=>update({enabled:e.target.checked})}/></label>
         <label>Nome interno<input value={variant.name} maxLength={90} onChange={e=>update({name:e.target.value})}/></label>
         <div><AdminChoiceSelect label="Produto" value={variant.productId} onChange={(id:string)=>update({productId:id})} options={[...(!product?[{value:variant.productId,label:"Produto não localizado"}]:[]),...catalogProducts.map(p=>({value:p.id,label:p.name}))]}/></div>
         <label>Chamada<input value={variant.title} maxLength={90} onChange={e=>update({title:e.target.value})}/></label>
         <label>Texto de apoio<input value={variant.subtitle} maxLength={140} onChange={e=>update({subtitle:e.target.value})}/></label>
         <label>Início (inclusive)<AdminDateField label="Início" value={variant.startsOn} onChange={(v) => update({startsOn:v})} /></label>
         <label>Fim (exclusivo)<AdminDateField label="Fim" value={variant.endsBefore} onChange={(v) => update({endsBefore:v})} /></label>
         <label>Prioridade<AdminNumberField max={999} value={variant.priority} onChange={raw=>update({priority:Number(raw)})}/></label>
         <div className={styles.variantWide}><strong>Dias da semana (vazio = todo o período, se não houver datas especiais)</strong><div className={styles.variantDays}>{["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map((day,n)=><button key={day} type="button" aria-pressed={variant.weekdays.includes(n)} onClick={()=>update({weekdays:variant.weekdays.includes(n)?variant.weekdays.filter(d=>d!==n):[...variant.weekdays,n]})}>{day}</button>)}</div></div>
         <label className={styles.variantWide}>Datas especiais / feriados (AAAA-MM-DD, uma por linha)<textarea rows={2} value={variant.specialDates.join("\n")} onChange={e=>update({specialDates:e.target.value.split("\n")})}/></label>
         <label className={styles.variantWide}>Até 4 referências de mídia aprovadas (uma por linha; primeira = manual)<textarea rows={3} value={variant.images.join("\n")} onChange={e=>update({images:e.target.value.split("\n")})}/></label>
         <div><AdminChoiceSelect label="Seleção de imagem" value={variant.rotation==="daily"?"daily":"manual"} onChange={(v:"manual"|"daily")=>update({rotation:v})} options={[{value:"manual",label:"Primeira imagem"},{value:"daily",label:"Rotação diária"}]}/></div>
         <label>Preço gravado na arte (opcional)<AdminNumberField prefix="R$" value={variant.expectedPrice??""} onChange={raw=>update({expectedPrice:raw===""?null:Number(raw)})}/></label>
         <div className={styles.variantPreview}><small>Prévia mobile · catálogo original preservado</small>{previewImage&&<img src={previewImage} alt={product?.name||"Produto"} onError={e=>{if(product?.image&&e.currentTarget.getAttribute("src")!==product.image)e.currentTarget.src=product.image;else e.currentTarget.hidden=true}}/>}<strong>{product?.name||"Produto não localizado"}</strong><span>{variant.title}</span><small>{variant.subtitle}</small><b>{product?"R$ "+product.price.toFixed(2).replace(".",","):"—"}</b><small>{projection?"Elegível na data inicial":"Verifique período, dias e preço para ativação"}</small></div>
         <button type="button" disabled={(selected.showcaseVariants?.length??0)>=12} onClick={()=>patch({showcaseVariants:[...(selected.showcaseVariants??[]),{...variant,id:"var-"+Date.now(),enabled:false,name:"Cópia de "+variant.name}]})}>Duplicar (desativada)</button>
         <button type="button" onClick={()=>update({enabled:false})}>Restaurar apresentação padrão</button>
       </div>;
     })}
   </details>
   {selected.requiredOfferName&&<p className={styles.notice} data-step-group="visual">Banner protegido por oferta: só será exibido quando {selected.requiredOfferName} estiver disponível pelo preço de {selected.requiredOfferPrice!=null?`R$ ${selected.requiredOfferPrice.toFixed(2).replace(".",",")}`:"catálogo"}. Não altera o preço no checkout.</p>}
   <details className={styles.section} data-step-group="visual" open={!contrastOk}><summary className={styles.foldSummary}><strong>Paleta dos detalhes promocionais</strong><small>Fundo/superfície/texto definem apenas a prévia e os elementos da campanha; nunca substituem o fundo nem o texto do site. Personalize etiqueta e destaque sem afetar os cards.</small></summary>
     <div className={styles.colors}>{COLOR_FIELDS.map(({key,title})=><button type="button" key={key} onClick={()=>setColorPicker(key)}><i style={{background:selected.palette[key]}}/><span>{title}<small>{selected.palette[key]}</small></span></button>)}</div>
     <p className={contrastOk?styles.goodContrast:styles.badContrast}>{contrastOk?"Cores com contraste adequado.":"Contraste insuficiente: ajuste cores de texto e fundo antes de publicar."}</p>
   </details>
   <div className={styles.section} data-step-group="mensagens"><div><strong>Mensagens da campanha</strong><small>Cada momento liga e desliga sozinho.</small></div><CampaignMessagesEditor campaign={selected} onChange={messages=>patch({messages})}/></div>
   <div className={styles.previewHead} data-step-group="previa"><div><Eye size={18}/><strong>Prévia do tema</strong></div><div className={styles.previewSwitch}><button type="button" data-active={preview==="desktop"} onClick={()=>setPreview("desktop")}><Monitor size={15}/>Desktop</button><button type="button" data-active={preview==="mobile"} onClick={()=>setPreview("mobile")}><Smartphone size={15}/>Mobile</button></div></div>
   <div className={styles.previewOuter} data-step-group="previa"><div className={styles.previewDevice} data-mobile={preview==="mobile"} style={{background:appearance==="theme"?selected.palette.background:"#f5f3ef",color:appearance==="theme"?selected.palette.text:"#171717"}}><div className={styles.previewHeader} style={{background:appearance==="theme"?selected.palette.surface:"#fff",color:appearance==="theme"?selected.palette.text:"#171717"}}><strong>Da Família Lanches</strong><small>Prévia</small></div>{(preview==="mobile"?selected.bannerMobile||selected.bannerDesktop:selected.bannerDesktop)?<img className={styles.previewBanner} src={preview==="mobile"?selected.bannerMobile||selected.bannerDesktop:selected.bannerDesktop} alt="Prévia do banner"/>:<div className={styles.previewPlaceholder}>Envie um banner para visualizar a campanha.</div>}<div className={styles.previewCopy} style={{background:appearance==="theme"?selected.palette.surface:"#171717",color:appearance==="theme"?selected.palette.text:"#fff"}}><small style={{color:selected.palette.accent}}>{selected.slogan}</small><strong>{selected.headline}</strong><span style={{color:appearance==="theme"?selected.palette.muted:"#ccc"}}>{selected.subtitle}</span><button type="button" style={{background:selected.palette.button,color:selected.palette.buttonText}}>{selected.cta||"Ver ofertas"}<ArrowRight size={15}/></button><em style={{background:selected.palette.badge,color:selected.palette.badgeText}}>{selected.badgeLabel||"OFERTA"}</em></div></div></div>
   <p className={styles.scopeDisclaimer} data-step-group="previa">Prévia da campanha: fundo padrão permanece intacto. Somente banner, badges e elementos pontuais recebem cores de campanha.</p>
   <button type="button" className={styles.advancedToggle} data-step-group="geral" aria-expanded={showAdvanced} onClick={()=>setShowAdvanced(s=>!s)}>{showAdvanced?"Ocultar opções avançadas":"Título da Home, requisitos da oferta e mais opções"}<ChevronRight size={16}/></button>
   {showAdvanced&&<div className={styles.formGrid} data-step-group="geral">
     <label className={styles.wide}>Título da Home (não muda páginas de produto)<input value={selected.seoTitle} onChange={e=>patch({seoTitle:e.target.value})} maxLength={130}/></label>
     <label className={styles.wide}>Descrição da Home<input value={selected.seoDescription} onChange={e=>patch({seoDescription:e.target.value})} maxLength={200}/></label>
     <label>Oferta exigida para mostrar o banner<input value={selected.requiredOfferName} onChange={e=>patch({requiredOfferName:e.target.value})} placeholder="Ex.: 5 UAI"/></label>
     <label>Preço exigido (R$)<AdminNumberField prefix="R$" value={selected.requiredOfferPrice??""} onChange={raw=>patch({requiredOfferPrice:raw===""?null:Number(raw)})}/></label>
     <button type="button" className={styles.restore} onClick={()=>{const preset=DEFAULT_VISUAL_CAMPAIGNS.find(x=>x.id===selected.id);if(preset)patch({...preset,palette:{...preset.palette},scopes:[...preset.scopes]})}} disabled={!DEFAULT_VISUAL_CAMPAIGNS.some(x=>x.id===selected.id)}><RotateCcw size={16}/> Restaurar modelo original desta campanha</button>
   </div>}
   {previous&&<section className={styles.section}><div><strong>Versão anterior</strong><small>Recupere como rascunho, confira a prévia e salve somente se desejar republicar. As imagens continuam referenciadas.</small></div><button type="button" className={styles.advancedToggle} disabled={busy||!loaded||conflict||dirty} onClick={()=>{setItems(previous);setSelectedId(previous[0]?.id||"");setNotice("Versão anterior carregada como rascunho. Nada foi publicado ainda.")}}><RotateCcw size={16}/> Recuperar versão anterior</button>{dirty&&<small>Salve ou descarte as alterações atuais antes de recuperar uma versão.</small>}</section>}
   {conflict&&<div className={styles.section}><strong>Revisão necessária</strong><button type="button" className={styles.advancedToggle} disabled={busy} onClick={async()=>{if(!(await confirmAction({title:"Descartar rascunho?",text:"Descartar o rascunho local e carregar a versão confirmada?",confirm:"Descartar"})))return;setLoaded(false);setReloadEpoch(x=>x+1)}}>Descartar rascunho e recarregar</button></div>}
   {notice&&<DflNotice surface="dark" tone={noticeTone(notice)}>{notice}</DflNotice>}
   <div className={styles.publishBar}><div><strong>{loaded?"Publicação segura":"Carregamento pendente"}</strong><small>{plural(items.length, "campanha", "campanhas")} · nenhuma alteração em pedidos, preços ou regras comerciais</small></div><button type="button" disabled={!loaded||busy||conflict||!!uploading||!contrastOk||!isDateISO(selected.startsOn)||!isDateISO(selected.endsOn)||selected.endsOn<selected.startsOn} onClick={()=>void save()}><Save size={18}/>{busy?"Salvando na nuvem…":"Salvar e publicar"}</button></div>
   {datePicker&&<DateDialog key={`${datePicker}-${selectedId}`} value={selected[datePicker]} label={datePicker==="startsOn"?"Data de início":"Data de término"} onPick={v=>patch({[datePicker]:v})} onClose={()=>setDatePicker(null)}/>}
   {colorPicker&&<ColorDialog key={`${colorPicker}-${selectedId}`} name={COLOR_FIELDS.find(c=>c.key===colorPicker)?.title||"Cor"} value={selected.palette[colorPicker]} onPick={v=>setPalette(colorPicker,v)} onClose={()=>setColorPicker(null)}/>}
 </section>;
}
