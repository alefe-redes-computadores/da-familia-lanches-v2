"use client";
import{useEffect,useMemo,useRef,useState}from"react";import{Check,Save,Plus,Trash2,Bot,DoorOpen,DoorClosed,FlaskConical,ShoppingBag,MessageCircle,ShieldCheck,Pencil}from"lucide-react";import{doc,serverTimestamp,runTransaction}from"firebase/firestore";import{auth,db}from"@/lib/firebase";import{publicarMudancaNoSite}from"@/lib/publicarCardapio";
import{DAYS,evaluateStoreStatus,resolveOperationalNotice,normalizeOperationalNotice,normalizeStoreSettings,prepareOperationalNotice,operationalNoticeMaxMinutes,OPERATIONAL_EDITORIAL_TITLES,OPERATIONAL_EDITORIAL_SUPPORT,type OperationalNoticeKind,type DayKey,type StoreException,type StoreMode,type StoreSettings}from"@/lib/storeSchedule";
import { ChangeHistory } from "./ChangeHistory";
import { recordChange } from "@/lib/changeHistoryClient";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import styles from"./StoreOperationAdmin.module.css";
import { AdminSection } from "@/components/admin/ui/AdminSection";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import {storeSettingsPatch,type StoreEditField} from "@/lib/storeSettingsPatch";
import {validCampaignImage} from "@/lib/visualCampaigns";
import {OperationalNoticeArt} from "@/components/ui/OperationalNoticeArt";
import { DflNotice } from "@/components/ui/DflNotice";
import { AdminChoiceSelect } from "./ui/AdminChoiceSelect";
import { haptic } from "@/lib/haptics";
import{useAdminStoreSettings}from"@/hooks/useAdminStoreSettings";
import{useAdminConfirm,useAdminFeedback}from"@/components/admin/ui/AdminExperienceProvider";
export function StoreOperationAdmin(){const confirm=useAdminConfirm();const {show:showFeedback}=useAdminFeedback();const{settings:liveSettings,ready,error:storeError,published}=useAdminStoreSettings();const[s,setS]=useState<StoreSettings>(liveSettings),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 const[ex,setEx]=useState<StoreException>({date:"",closed:true,label:""});
 // Criar e editar usam o mesmo formulário; ao editar, a data antiga é substituída.
 const[exDate,setExDate]=useState("");
 const editEx=(x:StoreException)=>{setExDate(x.date);setEx({...x});flagFieldSoon('input[aria-label="Data da exceção"]')};
 const cancelEx=()=>{setExDate("");setEx({date:"",closed:true,label:""})};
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
   void publicarMudancaNoSite();setNoticeNow(Date.now());setMsg(clear?"Aviso retirado.":"Configuração do aviso confirmada na nuvem; o site atualiza pela leitura existente.");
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
   void publicarMudancaNoSite();setMsg(text);haptic("success");return true;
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
 // Lista privada: lida e gravada só pelo servidor (fora do documento público da loja).
 const[testEmails,setTestEmails]=useState<string[]|null>(null);
 const testAccess=async(body?:{action:"add"|"remove";email:string})=>{
  const token=await auth.currentUser?.getIdToken();
  if(!token)return false;
  try{
   const response=await fetch("/api/admin/test-access",{method:body?"POST":"GET",headers:{authorization:`Bearer ${token}`,"content-type":"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store"});
   const data=await response.json();
   if(!response.ok||!Array.isArray(data.emails))return false;
   setTestEmails(data.emails);return true;
  }catch{return false}
 };
 useEffect(()=>{if(ready)void testAccess()},[ready]);
 const addTestEmail=async()=>{const email=testEmail.trim().toLowerCase();if(!email||!email.includes("@")){flagFieldSoon('[data-field="test-email"]');return setMsg("Informe um e-mail válido.")}if(testEmails?.includes(email))return setMsg("Esse e-mail já está liberado.");if(await testAccess({action:"add",email})){setTestEmail("");setMsg("E-mail liberado para teste.")}else setMsg("Falha ao liberar o e-mail de teste.")};
 const removeTestEmail=async(email:string)=>setMsg(await testAccess({action:"remove",email})?"E-mail removido do teste.":"Falha ao remover o e-mail de teste.");
 const addEx=()=>{if(!ex.date){flagFieldSoon('input[aria-label="Data da exceção"]');return setMsg("Escolha a data.")}if(!ex.closed&&(!ex.open||!ex.close)){flagFieldSoon('[data-exception] input[type="time"]');return setMsg("Informe abertura e fechamento.")}void save({...s,exceptions:[...s.exceptions.filter(x=>x.date!==ex.date&&x.date!==exDate),ex].sort((a,b)=>a.date.localeCompare(b.date))},exDate||s.exceptions.some(x=>x.date===ex.date)?"Exceção atualizada.":"Exceção salva.",["exceptions"]).then(ok=>{if(ok)cancelEx()})};
 if(!ready)return<div className={styles.state}>Carregando funcionamento...</div>;
 const openDays=DAYS.filter(({key})=>s.schedule[key].enabled).length;
 const setDay=(key:DayKey,patch:Partial<StoreSettings["schedule"][DayKey]>)=>{editingSchedule.current=true;setS({...s,schedule:{...s.schedule,[key]:{...s.schedule[key],...patch}}})};
 return<section className={styles.root}>
  {storeError&&<DflNotice tone="warning" surface="dark">{storeError} As alterações locais foram mantidas; publicação indisponível até confirmar a configuração.</DflNotice>}
  {scheduleDirty && <div className={styles.r35DirtyNotice} role="status"><div><strong>Horários alterados, mas ainda não salvos</strong><small>O funcionamento público continua usando a agenda publicada. Salve a agenda ou descarte as edições.</small></div><button type="button" disabled={busy} onClick={()=>{scheduleBase.current=liveSettings.schedule;setS(liveSettings);editingSchedule.current=false;setMsg("Edições locais descartadas. A configuração publicada não mudou.");haptic("step")}}>Descartar edições</button></div>}
  <div className={styles.current} data-open={current.isOpen}><span className={styles.eyebrow}>Estado efetivo</span><strong>{storeError?"Estado não confirmado":current.isOpen?"Loja aberta":"Loja fechada"}</strong><small>{current.message}</small>{!storeError&&(current.isOpen?current.nextCloseLabel:current.nextOpenLabel)?<p className={styles.nextEvent}><span>{current.isOpen?"Fecha":"Próxima abertura"}</span><strong>{current.isOpen?current.nextCloseLabel:current.nextOpenLabel}</strong></p>:null}<small className={styles.publishedLine} data-dirty={scheduleDirty||published===false} data-error={Boolean(storeError)}>{storeError?"Configuração não confirmada":scheduleDirty?"Alterações ainda não publicadas":published===false?"Horários ainda não publicados: confira e salve":"Configuração publicada"} · {current.source==="manual"?"controle manual":current.source==="exception"?"dia especial":"modo automático"}</small></div>
  <AdminSection title="Modo de funcionamento" hint="O modo manual tem prioridade sobre a agenda."><div className={styles.modes}>
   {([["auto","Automático","Segue os horários",Bot],["force_open","Forçar aberto","Ignora a agenda",DoorOpen],["force_closed","Forçar fechado","Fecha temporariamente",DoorClosed],["test_open","Manutenção","Somente testes autorizados",FlaskConical],["platforms_pickup_only","Modo Plataformas","Site só retirada · segue a agenda",ShoppingBag]]as const).map(([m,t,c,Icon])=><button key={m} type="button" aria-pressed={s.mode===m} disabled={busy} onClick={()=>{haptic("step");void mode(m)}}><Icon size={18} aria-hidden="true"/><span><strong>{t}</strong><small>{c}</small></span>{s.mode===m&&<Check size={18} aria-hidden="true"/>}</button>)}
  </div>{s.mode==="platforms_pickup_only"&&<div className={styles.testAccess}><strong>Retirada no Site · entrega nas plataformas</strong><p>A agenda continua válida. Pedidos imediatos e agendados no Site serão exclusivamente para retirada. Para voltar a oferecer entrega própria, selecione Automático.</p><div className={styles.platformBot}><div className={styles.platformBotHead}><MessageCircle size={21}/><div><strong>Assistente de atendimento</strong><small>WhatsApp · Modo Plataformas e horário de funcionamento</small></div><button type="button" role="switch" aria-label="Resposta automática do Modo Plataformas" aria-checked={s.platformReplyEnabled!==false} disabled={busy} data-on={s.platformReplyEnabled!==false} onClick={()=>void save({...s,platformReplyEnabled:s.platformReplyEnabled===false},"Preferência de resposta automática salva.",["platformReplyEnabled"])}><i/></button></div><p>Responde apenas dentro da agenda cadastrada, inclusive exceções. Envia os links uma vez por cliente a cada expediente, se você ainda não respondeu.</p><AdminChoiceSelect label="Tempo antes de responder" value={String(s.platformReplyDelaySeconds??10) as "0"|"10"|"30"} disabled={busy||s.platformReplyEnabled===false} options={[{value:"0",label:"Imediatamente"},{value:"10",label:"10 segundos (recomendado)"},{value:"30",label:"30 segundos"}]} onChange={(v:"0"|"10"|"30")=>void save({...s,platformReplyDelaySeconds:Number(v) as 0|10|30},"Tempo de resposta atualizado.",["platformReplyDelaySeconds"])}/><small className={styles.platformBotSafety}><ShieldCheck size={15}/> Sem duplicação · cancela após resposta humana · sem prévia de links</small><small>Preferência publicada; o envio depende da conexão certificada do WhatsApp.</small></div></div>}{s.mode==="test_open"&&<div className={styles.testAccess}>
   <div className={styles.testTitle}>E-mails liberados para pedido imediato</div>
   <div className={styles.testForm}><input type="email" data-field="test-email" value={testEmail} onChange={e=>setTestEmail(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addTestEmail()}}} placeholder="email@exemplo.com" className={styles.testInput}/><button disabled={busy} onClick={addTestEmail} className={styles.testAdd}>Liberar</button></div>
   <div className={styles.testList}>{testEmails===null?<small>Lista indisponível no momento.</small>:testEmails.length?testEmails.map(email=><div key={email} className={styles.testRow}><span className={styles.testEmail}>{email}</span><button disabled={busy} onClick={()=>removeTestEmail(email)} className={styles.testRemove}>Remover</button></div>):<small>Nenhum e-mail liberado.</small>}</div>
  </div>}</AdminSection>
  <AdminSection title="Agenda semanal" aside={openDays===1?"1 dia":`${openDays} dias`} hint="Horário de Brasília.">
   {scheduleDirty&&<p className={styles.scheduleNotice} role="status">Você tem horários editados que ainda não foram publicados.</p>}
   <div className={styles.week}>{[...DAYS.slice(1),DAYS[0]].map(({key,label})=>{const d=s.schedule[key];return<div className={styles.day} data-enabled={d.enabled} key={key}>
    <AdminSwitch label={label} detail={d.enabled?`${d.open} às ${d.close}`:"Fechado"} checked={d.enabled} onChange={(on)=>setDay(key,{enabled:on})}/>
    {d.enabled&&<div className={styles.times}><label>Abre<AdminDateField type="time" label="Abre" value={d.open} onChange={(v)=>setDay(key,{open:v})}/></label><label>Fecha<AdminDateField type="time" label="Fecha" value={d.close} onChange={(v)=>setDay(key,{close:v})}/></label></div>}
   </div>})}</div>
   {/* DFL-R98-MACRO-FINAL: atalho de padronizacao, altera apenas rascunho local. */}
   <details data-dfl-fold="" className={styles.more}><summary className={styles.foldSummary}><div><strong>Copiar horário para outros dias</strong></div></summary>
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
   <button type="button" className={styles.save} disabled={busy||!!storeError||published!==false&&!scheduleDirty} onClick={()=>void save(s,"Horários atualizados.",["schedule"])}>{busy?"Salvando...":scheduleDirty||published===false?<><Save size={16}/>Salvar horários</>:"Horários salvos"}</button>
  </AdminSection>
  <details data-dfl-fold="" className={styles.block} open={false}><summary className={styles.foldSummary}><div><strong>Avisos temporários no cardápio</strong></div><p>O funcionamento real sempre tem prioridade. Nenhum aviso altera prazo contratual, frete, pedido ou rota.</p></summary>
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
  <details data-dfl-fold="" className={styles.block} open={false}><summary className={styles.foldSummary}><div><strong>Feriados e dias especiais</strong></div><p>A exceção vence a agenda daquele dia.</p></summary><div className={styles.exform} data-exception>
   <label>Data<AdminDateField label="Data da exceção" value={ex.date} onChange={(v) => setEx({...ex,date:v})} /></label><label className={styles.closed}><input type="checkbox" checked={ex.closed} onChange={e=>setEx({...ex,closed:e.target.checked,...(!e.target.checked?{open:ex.open||"18:00",close:ex.close||"23:00"}:{})})}/>Fechado o dia todo</label>
   {!ex.closed&&<><label>Abre<AdminDateField type="time" label="Abre" value={ex.open??"18:00"} onChange={(v)=>setEx({...ex,open:v})}/></label><label>Fecha<AdminDateField type="time" label="Fecha" value={ex.close??"23:00"} onChange={(v)=>setEx({...ex,close:v})}/></label></>}
   <label className={styles.note}>Observação<input value={ex.label??""} onChange={e=>setEx({...ex,label:e.target.value})} placeholder="Ex.: feriado"/></label><button disabled={busy} onClick={addEx}>{exDate?<><Check size={15}/>Salvar exceção</>:<><Plus size={15}/>Adicionar</>}</button>{exDate&&<button type="button" disabled={busy} onClick={cancelEx}>Cancelar edição</button>}
  </div>{s.exceptions.length>0&&<div className={styles.exceptions}>{s.exceptions.map(x=><div key={x.date}><span><strong>{x.date.split("-").reverse().join("/")}</strong><small>{x.label||"Exceção"}</small></span><b>{x.closed?"Fechado":`${x.open}–${x.close}`}</b><button type="button" className={styles.editException} aria-label={`Editar exceção de ${x.date.split("-").reverse().join("/")}`} onClick={()=>editEx(x)}><Pencil size={14}/></button><button type="button" aria-label={`Remover exceção de ${x.date.split("-").reverse().join("/")}`} onClick={()=>{if(x.date===exDate)cancelEx();void save({...s,exceptions:s.exceptions.filter(y=>y.date!==x.date)},"Exceção removida.",["exceptions"])}}><Trash2 size={14}/></button></div>)}</div>}</details>

  <ChangeHistory target="store" onReverted={()=>{editingSchedule.current=false;setMsg("Configuração anterior restaurada.");}} />
 </section>}
// DFL-R35-OPERATION-DRAFT
