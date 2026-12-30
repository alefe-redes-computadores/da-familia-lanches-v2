"use client";

import { AlertCircle, Check, HelpCircle } from "lucide-react";
import { DflContextAction } from "@/components/ui/DflButton";
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { plural } from "@/lib/plural";
import { useEffect, useMemo, useState } from "react";
import { Activity, Bell, Database, MessageCircle, RefreshCw, ShieldCheck, ShoppingBag, Store, Truck, TriangleAlert, Wrench } from "lucide-react";
import { auth } from "@/lib/firebase";
import { normalizarStatus } from "@/lib/orderUtils";
import { type AdminOrder } from "@/lib/adminOrders";
import { attentionOrderIds } from "@/lib/adminNoticeList";
import { inspectPreopenChecklist } from "@/lib/operationPreopenChecklist";
import { formatShiftReport, inspectShiftReadiness } from "@/lib/operationShiftReadiness";
import { haptic } from "@/lib/haptics";
import styles from "./OperationHealthAdmin.module.css";

type RemoteHealth = {
  checkedAt: string;
  integration: {
    state: "healthy" | "attention" | "quarantine";
    backlog: number;
    quarantine: number;
    outbox: { pending:number; processing:number; failed:number; deadLetter:number };
    messaging: { pending:number; processing:number; rawPending:number; rawProcessing:number; legacyOrIneligible:number; quarantined:number };
  };
};

const LevelIcon=({level}:{level:string})=>level==="ok"?<Check size={14} aria-label="em ordem"/>:level==="review"?<AlertCircle size={14} aria-label="revisar"/>:<HelpCircle size={14} aria-label="sem informação"/>;

