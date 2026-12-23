"use client";
import{useEffect,useMemo,useRef,useState}from"react";import{Save,Plus,Trash2,Bot,DoorOpen,DoorClosed,FlaskConical,ShoppingBag,MessageCircle,ShieldCheck}from"lucide-react";import{doc,serverTimestamp,runTransaction}from"firebase/firestore";import{db}from"@/lib/firebase";
import{DAYS,evaluateStoreStatus,resolveOperationalNotice,normalizeOperationalNotice,normalizeStoreSettings,prepareOperationalNotice,operationalNoticeMaxMinutes,OPERATIONAL_EDITORIAL_TITLES,OPERATIONAL_EDITORIAL_SUPPORT,type OperationalNoticeKind,type DayKey,type StoreException,type StoreMode,type StoreSettings}from"@/lib/storeSchedule";
import { ChangeHistory } from "./ChangeHistory";
import { recordChange } from "@/lib/changeHistoryClient";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import styles from"./StoreOperationAdmin.module.css";
import {storeSettingsPatch,type StoreEditField} from "@/lib/storeSettingsPatch";
import {validCampaignImage} from "@/lib/visualCampaigns";
import {OperationalNoticeArt} from "@/components/ui/OperationalNoticeArt";
import { DflNotice } from "@/components/ui/DflNotice";
import { AdminChoiceSelect } from "./ui/AdminChoiceSelect";
import { haptic } from "@/lib/haptics";
import{useAdminStoreSettings}from"@/hooks/useAdminStoreSettings";
import{useAdminConfirm,useAdminFeedback}from"@/components/admin/ui/AdminExperienceProvider";
export function StoreOperationAdmin(){const confirm=useAdminConfirm();const {show:showFeedback}=useAdminFeedback();const{settings:liveSettings,ready,error:storeError}=useAdminStoreSettings();const[s,setS]=useState<StoreSettings>(liveSettings),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 const[ex,setEx]=useState<StoreException>({date:"",closed:true,label:""});
 const[noticeKind,setNoticeKind]=useState<OperationalNoticeKind>("extended");
 const[noticeMinutes,setNoticeMinutes]=useState(15);
 const[noticeTitle,setNoticeTitle]=useState("");const[noticeSupport,setNoticeSupport]=useState("");const[noticeImage,setNoticeImage]=useState("");const[noticeImageApproved,setNoticeImageApproved]=useState(false);
 const noticeLock=useRef(false);
 const[noticeNow,setNoticeNow]=useState(()=>Date.now());
 useEffect(()=>{const timer=window.setInterval(()=>setNoticeNow(Date.now()),15000);return()=>window.clearInterval(timer)},[]);
 const publishedNotice=resolveOperationalNotice({...evaluateStoreStatus(liveSettings,new Date(noticeNow)),confirmed:ready&&!storeError,operationalNotice:liveSettings.operationalNotice},noticeNow);
 const imageValid=!noticeImage.trim()||(validCampaignImage(noticeImage.trim())&&noticeImageApproved);
 const noticeInput={kind:noticeKind,minutes:noticeMinutes,title:noticeTitle,support:noticeSupport,image:noticeImage.trim(),neutralImageApproved:noticeImageApproved};
 const candidate=imageValid?prepareOperationalNotice(liveSettings,noticeInput,noticeNow):null;
 const previewNotice=candidate&&ready&&!storeError?resolveOperationalNotice({...evaluateStoreStatus(liveSettings,new Date(noticeNow)),confirmed:true,operationalNotice:candidate},noticeNow):null;
 const publishNotice=async(clear=false)=>{
  if(busy||noticeLock.current||saveLock.current||!ready||storeError)return;
  if(!clear&&(!candidate||!previewNotice)){setMsg("Não foi possível publicar este aviso com o funcionamento atual.");return;}
  noticeLock.current=true;
  const expected=JSON.stringify(liveSettings.operationalNotice??null);
  try{
   const approved=await confirm({title:clear?"Retirar aviso publicado?":"Confirmar aviso operacional?",message:clear?"O site voltará à comunicação automática.":"Confirme que a informação representa a operação real agora e que a arte, se usada, é neutra e aprovada. O aviso expira automaticamente, sem alterar pedidos, preços ou rotas.",tone:"warning",confirmLabel:clear?"Retirar aviso":"Confirmar e publicar"});
   if(!approved)return;
   setBusy(true);
   const ref=doc(db,"settings","loja");
   await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(!snap.exists())throw Error("OPERATION_UNCONFIRMED");
    const actual=normalizeStoreSettings(snap.data());
    if(JSON.stringify(normalizeOperationalNotice(actual.operationalNotice))!==expected)throw Error("NOTICE_CONFLICT");
    const now=Date.now();
    const next=clear?null:prepareOperationalNotice(actual,noticeInput,now);
    if(!clear&&!next)throw Error("OPERATION_CHANGED");
    tx.set(ref,{operationalNotice:next,updatedAt:serverTimestamp()},{merge:true});
   });
   setNoticeNow(Date.now());setMsg(clear?"Aviso retirado.":"Configuração do aviso confirmada na nuvem; o site atualiza pela leitura existente.");
  }catch(error){setMsg(error instanceof Error&&error.message==="NOTICE_CONFLICT"?"Falha: outro aviso foi alterado. Confira o estado efetivo antes de tentar novamente.":"Não foi possível confirmar o aviso. Confira o funcionamento e tente novamente.");}
  finally{noticeLock.current=false;setBusy(false);}
 };
 // DFL-R100-FINAL-POLISH: fonte explicita para replicar somente horas em dias abertos.
 const[copySourceDay,setCopySourceDay]=useState<DayKey>("fri");
 const editingSchedule = useRef(false);
 const scheduleBase=useRef(liveSettings.schedule),saveLock=useRef(false);
 useEffect(()=>{if(ready&&!storeError&&!editingSchedule.current){scheduleBase.current=liveSettings.schedule;setS(liveSettings)}},[ready,liveSettings,storeError]);
 // Estado efetivo vem da nuvem; edicoes locais de horario nao simulam loja aberta.
 const current=useMemo(()=>evaluateStoreStatus(liveSettings,new Date(noticeNow)),[liveSettings,noticeNow]);
 const scheduleDirty=JSON.stringify(s.schedule)!==JSON.stringify(scheduleBase.current);
 const scheduleSource: DayKey | undefined = s.schedule[copySourceDay].enabled ? copySourceDay : DAYS.find(({key})=>s.schedule[key].enabled)?.key;
 useEffect(()=>{if(!scheduleDirty)editingSchedule.current=false},[scheduleDirty]);
 const save=async(next:StoreSettings,text:string,fields:readonly StoreEditField[])=>{
  if(busy||saveLock.current||noticeLock.current||!ready||storeError)return false;
  saveLock.current=true;setBusy(true);
  const expected={...s,schedule:scheduleBase.current};
  try{
   let previous:unknown=null;
   const merged=await runTransaction(db,async tx=>{
    const ref=doc(db,"settings","loja"),snap=await tx.get(ref);
    if(!snap.exists())throw Error("OPERATION_UNCONFIRMED");
    previous=snap.data();
    const actual=normalizeStoreSettings(snap.data()),patch=storeSettingsPatch(expected,next,actual,fields);
    if(Object.keys(patch).length)tx.set(ref,{...patch,updatedAt:serverTimestamp()},{merge:true});
    return {...actual,...patch};
   });
   if(fields.includes("schedule")||!scheduleDirty){scheduleBase.current=merged.schedule;setS(merged);editingSchedule.current=false;}
   else setS({...merged,schedule:s.schedule});
   recordChange("store",previous);
   setMsg(text);haptic("success");return true;
  }catch(e){setMsg(e instanceof Error&&e.message==="STORE_SETTINGS_CONFLICT"?"Outra alteração foi publicada. Confira a configuração atual; suas edições foram preservadas.":"Falha ao salvar funcionamento.");haptic("error");return false}
  finally{saveLock.current=false;setBusy(false)}
 };
 const mode=async(m:StoreMode)=>{
  if(m===s.mode||busy||storeError||!ready)return;
  if(scheduleDirty){
   const approved=await confirm({title:"Horários ainda não salvos",message:"Ao mudar o modo, suas alterações de horários também serão salvas. Deseja continuar?",tone:"warning",confirmLabel:"Salvar tudo e continuar"});
   if(!approved)return;
  }
  const risky=m==="force_open"||m==="force_closed";
  if(risky){
   const approved=await confirm({
    title:m==="force_open"?"Abrir a loja manualmente?":"Fechar a loja manualmente?",
    message:"O controle manual ficará ativo até você voltar para Automático.",
    confirmLabel:m==="force_open"?"Abrir loja":"Fechar loja",
    tone:m==="force_closed"?"danger":"warning",
   });
   if(!approved)return;
  }
  void save({...s,mode:m},m==="auto"?"Modo automático ativado.":m==="force_open"?"Loja forçada como aberta.":m==="test_open"?"Manutenção ativada. Agendamentos bloqueados; somente testes imediatos autorizados.":m==="platforms_pickup_only"?"Modo Plataformas ativado. Site somente retirada; entregas pelas plataformas.":"Loja forçada como fechada.",scheduleDirty?["mode","schedule"]:["mode"]);
 };
 const[testEmail,setTestEmail]=useState("");
 // R58: o feedback global nao fica preso no container transformado da pagina.
 useEffect(()=>{if(!msg)return;showFeedback({tone:/falha|erro|inválid|não foi possível|outra alteração/i.test(msg)?"error":"success",title:"Funcionamento da loja",message:msg,key:"dfl-store-operation"});setMsg("")},[msg,showFeedback]);
 const addTestEmail=()=>{const email=testEmail.trim().toLowerCase();if(!email||!email.includes("@"))return setMsg("Informe um e-mail válido.");if(s.testAllowedEmails.includes(email))return setMsg("Esse e-mail já está liberado.");setTestEmail("");void save({...s,testAllowedEmails:[...s.testAllowedEmails,email]},"E-mail liberado para teste.",["testAllowedEmails"])};
 const removeTestEmail=(email:string)=>void save({...s,testAllowedEmails:s.testAllowedEmails.filter(x=>x!==email)},"E-mail removido do teste.",["testAllowedEmails"]);
 const addEx=()=>{if(!ex.date)return setMsg("Escolha a data.");if(!ex.closed&&(!ex.open||!ex.close))return setMsg("Informe abertura e fechamento.");void save({...s,exceptions:[...s.exceptions.filter(x=>x.date!==ex.date),ex].sort((a,b)=>a.date.localeCompare(b.date))},"Exceção salva.",["exceptions"]).then(ok=>{if(ok)setEx({date:"",closed:true,label:""})})};
 if(!ready)return<div className={styles.state}>Carregando funcionamento...</div>;
 return<section className={styles.root}>
  {storeError&&<DflNotice tone="warning" surface="dark">{storeError} As alterações locais foram mantidas; publicação indisponível até confirmar a configuração.</DflNotice>}
  {scheduleDirty && <div className={styles.r35DirtyNotice} role="status"><div><strong>Horários alterados, mas ainda não salvos</strong><small>O funcionamento público continua usando a agenda publicada. Salve a agenda ou descarte as edições.</small></div><button type="button" disabled={busy} onClick={()=>{scheduleBase.current=liveSettings.schedule;setS(liveSettings);editingSchedule.current=false;setMsg("Edições locais descartadas. A configuração publicada não mudou.");haptic("step")}}>Descartar edições</button></div>}
  <div className={styles.current} data-open={current.isOpen}><div><span>Estado efetivo</span><strong>{storeError?"Estado não confirmado":current.isOpen?"Loja aberta":"Loja fechada"}</strong><small>{current.message}</small>{!storeError&&(current.isOpen?current.nextCloseLabel:current.nextOpenLabel)?<p className={styles.nextEvent}><span>{current.isOpen?"Fecha":"Próxima abertura"}</span><strong>{current.isOpen?current.nextCloseLabel:current.nextOpenLabel}</strong></p>:null}<small className={styles.publishedLine} data-dirty={scheduleDirty} data-error={Boolean(storeError)}>{storeError?"Configuração não confirmada":scheduleDirty?"Alterações ainda não publicadas":"Configuração publicada"} · Modo {s.mode==="auto"?"automático":s.mode==="force_open"?"aberto manualmente":s.mode==="force_closed"?"fechado manualmente":s.mode==="platforms_pickup_only"?"plataformas":"teste controlado"}</small></div><b>{current.source==="manual"?"MANUAL":current.source==="exception"?"Exceção":"Automático"}</b></div>
  <div className={styles.block}><header><div><span>Controle</span><strong>Modo de funcionamento</strong></div><p>O modo manual tem prioridade sobre a agenda.</p></header><div className={styles.modes}>
   {([["auto","Automático","Segue os horários",Bot],["force_open","Forçar aberto","Ignora a agenda",DoorOpen],["force_closed","Forçar fechado","Fecha temporariamente",DoorClosed],["test_open","Manutenção","Somente testes autorizados",FlaskConical],["platforms_pickup_only","Modo Plataformas","Site só retirada · segue a agenda",ShoppingBag]]as const).map(([m,t,c,Icon])=><button key={m} data-active={s.mode===m} disabled={busy} onClick={()=>{haptic("step");void mode(m)}}><i><Icon size={17}/></i><span><strong>{t}</strong><small>{c}</small></span></button>)}
  </div>{s.mode==="platforms_pickup_only"&&<div className={styles.testAccess}><strong>Retirada no Site · entrega nas plataformas</strong><p>A agenda continua válida. Pedidos imediatos e agendados no Site serão exclusivamente para retirada. Para voltar a oferecer entrega própria, selecione Automático.</p><div className={styles.platformBot}><div className={styles.platformBotHead}><MessageCircle size={21}/><div><strong>Assistente de atendimento</strong><small>WhatsApp · Modo Plataformas e horário de funcionamento</small></div><button type="button" role="switch" aria-label="Resposta automática do Modo Plataformas" aria-checked={s.platformReplyEnabled!==false} disabled={busy} data-on={s.platformReplyEnabled!==false} onClick={()=>void save({...s,platformReplyEnabled:s.platformReplyEnabled===false},"Preferência de resposta automática salva.",["platformReplyEnabled"])}><i/></button></div><p>Responde apenas dentro da agenda cadastrada, inclusive exceções. Envia os links uma vez por cliente a cada expediente, se você ainda não respondeu.</p><AdminChoiceSelect label="Tempo antes de responder" value={String(s.platformReplyDelaySeconds??10) as "0"|"10"|"30"} disabled={busy||s.platformReplyEnabled===false} options={[{value:"0",label:"Imediatamente"},{value:"10",label:"10 segundos (recomendado)"},{value:"30",label:"30 segundos"}]} onChange={(v:"0"|"10"|"30")=>void save({...s,platformReplyDelaySeconds:Number(v) as 0|10|30},"Tempo de resposta atualizado.",["platformReplyDelaySeconds"])}/><small className={styles.platformBotSafety}><ShieldCheck size={15}/> Sem duplicação · cancela após resposta humana · sem prévia de links</small><small>Preferência publicada; o envio depende da conexão certificada do WhatsApp.</small></div></div>}{s.mode==="test_open"&&<div className={styles.testAccess}>
   <div className={styles.testTitle}>E-mails liberados para pedido imediato</div>
   <div className={styles.testForm}><input type="email" value={testEmail} onChange={e=>setTestEmail(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addTestEmail()}}} placeholder="email@exemplo.com" className={styles.testInput}/><button disabled={busy} onClick={addTestEmail} className={styles.testAdd}>Liberar</button></div>
   <div className={styles.testList}>{s.testAllowedEmails.length?s.testAllowedEmails.map(email=><div key={email} className={styles.testRow}><span className={styles.testEmail}>{email}</span><button disabled={busy} onClick={()=>removeTestEmail(email)} className={styles.testRemove}>Remover</button></div>):<small>Nenhum e-mail liberado.</small>}</div>
  </div>}</div>
  <details data-dfl-fold="" className={styles.block} open={false}><summary className={styles.foldSummary}><div><span>Comunicação operacional</span><strong>Avisos temporários no cardápio</strong></div><p>O funcionamento real sempre tem prioridade. Nenhum aviso altera prazo contratual, frete, pedido ou rota.</p></summary>
    <div className={styles.noticeEditor}>
      <AdminChoiceSelect label="Tipo de aviso" value={noticeKind} disabled={busy} onChange={(value:OperationalNoticeKind)=>{setNoticeKind(value);setNoticeMinutes(15);setNoticeTitle("");setNoticeSupport("");setNoticeImage("");setNoticeImageApproved(false);}} options={[{value:"reduced",label:"Preparo com prazo reduzido"},{value:"extended",label:"Preparo com prazo maior"},{value:"last_route",label:"Última rota confirmada"},{value:"pickup",label:"Retirada no balcão"},{value:"return",label:"Próximo expediente real"},{value:"neutral",label:"Comunicado neutro"}]}/>
      <AdminChoiceSelect label="Vigência" value={String(noticeMinutes)} disabled={busy} onChange={(value:string)=>setNoticeMinutes(Number(value))} options={[10,15,30,60].filter(minutes=>minutes<=operationalNoticeMaxMinutes(noticeKind)).map(minutes=>({value:String(minutes),label:`${minutes} minutos`}))}/>
      <AdminChoiceSelect label="Título editorial" value={noticeTitle} disabled={busy} onChange={(value:string)=>setNoticeTitle(value)} options={[{value:"",label:"Automático"},...OPERATIONAL_EDITORIAL_TITLES[noticeKind].map(title=>({value:title,label:title}))]}/>
      <AdminChoiceSelect label="Texto de apoio" value={noticeSupport} disabled={busy} onChange={(value:string)=>setNoticeSupport(value)} options={OPERATIONAL_EDITORIAL_SUPPORT.map(text=>({value:text,label:text||"Sem texto adicional"}))}/>
      <small>As opções editoriais preservam a informação operacional. Horários e prazos são derivados da configuração real.</small>
      <label>Referência de arte neutra aprovada (opcional)<input value={noticeImage} maxLength={420} disabled={busy} onChange={e=>{setNoticeImage(e.target.value);setNoticeImageApproved(false)}} placeholder="/img/campaign/…webp"/></label>
      {noticeImage.trim()&&<label className={styles.noticeApproval}><input type="checkbox" checked={noticeImageApproved} disabled={busy} onChange={e=>setNoticeImageApproved(e.target.checked)}/> Confirmo que a arte aprovada não contém preço, data, prazo, modalidade ou texto de disponibilidade gravado.</label>}
      {!imageValid&&<small role="alert">Selecione uma referência de campanha permitida e confirme a arte neutra.</small>}
      <div className={styles.noticePreview}><small>Prévia</small>{previewNotice?<>{previewNotice.image&&<OperationalNoticeArt key={previewNotice.image} source={previewNotice.image}/>}<strong>{previewNotice.title}</strong><span>{previewNotice.description}</span>{previewNotice.support&&<span>{previewNotice.support}</span>}</>:<span>A operação atual não permite este aviso.</span>}</div>
      <div className={styles.noticePreview}><small>Estado efetivo</small>{publishedNotice?.image&&<OperationalNoticeArt key={publishedNotice.image} source={publishedNotice.image}/>}<strong>{publishedNotice?.title??"Comunicação automática"}</strong><span>{publishedNotice?.description??"Sem aviso manual elegível."}</span>{publishedNotice?.support&&<span>{publishedNotice.support}</span>}{liveSettings.operationalNotice&&liveSettings.operationalNotice.expiresAt>noticeNow&&<small>Válido até {new Date(liveSettings.operationalNotice.expiresAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"})}</small>}</div>
      <div className={styles.noticeActions}><button type="button" disabled={busy||!!storeError||!previewNotice} onClick={()=>void publishNotice()}>Publicar aviso</button><button type="button" disabled={busy||!!storeError||!liveSettings.operationalNotice} onClick={()=>void publishNotice(true)}>Restaurar automático</button></div>
    </div>
  </details>
  <div className={styles.r97SchedulePulse} role="status"><strong>Conferência da semana</strong><span>{DAYS.filter(({key})=>s.schedule[key].enabled).length} {DAYS.filter(({key})=>s.schedule[key].enabled).length===1?"dia":"dias"} com atendimento previsto · {s.exceptions.length} {s.exceptions.length===1?"exceção cadastrada":"exceções cadastradas"}</span><small>{scheduleDirty ? "Você está vendo alterações locais ainda não publicadas." : "Agenda exibida sincronizada com a configuração atual."}</small></div>
  {/* DFL-R98-MACRO-FINAL: atalho de padronizacao, altera apenas rascunho local. */}
  <details data-dfl-fold="" className={styles.block}><summary className={styles.foldSummary}><div><span>Atalho</span><strong>Copiar horário para outros dias</strong></div></summary>
  <div className={styles.r98ScheduleTools}>
    <strong>Horários em lote</strong>
    <span>Escolha um dia aberto como referência. Só as horas dos outros dias ativos serão copiadas; você precisa salvar depois.</span>
    <AdminChoiceSelect label="Dia de referência para horários" value={scheduleSource ?? ""} disabled={busy || !scheduleSource} onChange={(next:DayKey | "")=>{if(next)setCopySourceDay(next);}} options={[
      ...(!scheduleSource?[{value:"" as const,label:"Nenhum dia ativo"}]:[]),
      ...DAYS.filter(({key})=>s.schedule[key].enabled).map(({key,label})=>({value:key,label}))
    ]}/>
    <button type="button" disabled={busy || !scheduleSource} onClick={() => {
      if (!scheduleSource) return;
      const nextSchedule = { ...s.schedule };
      for (const {key} of DAYS) if (key !== scheduleSource && nextSchedule[key].enabled) nextSchedule[key] = { ...nextSchedule[key], open: s.schedule[scheduleSource].open, close: s.schedule[scheduleSource].close };
      editingSchedule.current = true;
      setS({ ...s, schedule: nextSchedule });
      setMsg("Horários copiados para o rascunho. Confira e salve quando estiver pronto.");
      haptic("step");
    }}>Aplicar horário do dia escolhido</button>
  </div>
  </details>
  <section className={styles.weekGlance} aria-label="Resumo da agenda semanal" data-testid="week-glance"><div className={styles.weekGlanceHead}><div><strong>Agenda semanal</strong><small>{DAYS.filter(({key})=>s.schedule[key].enabled).length} dias de atendimento</small></div><button type="button" onClick={()=>{const el=document.getElementById("dfl-agenda-details") as HTMLDetailsElement|null;if(el){el.open=true;el.scrollIntoView({behavior:"smooth",block:"start"})}}}>Editar horários</button></div><ul className={styles.weekChips}>{[...DAYS.slice(1),DAYS[0]].map(({key,label})=>{const d=s.schedule[key];return<li key={key} data-on={d.enabled} aria-label={d.enabled?`${label}: ${d.open} às ${d.close}`:`${label}: fechado`} title={d.enabled?`${d.open} às ${d.close}`:"Fechado"}><span aria-hidden="true">{label[0]}</span></li>})}</ul></section>
  <details data-dfl-fold="" id="dfl-agenda-details" className={styles.block} open={scheduleDirty}><summary className={styles.foldSummary}><div><span>Agenda semanal</span><strong>Dias e horários</strong></div><p>Horário de Brasília.</p></summary>{scheduleDirty&&<p className={styles.scheduleNotice} role="status">Você tem horários editados que ainda não foram publicados.</p>}<div className={styles.week}>{DAYS.map(({key,label})=>{const d=s.schedule[key];return<div className={styles.day} data-enabled={d.enabled} key={key}>
   <label className={styles.toggle}><input type="checkbox" checked={d.enabled} onChange={e=>{editingSchedule.current=true;setS({...s,schedule:{...s.schedule,[key]:{...d,enabled:e.target.checked}}})}}/><strong>{label}</strong><b>{d.enabled?"Aberto":"Fechado"}</b></label>
   {d.enabled&&<div className={styles.times}><label>Abre<input type="time" value={d.open} onChange={e=>{editingSchedule.current=true;setS({...s,schedule:{...s.schedule,[key]:{...d,open:e.target.value}}})}}/></label><label>Fecha<input type="time" value={d.close} onChange={e=>{editingSchedule.current=true;setS({...s,schedule:{...s.schedule,[key]:{...d,close:e.target.value}}})}}/></label></div>}
  </div>})}</div><button className={styles.save} disabled={busy||!!storeError||!scheduleDirty} onClick={()=>void save(s,"Horários atualizados.",["schedule"])}>{busy?"Salvando...":scheduleDirty?<><Save size={15}/>Salvar horários</>:"Horários salvos"}</button></details>
  <details data-dfl-fold="" className={styles.block} open={false}><summary className={styles.foldSummary}><div><span>Exceções</span><strong>Feriados e dias especiais</strong></div><p>A exceção vence a agenda daquele dia.</p></summary><div className={styles.exform}>
   <label>Data<AdminDateField label="Data da exceção" value={ex.date} onChange={(v) => setEx({...ex,date:v})} /></label><label className={styles.closed}><input type="checkbox" checked={ex.closed} onChange={e=>setEx({...ex,closed:e.target.checked,...(!e.target.checked?{open:ex.open||"18:00",close:ex.close||"23:00"}:{})})}/>Fechado o dia todo</label>
   {!ex.closed&&<><label>Abre<input type="time" value={ex.open??"18:00"} onChange={e=>setEx({...ex,open:e.target.value})}/></label><label>Fecha<input type="time" value={ex.close??"23:00"} onChange={e=>setEx({...ex,close:e.target.value})}/></label></>}
   <label className={styles.note}>Observação<input value={ex.label??""} onChange={e=>setEx({...ex,label:e.target.value})} placeholder="Ex.: feriado"/></label><button disabled={busy} onClick={addEx}><Plus size={15}/>Adicionar</button>
  </div>{s.exceptions.length>0&&<div className={styles.exceptions}>{s.exceptions.map(x=><div key={x.date}><span><strong>{x.date.split("-").reverse().join("/")}</strong><small>{x.label||"Exceção"}</small></span><b>{x.closed?"FECHADO":`${x.open}–${x.close}`}</b><button onClick={()=>void save({...s,exceptions:s.exceptions.filter(y=>y.date!==x.date)},"Exceção removida.",["exceptions"])}><Trash2 size={14}/></button></div>)}</div>}</details>

  <ChangeHistory target="store" onReverted={()=>{editingSchedule.current=false;setMsg("Configuração anterior restaurada.");}} />
 </section>}
// DFL-R35-OPERATION-DRAFT