export function OperationHealthAdmin({ pedidos, historyHasMore, now: sharedNow }:{pedidos:AdminOrder[];historyHasMore:boolean;now?:number}) {
  const [remote,setRemote]=useState<RemoteHealth|null>(null);
  const [checking,setChecking]=useState(false);
  const [remoteError,setRemoteError]=useState("");
  // R41: apenas relogio local. Nenhuma consulta automatica ao Firebase/API.
  const [clockMs,setClockMs]=useState(()=>Date.now());
  const [manualChecks,setManualChecks]=useState({storefront:false,catalog:false,hours:false,inbox:false});
  const [copyStatus,setCopyStatus]=useState("");
  const [resendNote,setResendNote]=useState("");
  const [resending,setResending]=useState(false);
  const [notifPermission,setNotifPermission]=useState<string>("unknown");
  useEffect(()=>{setNotifPermission(typeof Notification==="undefined"?"unsupported":Notification.permission);},[]);
  useEffect(()=>{
    const timer=window.setInterval(()=>setClockMs(Date.now()),60_000);
    return ()=>window.clearInterval(timer);
  },[]);


  // R36: contagem por etapa a partir de pedidos ja recebidos, sem consultar o banco.
  const stageSummary=useMemo(()=>{
    const stages=["Pendente","Em Produção","Agendado","Pronto","Saiu para Entrega"] as const;
    const counts=new Map<string,number>(stages.map(stage=>[stage,0]));
    for(const order of pedidos){const stage=normalizarStatus(order.status);if(counts.has(stage))counts.set(stage,(counts.get(stage)??0)+1);}
    return stages.map(stage=>({stage,count:counts.get(stage)??0}));
  },[pedidos]);
  const effectiveNow=sharedNow??clockMs;
  const active=useMemo(()=>pedidos.filter(order=>["Pendente","Em Produção","Agendado","Pronto","Saiu para Entrega"].includes(normalizarStatus(order.status))),[pedidos]);
  const attentionIds=useMemo(()=>attentionOrderIds(pedidos,effectiveNow),[pedidos,effectiveNow]);
  const attention=useMemo(()=>active.filter(order=>attentionIds.has(String(order.id))),[active,attentionIds]);
  const tracking=active.filter(order=>Boolean(order.deliveryTrackingEvent||order.deliveryTrackingLastEventAt));
  const deferred=active.filter(order=>order.deliveryCommercialProjectionPending===true);

  const resend=async()=>{
    if(resending)return;
    setResending(true);setResendNote("");haptic("step");
    try{
      const user=auth.currentUser;
      if(!user)throw new Error("Sessão administrativa indisponível.");
      const response=await fetch("/api/admin/orders/relay-pending",{method:"POST",headers:{Authorization:`Bearer ${await user.getIdToken()}`},signal:AbortSignal.timeout(30000)});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw new Error(data?.error||"Não foi possível reenviar agora.");
      setResendNote(data.claimed?`${data.sent} de ${data.claimed} enviado${data.claimed===1?"":"s"}${data.failed?". Os demais voltam a tentar depois do intervalo.":"."}`:"Nada vencido para enviar agora. Quem falhou há pouco aguarda o intervalo.");
      await checkIntegration();
    }catch(error){setResendNote(error instanceof Error?error.message:"Não foi possível reenviar agora.");}
    finally{setResending(false);}
  };
  const checkIntegration=async()=>{
    if(checking)return;
    setChecking(true);setRemoteError("");setClockMs(Date.now());setCopyStatus("");haptic("step");
    try{
      const user=auth.currentUser;
      if(!user)throw new Error("Sessão administrativa indisponível.");
      const token=await user.getIdToken();
      const controller=new AbortController();
      const timeout=window.setTimeout(()=>controller.abort(),10000);
      let response: Response;
      try {
        response=await fetch("/api/admin/operation-health",{cache:"no-store",headers:{Authorization:`Bearer ${token}`},signal:controller.signal});
      } finally { window.clearTimeout(timeout); }
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw new Error(data?.error||"Falha ao consultar integração.");
      setRemote(data);
      setClockMs(Date.now());
      haptic(data.integration.backlog||data.integration.quarantine?"error":"success");
    }catch(error){
      setRemoteError(error instanceof Error && error.name==="AbortError"
        ? "A consulta demorou demais. Tente novamente com conexão estável."
        : adminErrorMessage(error,"Não foi possível consultar a integração."));
      haptic("error");
    }finally{setChecking(false)}
  };

  // DFL-R39-PREOPEN: somente o snapshot já carregado, sem polling ou escrita.
  const preopen=useMemo(()=>inspectPreopenChecklist({
    activeOrders:active.length, attentionOrders:attention.length,
    outboxBacklog:remote?.integration.backlog??null,
    quarantined:remote?.integration.quarantine??null,
    remoteError:Boolean(remoteError),remoteState:remote?.integration.state??null,
  }),[active.length,attention.length,remote,remoteError]);
  const preopenNeedsReview=preopen.filter(item=>item.level!=="ok").length;
  const remoteLabel=!remote?"não consultada":remote.integration.state==="healthy"?"transporte sem pendências detectadas":remote.integration.backlog>0?`${remote.integration.backlog} pendência${remote.integration.backlog===1?"":"s"}`:`${remote.integration.quarantine} retidas para conferência`;
  // R41: só a verificação humana da Caixa de Entrada confirma o destino.
  const shiftInput = useMemo(()=>({
    activeOrders:active.length,attentionOrders:attention.length,historyHasMore,
    remoteState:remote?.integration.state??null,
    checkedAt:remote?.checkedAt??null,nowMs:clockMs,remoteError:Boolean(remoteError),
    outboxPending:remote?.integration.outbox.pending??null,
    outboxProcessing:remote?.integration.outbox.processing??null,
    outboxFailed:remote?.integration.outbox.failed??null,
    outboxDead:remote?.integration.outbox.deadLetter??null,
    messagingPending:remote?.integration.messaging.pending??null,
    messagingProcessing:remote?.integration.messaging.processing??null,
    messagingQuarantined:remote?.integration.messaging.quarantined??null,
    humanInboxChecked:manualChecks.inbox,
    humanStorefrontChecked:manualChecks.storefront,
    humanCatalogChecked:manualChecks.catalog,
    humanHoursChecked:manualChecks.hours,
  }),[active.length,attention.length,historyHasMore,remote,remoteError,clockMs,manualChecks]);
  const shiftReadiness=useMemo(()=>inspectShiftReadiness(shiftInput),[shiftInput]);
  const copyShiftReport=async()=>{
    setCopyStatus("");
    try {
      if(!navigator.clipboard?.writeText) throw new Error("Não foi possível copiar");
      await navigator.clipboard.writeText(formatShiftReport(shiftInput,shiftReadiness));
      setCopyStatus("Relatório sem dados pessoais copiado.");haptic("success");
    } catch {
      setCopyStatus("Não foi possível copiar. Confira a permissão de área de transferência.");haptic("error");
    }
  };

  // Desenho DV08: seis serviços, cada um só "verde" quando há dado real (ZERO FALSE GREEN).
  type Level="idle"|"ok"|"warn"|"bad";
  const plural=(n:number,um:string,varios:string)=>`${n} ${n===1?um:varios}`;
  const services:Array<{id:string;name:string;Icon:typeof Store;level:Level;label:string}>=[
    {id:"site",name:"Site público",Icon:Store,level:manualChecks.storefront?"ok":"idle",label:manualChecks.storefront?"Conferido por você":"Não verificado"},
    {id:"pedidos",name:"Recebimento de pedidos",Icon:ShoppingBag,...(remote||remoteError?(attention.length>0?{level:"warn" as Level,label:plural(attention.length,"pedido precisa de atenção","pedidos precisam de atenção")}:{level:"ok" as Level,label:"Sem alertas na fila"}):{level:"idle" as Level,label:"Não verificado"})},
    {id:"mensageria",name:"Mensageria",Icon:MessageCircle,...(remoteError?{level:"bad" as Level,label:"Consulta falhou"}:!remote?{level:"idle" as Level,label:"Não verificado"}:remote.integration.messaging.quarantined>0?{level:"bad" as Level,label:`${remote.integration.messaging.quarantined} retidas para conferência`}:remote.integration.messaging.pending>0?{level:"warn" as Level,label:`${remote.integration.messaging.pending} na fila`}:{level:"ok" as Level,label:"Sem pendências"})},
    {id:"entregas",name:"Integração de entregas",Icon:Truck,...(remoteError?{level:"bad" as Level,label:"Consulta falhou"}:!remote?{level:"idle" as Level,label:"Não verificado"}:remote.integration.state==="healthy"?{level:"ok" as Level,label:"Sem pendências"}:remote.integration.state==="quarantine"?{level:"bad" as Level,label:"Em quarentena"}:{level:"warn" as Level,label:plural(remote.integration.backlog,"pendência","pendências")})},
    {id:"notificacoes",name:"Notificações",Icon:Bell,...(notifPermission==="granted"?{level:"ok" as Level,label:"Ativas neste aparelho"}:notifPermission==="denied"?{level:"bad" as Level,label:"Bloqueadas neste aparelho"}:notifPermission==="default"?{level:"warn" as Level,label:"Não ativadas"}:{level:"idle" as Level,label:"Não verificado"})},
    {id:"sincronizacao",name:"Sincronização",Icon:Database,...(remoteError?{level:"bad" as Level,label:"Consulta falhou"}:!remote?{level:"idle" as Level,label:"Não verificado"}:(remote.integration.outbox.failed+remote.integration.outbox.deadLetter)>0?{level:"bad" as Level,label:`${remote.integration.outbox.failed+remote.integration.outbox.deadLetter} com falha`}:(remote.integration.outbox.pending+remote.integration.outbox.processing)>0?{level:"warn" as Level,label:`${remote.integration.outbox.pending+remote.integration.outbox.processing} em andamento`}:{level:"ok" as Level,label:"Sem pendências"})},
  ];
  const checkedAtLabel=remote&&Number.isFinite(new Date(remote.checkedAt).getTime())?new Date(remote.checkedAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}):"";
  const verifyNote=checking?"Consultando…":remoteError?remoteError:remote?`Última verificação às ${checkedAtLabel}.`:"Aguardando verificação";
  // Problema que já se sabe sem consultar (ex.: notificações bloqueadas) aparece mesmo antes de verificar.
  const troubled=services.filter(service=>service.level==="bad");

  return <section className={styles.root} data-attention={attention.length>0}>
    <div className={styles.map} role="group" aria-label="Ligação entre os sistemas">
      <span data-level={services[0].level}><strong>Site</strong><small>{services[0].level === "ok" ? "Conferido" : "Não verificado"}</small></span>
      <i data-level={services[3].level} aria-hidden="true" />
      <span data-level={services[3].level}><strong>Entregas</strong><small>{services[3].label}</small></span>
      <p>O financeiro é um sistema à parte, sem ligação com o Site.</p>
    </div>
    <section className={styles.servicesBlock} aria-label="Verificação operacional">
      <div className={styles.servicesHead}>
        <Activity size={22} aria-hidden="true"/>
        <div><h3>Serviços da loja</h3><small data-error={Boolean(remoteError)} role="status">{verifyNote}</small></div>
        <button type="button" className={styles.verifyBtn} disabled={checking} onClick={()=>void checkIntegration()}>{checking?"Consultando…":"Verificar"}</button>
      </div>
      {(remote||remoteError||troubled.length>0)&&<ul className={styles.services} aria-label="Resultado por serviço">{(remote||remoteError?services:troubled).map(({id,name,Icon,level,label})=><li key={id} data-level={level}><Icon size={20} aria-hidden="true"/><span>{name}</span><b>{label}</b></li>)}</ul>}
      {remote&&remote.integration.outbox.pending+remote.integration.outbox.failed>0&&<DflContextAction icon={RefreshCw} disabled={resending} onClick={()=>void resend()}>{resending?"Reenviando…":"Reenviar avisos pendentes ao Entregas"}</DflContextAction>}
      {resendNote&&<small role="status">{resendNote}</small>}
    </section>
    <details data-dfl-fold="" className={styles.advanced}><summary><div><span>diagnóstico completo</span><strong><Wrench size={18} aria-hidden="true"/>Detalhes avançados</strong></div></summary><div className={styles.advancedBody}>
    <header>
      <div className={styles.healthIcon}>{attention.length?<TriangleAlert size={19}/>:<Activity size={19}/>}</div>
      <div className={styles.headCopy}>
        <span>Saúde da operação</span>
        <strong>{attention.length?`${attention.length} pedido${attention.length===1?"":"s"} precisa${attention.length===1?"":"m"} de atenção`:"Fila operacional sem alertas locais"}</strong>
        <small>Os pedidos já estão na tela. A ligação com o Entregas só é conferida quando você pede.</small>
      </div>
      <b className={styles.activeCount}>{active.length}</b>
    </header>

    <div className={styles.metrics}>
      {[
        [attention.length,"precisam de atenção"],
        [tracking.length,"com andamento da entrega"],
        [deferred.length,"esperando a etapa mudar"],
      ].map(([value,label])=><div key={String(label)}><b>{value}</b><small>{label}</small></div>)}
    </div>

    <div className={styles.r36StagePulse} aria-label="Pedidos por etapa">
      <strong>Fila por etapa <small>apenas pedidos já carregados</small></strong>
      <div>{stageSummary.map(item=><span key={item.stage}><b>{item.count}</b>{item.stage}</span>)}</div>
    </div>
    <details className={styles.fold} open={preopenNeedsReview>0}><summary>Checklist pré-abertura<small>{preopenNeedsReview===0?"sem alertas":`${preopenNeedsReview} para revisar`}</small></summary>
    <section className={styles.r39Preopen} aria-label="Conferência operacional pré-abertura">
      <header><div><strong>Checklist pré-abertura</strong><small>Conferência de fila e integração. Dados de clientes não são exibidos.</small></div><b>{preopenNeedsReview===0?"Sem alertas consultados":`${plural(preopenNeedsReview, "ponto", "pontos")} para conferir`}</b></header>
      <div className={styles.r39PreopenChecks}>{preopen.map(item=><article key={item.id} data-level={item.level}>
        <strong><LevelIcon level={item.level}/> {item.title}</strong><small>{item.detail}</small>
      </article>)}</div>
      <small>Esse resumo não substitui a conferência do catálogo, do caixa, dos horários e do recebimento de um pedido de teste.</small>
    </section>
    </details>
    <details className={styles.fold} open={shiftReadiness.level!=="ok"}><summary>Abertura da loja e transporte<small>{shiftReadiness.snapshotFresh?"consulta recente":"consulta pendente"}</small></summary>
    <section className={styles.r41Shift} aria-label="Conferência de abertura e transporte" data-level={shiftReadiness.level}>
      <div className={styles.r41ShiftHead}>
        <div><span>Abertura da loja</span><strong>{shiftReadiness.headline}</strong><small>Pedidos na tela, verificação quando você pede e a sua conferência no Entregas.</small></div>
        <b>{shiftReadiness.snapshotFresh?"Consulta recente":"Consulta pendente"}</b>
      </div>
      <div className={styles.r41ShiftChecks}>{shiftReadiness.signals.map(signal=><article key={signal.id} data-level={signal.level}>
        <strong><LevelIcon level={signal.level}/> {signal.label}</strong><small>{signal.detail}</small>
      </article>)}</div>
      <div className={styles.r41ManualTasks} aria-label="Verificações manuais de abertura">
        {([
          {id:"storefront" as const,title:"Site acessível",detail:"Abri o site em um celular e conferi catálogo e carrinho."},
          {id:"catalog" as const,title:"Produtos, preços e adicionais",detail:"Conferi os itens principais, os preços e a disponibilidade no Admin."},
          {id:"hours" as const,title:"Funcionamento e agenda",detail:"Conferi o estado efetivo da loja, horários e exceções."},
          {id:"inbox" as const,title:"Pedido confirmado no Entregas",detail:"Conferi no aplicativo Entregas que um pedido de teste autorizado apareceu uma única vez na Caixa de Entrada."},
        ]).map(task=><label className={styles.r41InboxConfirm} key={task.id}>
          <input type="checkbox" checked={manualChecks[task.id]} onChange={e=>{setManualChecks(previous=>({...previous,[task.id]:e.target.checked}));setCopyStatus("");haptic("step");}} />
          <span><strong>{task.title}</strong><small>{task.detail} Marque somente após conferir; vale apenas nesta sessão.</small></span>
        </label>)}
      </div>
      <div className={styles.r41ShiftActions}><button type="button" onClick={()=>void checkIntegration()} disabled={checking}>{checking?"Consultando…":"Verificar de novo"}</button><button type="button" onClick={()=>void copyShiftReport()}>Copiar diagnóstico</button></div>
      {copyStatus&&<small className={styles.r41CopyFeedback} role="status">{copyStatus}</small>}
      <small className={styles.r41ShiftFootnote}>Nada é criado. Fila sem pendências não prova que o pedido chegou ao Entregas.</small>
    </section>
    </details>
    <div className={styles.integration}>
      <span className={styles.integrationIcon}><ShieldCheck size={16}/></span>
      <div>
        <strong>Ligação com o Entregas</strong>
        <small data-error={Boolean(remoteError)}>{remoteError||remoteLabel}</small>
        {remote&&<em>A enviar: {remote.integration.outbox.pending} · Mensagens a enviar: {remote.integration.messaging.pending} · Antigas sem envio: {remote.integration.messaging.legacyOrIneligible} · Retidas: {remote.integration.quarantine}</em>}
        {remote&&<small className={styles.r35SnapshotAge} data-stale={Boolean(remoteError)}>Última resposta confirmada: {Number.isFinite(new Date(remote.checkedAt).getTime()) ? new Date(remote.checkedAt).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}) : "horário não informado"}.{remoteError ? " Nova consulta falhou; dados acima são anteriores." : " Atualize manualmente para consultar outra vez."}</small>}
      </div>
      <button type="button" disabled={checking} onClick={()=>void checkIntegration()}>
        <RefreshCw size={14} className={checking?styles.spin:undefined}/>
        {checking?"Consultando…":remote?"Atualizar":"Verificar"}
      </button>
    </div>
    </div></details>
  </section>
}
// DFL-R35-HEALTH-RECENCY
// DFL-R36-ADMIN-STAGES
