"use client";
import { cancellationEffects } from "@/lib/cancellationEffects";
import { changeLine } from "@/lib/money";
import { describeAgreement } from "@/lib/orderAgreement";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import { composeItem, contentsLine, distinctName, kitchenLines } from "@/lib/orderComposition";
import { entregasSyncLine } from "@/lib/entregasOutcome";
import { isGatedStage, missingRecords, needsAddress, PIX_UNCONFIRMED, stageGate } from "@/lib/preparationGaps";
import { pixMomentName, pixMomentOf, pixOnDeliveryLabel } from "@/lib/pixMoment";
import { OrderComposition } from "@/components/ui/OrderComposition";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useRef, useState } from "react";
import { Handshake, UserRound, MapPin, CreditCard, ReceiptText, MessageCircle, Printer, Info, Copy, Check, Clock3, Route, MessageSquareText, ExternalLink, X, TriangleAlert, Store, PackageX, Bike, Gauge, Wrench, PhoneOff, UserRoundX, PauseCircle, AlertTriangle, ChevronDown, CircleCheck } from "lucide-react";
import { haptic } from "@/lib/haptics";
import { getOrderItems, paymentLabel } from "@/lib/orderCompat";
import { normalizarStatus, getColorByStatus, formatarData } from "@/lib/orderUtils";
import { canTransitionOrderStatus, statusTitle } from "@/lib/orderStatus";
import { ageLabel, operationalAttention, scheduledOrderUrgency } from "@/lib/adminOrders";
import { CustomerRecordPanel } from "@/components/admin/CustomerRecordPanel";
import { openDflEntregas } from "@/lib/adminDeliveryBridge";
import { ORDER_CANCELLATION_REASONS, cancellationDisplay, cancellationPublicMessage, type OrderCancellationReasonCode } from "@/lib/orderCancellation";
import styles from "./OrderCard.module.css";
import { SiteMessagingRecovery } from "./SiteMessagingRecovery";
import { phoneCanonicalE164BR } from "@/lib/phoneBR";
import { adminDeliveryPosition } from "@/lib/adminDeliveryPosition";
import { adminOrderAddress } from "@/lib/adminOrderAddress";
import { inspectDistrict } from "@/lib/addressIntelligence";
import { isPixOrder, pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { AdminPixConfirmation } from "./AdminPixConfirmation";
import { AdminOrderRevision } from "./AdminOrderRevision";
import { DflNotice } from "@/components/ui/DflNotice";
import { DflContextAction } from "@/components/ui/DflButton";

const MESSAGE_STATUS: Record<string, string> = {
  sent: "Enviada", delivered: "Entregue", read: "Lida", pending: "Aguardando envio", queued: "Aguardando envio",
  processing: "Enviando", failed: "Não enviada", error: "Não enviada", skipped: "Sem envio", suppressed: "Sem envio", disabled: "Sem envio",
};

export type OrderInspectorTab="resumo"|"itens"|"cliente"|"entrega"|"pagamento";
const stageShort: Record<string,string> = { "Pendente":"Novo", "Em Produção":"Preparo", "Saiu para Entrega":"Em rota", "Finalizado":"Fim" };
const adminBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function OrderCard({ pedido, updateStatus, imprimirPedido, selected = false, onSelect, forceExpanded = false, inspector = false, updating = false, density = "comfortable", initialTab="resumo", history }: any) {
  const [expanded, setExpanded] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<OrderInspectorTab>(initialTab);
  useEffect(()=>{setInspectorTab(initialTab)},[pedido.id,initialTab]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailed,setCopyFailed]=useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [gapsChecked, setGapsChecked] = useState(false);
  const [fixedAddress, setFixedAddress] = useState("");
  const [records, setRecords] = useState<Record<string, string>>({});
  const [newSchedule, setNewSchedule] = useState("");
  const cancelCloseRef = useRef<HTMLButtonElement>(null);
  const cancelDialogRef=useRef<HTMLElement>(null);
  const cancelLock=useRef(false);
  useEffect(()=>{
    if(!cancelConfirm)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    cancelCloseRef.current?.focus();
    return()=>{if(previous?.isConnected)previous.focus()};
  },[cancelConfirm]);
  const [cancelReasonCode, setCancelReasonCode] = useState<OrderCancellationReasonCode | null>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelPublicNote, setCancelPublicNote] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [pauseSuggestions, setPauseSuggestions] = useState<Array<{id:string;name:string}>>([]);
  const [pauseSelected, setPauseSelected] = useState<string[]>([]);
  const isExpanded = forceExpanded || expanded;
  const statusAtual = normalizarStatus(pedido.status);
  const accepted = (statusAtual === "Pendente" || statusAtual === "Agendado") &&
    typeof pedido.acceptedAt === "string" && Number.isFinite(Date.parse(pedido.acceptedAt));
  const terminal = statusAtual === "Finalizado" || statusAtual === "Cancelado";
  const terminalTone = statusAtual === "Finalizado" ? "success" : statusAtual === "Cancelado" ? "danger" : "active";
  const itens = getOrderItems(pedido);
  const customer = pedido.customerSnapshot && typeof pedido.customerSnapshot === "object" ? pedido.customerSnapshot : {};
  const customerName = String(pedido.userName || customer.name || pedido.nomeCliente || pedido.customerName || pedido.nome || "Cliente").trim();
  const telefone = String(pedido.userPhone || pedido.phone || customer.phone || customer.phoneE164 || "").trim();
  const pickup = pedido.tipoEntrega === "pickup";
  const total = Number(pedido.total || 0);
  const formatBRL = (amount: number) => adminBRL.format(Number.isFinite(amount) ? amount : 0);
  const troco = Number(String(pedido.trocoPara ?? pedido.troco ?? "").replace(",", "."));
  const attention = operationalAttention(pedido);
  const scheduledUrgency = scheduledOrderUrgency(pedido);
  const logisticsCompleted =
    !pickup &&
    (pedido.deliveryTrackingEvent === "delivery.completed" ||
      Boolean(pedido.deliveryTrackingCompletedAt));
  const commercialCompletionPending =
    logisticsCompleted &&
    statusAtual !== "Finalizado" &&
    statusAtual !== "Cancelado";
  const scheduledAt = typeof pedido.scheduledFor === "string" ? Date.parse(pedido.scheduledFor) : Number.NaN;
  const scheduledLabel = Number.isFinite(scheduledAt)
    ? new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(scheduledAt)).replace(".", "")
    : String(pedido.scheduledLabel || "").trim();
  const hasLogisticsLink = Boolean(pedido.deliveryId);
  const fulfillmentLabel = pickup ? "Retirada" : "Entrega";
  const itemCount = itens.reduce((sum, item) => sum + item.quantity, 0);
  // A fila é a comanda da cozinha: mostra os itens com adicionais e observação.
  const queuePreviewItems = statusAtual === "Em Produção" || statusAtual === "Pronto" ? itens : itens.slice(0, density === "rush" ? 4 : 8);
  const generalNote = typeof pedido.observacao === "string" ? pedido.observacao.trim() : "";
  const agreed = describeAgreement(pedido.agreement).join(" · ");
  const notedItems = itens.filter(item => composeItem(item).note);
  const itemNoteLabel = notedItems.length === 1 ? "1 item com observação" : `${notedItems.length} itens com observação`;
  const paymentState = statusAtual === "Cancelado" ? "Pedido cancelado" : pixPaid(pedido) ? "Pagamento confirmado" : statusAtual !== "Finalizado" && pixMomentOf(pedido) === "antecipado" ? "Aguardando o Pix" : statusAtual !== "Finalizado" && pixMomentOf(pedido) === "entrega" ? `Cobrar na ${pickup ? "retirada" : "entrega"}` : "Recebimento não confirmado";
  // R36: deliveryStopsAhead e deliveryIsNextStop são dados brutos; não
  // exibir posição ou próxima parada sem início e contagem confiável.
  const logisticsPosition = adminDeliveryPosition(pedido);
  const logisticsSummary = logisticsPosition.label;
  const stageTone =
    statusAtual === "Pendente" || statusAtual === "Agendado" ? "new" :
    statusAtual === "Em Produção" ? "production" :
    statusAtual === "Pronto" ? "ready" :
    statusAtual === "Saiu para Entrega" ? "route" :
    statusAtual === "Finalizado" ? "completed" : "canceled";
  const stages = pickup
    ? ["Pendente", "Em Produção", "Pronto", "Finalizado"]
    : ["Pendente", "Em Produção", "Pronto", "Saiu para Entrega", "Finalizado"];
  const currentStageIndex = Math.max(0, stages.indexOf(statusAtual));
  const rawOrigin = String(
    pedido.origem ||
    pedido.origin ||
    pedido.source ||
    pedido.canal ||
    pedido.channel ||
    ""
  ).trim();
  const customerMode = String(pedido.customerMode || "").toLowerCase();
  const checkoutChannel = String(pedido.checkoutChannel || "").toLowerCase();
  const handoffChannel = String(pedido.handoffChannel || "").toLowerCase();
  const fromSite = checkoutChannel === "site" || pedido.sourceSystem === "dfl_site";
  const campaignOrigin = typeof pedido.campaignOrigin === "string" && pedido.campaignOrigin.trim() ? pedido.campaignOrigin.trim() : "";
  // Contexto em linha, sem etiquetas: origem desconhecida não ocupa a fila.
  const context = [
    fromSite ? "Site" : rawOrigin,
    campaignOrigin ? `Campanha /p/${campaignOrigin}` : "",
    customerMode === "google" ? "conta Google" : customerMode === "guest" ? "convidado" : "",
    handoffChannel === "whatsapp" ? "canal WhatsApp" : "",
    pedido.recoveredCheckout === true ? "recuperado" : "",
  ].filter(Boolean);

  const rawMessageStatus = String(
    pedido.messagingStatus ||
    pedido.orderMessagingStatus ||
    pedido.whatsappStatus ||
    pedido.messageStatus ||
    ""
  ).trim();
  // Nunca mostra código interno na tela: status conhecido vira frase; desconhecido fica de fora.
  const messageStatusLabel = MESSAGE_STATUS[rawMessageStatus.toLowerCase()] ?? "";

  const shortOrderId = String(pedido.id || "").slice(-8).toUpperCase();
  const normalizedAddress = adminOrderAddress(pedido);
  const addressLabel = pickup ? "Retirada no local" : normalizedAddress.full;
  const addressSummary = pickup ? "Retirada no local" : normalizedAddress.summary;

  const copyValue = async (key: string, value: string) => {
    const text = String(value || "").trim();
    if (!text) return;
    setCopyFailed(false);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.focus();
        area.select();
        try{if(!document.execCommand("copy"))throw Error("COPY_UNAVAILABLE")}finally{area.remove()}
      }
      setCopiedKey(key);
      haptic("success");
      window.setTimeout(() => setCopiedKey((current) => current === key ? null : current), 1400);
    } catch (error) {
      console.error("[admin/order-copy]", error);
      setCopyFailed(true);haptic("error");
    }
  };

  const timeline = stages.map((stage, index) => ({
    stage,
    state: index < currentStageIndex ? "done" : index === currentStageIndex ? "current" : "pending",
  }));


  const handleOpenDflEntregas = () => {
    openDflEntregas(
      pedido.deliveryId,
      pedido.id,
    );
  };

  const openWhatsApp = () => {
    let d = telefone.replace(/\D/g, "");
    if (!d) return;
    if (!d.startsWith("55")) d = `55${d}`;
    window.open(`https://api.whatsapp.com/send?phone=${d}`, "_blank", "noopener,noreferrer");
  };

  const next =
    statusAtual === "Pendente" || statusAtual === "Agendado" ? (accepted ? ["Em Produção", "Iniciar preparo", "warm"] : ["Aceito", "Aceitar pedido", "warm"]) :
    statusAtual === "Em Produção" ? ["Pronto", "Marcar pronto", "green"] :
    statusAtual === "Pronto" && !pickup ? ["Saiu para Entrega", "Despachar", "blue"] :
    (statusAtual === "Saiu para Entrega" || (statusAtual === "Pronto" && pickup)) ? ["Finalizado", pickup?"Concluir retirada":"Concluir entrega", "green"] :
    null;

  // Toda etapa que avança um registro incompleto usa a mesma regra do servidor.
  const gate = next && isGatedStage(next[0]) ? stageGate(pedido, next[0]) : null;
  const gaps = gate ? [...gate.blocked, ...gate.pending] : [];
  // Sem itens ou sem endereço, conferir não basta: o endereço precisa ser registrado aqui.
  const addressMissing = needsAddress(gate?.blocked ?? []), addressReady = fixedAddress.trim().length >= 8;
  const toRecord = gate?.blocked.length ? missingRecords(pedido) : { items: [], schedule: false };
  const scheduleReady = Date.parse(`${newSchedule}:00-03:00`) > Date.now();
  const recordsReady = toRecord.items.every((item) => (records[item.index] ?? "").trim().length >= 3) && (!toRecord.schedule || scheduleReady)
    && (!addressMissing || addressReady) && (toRecord.items.length > 0 || toRecord.schedule || addressMissing);
  // Sem itens registrados não há o que preencher: o pedido só pode ser conferido ou cancelado.
  const held = gate?.blocked.length ? !recordsReady : gaps.length > 0 && !gapsChecked;

  const canCancel = !["Finalizado", "Cancelado"].includes(statusAtual)
    && canTransitionOrderStatus(statusAtual, "Cancelado", pickup);

  const confirmCancellation = async () => {
    if (!cancelReasonCode || cancelBusy || cancelLock.current || updating) return;
    const reason = ORDER_CANCELLATION_REASONS.find((item) => item.code === cancelReasonCode);
    if (!reason) return;

    cancelLock.current=true;setCancelBusy(true);
    try {
      const confirmed = await updateStatus(pedido.id, "Cancelado", pedido, {
        reasonCode: reason.code,
        reasonLabel: reason.label,
        note: cancelNote.trim() || undefined,
        publicNote: cancelPublicNote.trim() || undefined,
        itemProductIds: cancelReasonCode === "item_unavailable"
          ? itens.map((item: any) => String(item.id || "")).filter(Boolean)
          : [],
      });
      // R101: nao fechar a confirmacao de cancelamento se o servidor recusou.
      if (confirmed !== true) return;
      if (cancelReasonCode === "item_unavailable") {
        const candidates: Array<{id:string;name:string}> = itens
          .map((item: any) => ({ id: String(item.id || "").trim(), name: String(item.name || "Produto").trim() }))
          .filter((item: {id:string;name:string}) => Boolean(item.id))
          .filter((item: {id:string;name:string}, index: number, all: Array<{id:string;name:string}>) => all.findIndex(other => other.id === item.id) === index);
        setPauseSuggestions(candidates);
        setPauseSelected([]);
      } else {
        setPauseSuggestions([]);
        setPauseSelected([]);
      }
      setCancelConfirm(false);
      setCancelReasonCode(null);
      setCancelNote("");
      setCancelPublicNote("");
    } finally {
      cancelLock.current=false;setCancelBusy(false);
    }
  };

  const toggleDetails = (tab:OrderInspectorTab="resumo") => {
    if (onSelect) {
      onSelect(tab);
      return;
    }
    if (!forceExpanded) setExpanded((value) => !value);
  };

  return (
    <article
      className={styles.card}
      data-attention={attention?.level || "none"}
      data-selected={selected}
      data-inspector={inspector}
      data-terminal={terminal ? terminalTone : "active"}
      data-stage={stageTone}
      data-updating={updating}
      data-density={inspector ? "inspector" : density}
      onClick={terminal && onSelect ? ()=>onSelect("resumo") : undefined}
      style={{ "--status-color": getColorByStatus(pedido.status) } as React.CSSProperties}
    >
      <header className={styles.top}>
        <span className={styles.status}><span className={styles.statusDot} aria-hidden="true" />{statusAtual === "Finalizado" ? (pickup?"Pedido retirado":"Pedido entregue") : statusAtual === "Cancelado" ? "Pedido cancelado" : accepted ? (statusAtual === "Agendado" ? "Agendado e aceito" : "Aceito · aguardando preparo") : statusTitle(pedido.status, pickup)}</span>
        <span className={styles.time}>
          <b>{ageLabel(pedido)}</b>
          {formatarData(pedido.data)!=="--/-- --:--"&&<span>{formatarData(pedido.data)}</span>}
        </span>
      </header>

      <div className={styles.summary}>
        <div className={styles.summaryMain}>
          <h3>{customerName}</h3>
          <p>
            <span>{statusAtual==="Agendado"?`${fulfillmentLabel} agendada`:fulfillmentLabel}</span>
            {!inspector && <span className={styles.orderId}>#{shortOrderId}</span>}
            {inspector && <button
              type="button"
              className={styles.copyMini}
              onClick={(event) => { event.stopPropagation(); void copyValue("order", String(pedido.id)); }}
              aria-label="Copiar ID do pedido"
              title="Copiar ID do pedido"
            >
              <span className={styles.orderId}>#{shortOrderId}</span>
              {copiedKey === "order" ? <Check size={13}/> : <Copy size={13}/>}
            </button>}
            {context.map((entry) => <span key={entry}>{entry}</span>)}
          </p>
        </div>
        <div className={styles.summaryTotal}>
          <strong>{formatBRL(total)}</strong>
          {!terminal && <span>{paymentLabel(pedido.metodoPagamento)}</span>}
          {!terminal&&<small className={styles.paymentState} data-confirmed={pixPaid(pedido)}>{paymentState}</small>}
        </div>
      </div>

      {statusAtual === "Agendado" && scheduledLabel && (
        <p className={styles.scheduledNotice}>
          <Clock3 size={15} aria-hidden="true" />
          <strong>{scheduledLabel}</strong>
          <span>{pickup ? "Retirada programada" : "Entrega programada"}</span>
        </p>
      )}

      {scheduledUrgency && (
        <p className={styles.scheduledUrgency} data-level={scheduledUrgency.level} role="status">
          <strong>{scheduledUrgency.label}</strong>
          <span>{scheduledUrgency.detail}</span>
        </p>
      )}

      {entregasSyncLine(pedido) && <p className={styles.earlyNote} role="status">{entregasSyncLine(pedido)}</p>}
      {statusAtual === "Agendado" && accepted && scheduledAt > Date.now() + 30 * 60_000 && <p className={styles.earlyNote} role="note">Ainda não é o horário combinado. Pode começar o preparo se quiser.</p>}

      {gaps.some((gap) => gap !== PIX_UNCONFIRMED) && <div className={styles.gaps} role="alert">
        <strong><TriangleAlert size={16} aria-hidden="true" />Falta informação neste pedido</strong>
        <ul>{gaps.filter((gap) => gap !== PIX_UNCONFIRMED).map((gap) => <li key={gap}>{gap}</li>)}</ul>
        {telefone && <DflContextAction icon={MessageCircle} onClick={(event) => { event.stopPropagation(); openWhatsApp(); }}>Perguntar ao cliente</DflContextAction>}
        {addressMissing && <label className={styles.gapAddress} onClick={(event) => event.stopPropagation()}><span>Endereço combinado com o cliente</span><input value={fixedAddress} maxLength={200} onChange={(event) => setFixedAddress(event.target.value)} placeholder="Rua, número, bairro" /></label>}
        {toRecord.items.map((item) => <label key={item.index} className={styles.gapAddress} onClick={(event) => event.stopPropagation()}><span>O que vai em: {item.name}</span><input value={records[item.index] ?? ""} maxLength={300} onChange={(event) => setRecords((current) => ({ ...current, [item.index]: event.target.value }))} placeholder="Lanches, bebida e trocas" /></label>)}
        {toRecord.schedule && <div className={styles.gapAddress} onClick={(event) => event.stopPropagation()}><span>Novo dia e horário combinados</span><AdminDateField type="datetime-local" label="Novo dia e horário combinados" value={newSchedule} onChange={setNewSchedule} /></div>}
        {!gate?.blocked.length && <label onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={gapsChecked} onChange={(event) => setGapsChecked(event.target.checked)} />Já conferi com o cliente o que falta</label>}
      </div>}

      {attention && <p className={styles.attention} data-level={attention.level}><TriangleAlert size={14} aria-hidden="true" />{attention.label}</p>}

      {hasLogisticsLink && !terminal && (
        <div className={styles.logisticsMini} data-next={logisticsPosition.kind === "next"}>
          <Route size={15} aria-hidden="true" />
          <div className={styles.logisticsMiniCopy}>
            <strong>{logisticsSummary}</strong>
            {pedido.deliveryMotoboyName && <small>{String(pedido.deliveryMotoboyName)}</small>}
          </div>
          <DflButton variant="route" className={styles.bridgeAction} onClick={(event) => { event.stopPropagation(); handleOpenDflEntregas(); }}>Abrir no Entregas</DflButton>
        </div>
      )}

      {commercialCompletionPending && (
        <div className={styles.logisticsDoneNotice}>
          <strong>Entrega concluída no DFL Entregas</strong>
          <span>As etapas comerciais ainda estão pendentes. Avance o pedido normalmente até Finalizado.</span>
        </div>
      )}

      {!inspector && !terminal && (
        <div className={styles.queuePreview}>
          {queuePreviewItems.length > 0 && <ul>
            {queuePreviewItems.map((item, index) => (
              <li key={`${item.name}-${index}`}>
                <b>{item.quantity}×</b>
                <div>
                  <span>{distinctName(itens.map((entry) => entry.name), index)}</span>
                  {contentsLine(item) && <small>{contentsLine(item)}</small>}
                  {item.quantity > 1 && !item.registroOperacional && (item.selectedAddons.length > 0 || item.unitRemovals?.length) ? <small>Alterações em cada unidade desta linha:</small> : null}
                  {kitchenLines(item).map((line) => <small key={line} className={styles.kitchenInstruction}>{line}</small>)}
                  {composeItem(item).note && <button type="button" className={styles.notePreview} onClick={(event)=>{event.stopPropagation();toggleDetails("itens")}}><TriangleAlert size={13} aria-hidden="true" /><span>{composeItem(item).note}</span></button>}
                </div>
              </li>
            ))}
          </ul>}
          {itens.length > queuePreviewItems.length && <button type="button" className={styles.moreItems} onClick={(event)=>{event.stopPropagation();toggleDetails("itens")}}>+{itens.length - queuePreviewItems.length} {itens.length-queuePreviewItems.length===1?"item":"itens"}{notedItems.length>0?` · ${itemNoteLabel}`:""}</button>}
          {agreed && <p className={`${styles.generalNote} ${styles.agreedNote}`}><Handshake size={14} aria-hidden="true"/><span>Combinado: {agreed}</span></p>}
          {generalNote && <button type="button" className={styles.generalNote} onClick={(event)=>{event.stopPropagation();toggleDetails("resumo")}}><MessageSquareText size={14} aria-hidden="true"/><span>{generalNote}</span><small>Ver observação geral</small></button>}
        </div>
      )}

      {!inspector && !terminal && !pickup && (
        <p className={styles.queueAddress} title={addressLabel || "Endereço não informado"}>
          <MapPin size={14} aria-hidden="true" />
          <span>{addressSummary || "Endereço não informado"}</span>
        </p>
      )}

      {statusAtual === "Cancelado" && !inspector && (
        <p className={styles.cancelLine}><strong>{cancellationDisplay(pedido,"store").label}</strong><span>{cancellationDisplay(pedido,"store").text}</span></p>
      )}
      {terminal && !inspector && (
        <button type="button" className={styles.historyFoot} aria-expanded={isExpanded} onClick={(event) => { event.stopPropagation(); toggleDetails(); }}>
          <span className={styles.historyPay} data-tone={statusAtual === "Cancelado" ? "muted" : isPixOrder(pedido) ? (pixPaid(pedido) ? "ok" : "warn") : "plain"}>
            {statusAtual !== "Cancelado" && isPixOrder(pedido) ? (pixPaid(pedido) ? <CircleCheck size={16} aria-hidden="true" /> : <Clock3 size={16} aria-hidden="true" />) : <CreditCard size={16} aria-hidden="true" />}
            {statusAtual !== "Cancelado" && isPixOrder(pedido) ? (pixPaid(pedido) ? "Pix confirmado" : pixMomentOf(pedido) === "entrega" ? `${pixOnDeliveryLabel(pickup)} · a receber` : "Pix pendente") : paymentLabel(pedido.metodoPagamento)}
          </span>
          <span className={styles.historyToggle}>{isExpanded ? "Fechar" : "Detalhes"}<ChevronDown size={16} aria-hidden="true" data-open={isExpanded} /></span>
        </button>
      )}

      {copyFailed&&<DflNotice tone="warning">Não foi possível copiar. Selecione o texto ou tente novamente.</DflNotice>}
      {isPixOrder(pedido)&&(!terminal||(statusAtual==="Finalizado"&&!pixPaid(pedido)&&pixMomentOf(pedido)==="entrega"&&isExpanded))&&<AdminPixConfirmation key={pedido.id} order={pedido} detailed={isExpanded} blocking={gaps.includes(PIX_UNCONFIRMED)}/>}
      {isExpanded && !terminal && !pedido.sourceSystem && !pixPaid(pedido) && /^pix$/i.test(String(pedido.metodoPagamento ?? "").trim()) && <p className={styles.pixConfirmation} role="status">Pedido antigo, sem a origem registrada: o sistema não confere o Pix dele. Confira no extrato da conta.</p>}
      {isExpanded && (
        <div className={styles.details}>
          {inspector && !terminal && (
            <ol className={styles.stageTrack} aria-label={`Etapa atual: ${statusTitle(pedido.status, pickup)}`}>
              {timeline.map(({ stage, state }) => (
                <li key={stage} data-state={state} aria-current={state === "current" ? "step" : undefined}><i aria-hidden="true">{state === "done" && <Check size={10}/>}</i><span>{stageShort[stage] ?? stage}</span></li>
              ))}
            </ol>
          )}

          {Array.isArray(pedido.deliveryLogisticsHistory) && pedido.deliveryLogisticsHistory.length>0 && <section aria-label="Histórico logístico"><strong>Histórico da entrega</strong><ol>
            {pedido.deliveryLogisticsHistory.map((entry: {eventId:string;type:string;at:string;afterAttemptId?:string}) => <li key={entry.eventId}><span>{entry.type==="delivery.failed"?"Retorno / tentativa não concluída":entry.type==="delivery.completed"?"Entrega concluída":entry.afterAttemptId?"Nova saída após retorno (reinserção confirmada)":"Saída para entrega"}</span> · <time dateTime={entry.at}>{new Date(entry.at).toLocaleString("pt-BR")}</time></li>)}
          </ol></section>}
          {inspector && (
            <nav className={styles.inspectorTabs} aria-label="Detalhes do pedido" data-r83="true">
              {[
                ["resumo", "Resumo", <Info size={15} key="i" />],
                ["itens", "Itens", <ReceiptText size={15} key="it" />],
                ["cliente", "Cliente", <UserRound size={15} key="c" />],
                ["entrega", pickup ? "Retirada" : "Entrega", <MapPin size={15} key="e" />],
                ["pagamento", "Pagamento", <CreditCard size={15} key="p" />],
              ].map(([key, label, icon]) => (
                <button
                  key={String(key)}
                  type="button"
                  data-active={inspectorTab === key}
                  aria-pressed={inspectorTab === key}
                  aria-label={`Abrir aba ${String(label)} do pedido`}
                  onClick={(event) => {
                    event.stopPropagation();
                    haptic("step");
                    setInspectorTab(key as typeof inspectorTab);
                  }}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          )}

          {inspector && inspectorTab === "resumo" && statusAtual === "Cancelado" && (
            <section className={styles.priorityNote} aria-label="Cancelamento">
              <strong><AlertTriangle size={16} aria-hidden="true" /> {cancellationDisplay(pedido,"store").label}</strong>
              <p>{cancellationDisplay(pedido,"store").text}{pixPaid(pedido) ? " Havia Pix confirmado e não há estorno registrado aqui: confira." : ""}</p>
            </section>
          )}
          {(!inspector || inspectorTab === "resumo") && agreed && <p className={`${styles.generalNote} ${styles.agreedNote}`}><Handshake size={14} aria-hidden="true"/><span>Pedido do cliente para a entrega: {agreed}</span></p>}
          {(!inspector || inspectorTab === "resumo") && generalNote && (
            <section className={styles.priorityNote} aria-label="Observação geral do pedido">
              <strong><MessageSquareText size={16} aria-hidden="true" /> Observação geral</strong>
              <p>{generalNote}</p>
            </section>
          )}
          {/* DFL-R70-ADMIN-ORDER-FOCUS: conferencia comercial sem alterar quantidades */}
          {inspector && inspectorTab === "resumo" && (
            <section className={styles.r70QuickOrder} aria-label="Conferência rápida de itens">
              <div className={styles.r70QuickOrderHead}>
                <strong>Itens do pedido</strong>
                <span>{itemCount} {itemCount === 1 ? "unidade" : "unidades"}</span>
              </div>
              {notedItems.length > 0 && <button type="button" className={styles.iconBtn} onClick={event=>{event.stopPropagation();setInspectorTab("itens")}}>{itemNoteLabel} · Ver itens</button>}
              <div className={styles.r70QuickOrderList}>
                {itens.map((item: any, index: number) => (
                  <div key={`${String(item.id || item.name || index)}-${index}`}>
                    <b>{item.quantity}×</b>
                    <span>{distinctName(itens.map((entry) => entry.name), index)}
                      {contentsLine(item) && <small>{contentsLine(item)}</small>}
                      {kitchenLines(item).map((line) => <small key={line}>{line}</small>)}
                      {composeItem(item).note && <span className={styles.inlineItemNote}>Obs.: {composeItem(item).note}</span>}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {(!inspector || inspectorTab === "resumo") && Array.isArray(pedido.pixMomentHistory) && pedido.pixMomentHistory.length > 0 && <ul className={styles.pixHistory} aria-label="Trocas do momento do Pix">
            {pedido.pixMomentHistory.map((entry: any) => <li key={entry.at}>{new Date(entry.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · {entry.byName || "Equipe"}: {pixMomentName(entry.from, pickup)} → {pixMomentName(entry.to, pickup)}</li>)}
          </ul>}
          {inspector && inspectorTab === "resumo" && (
            <dl className={styles.operationalCockpit}>
              <div><dt><MapPin size={15} aria-hidden="true"/>{pickup ? "Retirada" : "Entrega"}</dt><dd>{addressSummary || "Endereço não informado"}</dd></div>
              <div><dt><CreditCard size={15} aria-hidden="true"/>Pagamento</dt><dd>{paymentLabel(pedido.metodoPagamento)} · {paymentState}</dd></div>
              {hasLogisticsLink && <div><dt><Route size={15} aria-hidden="true"/>Logística</dt><dd>{logisticsSummary}</dd></div>}
              {messageStatusLabel && <div><dt><MessageSquareText size={15} aria-hidden="true"/>Mensagens</dt><dd>{messageStatusLabel}</dd></div>}
            </dl>
          )}

          {(!inspector || inspectorTab === "cliente") && (
            <div className={styles.person}>
              <div className={styles.personIdentity}>
                <span className={styles.detailIcon}><UserRound size={16} /></span>
                <div><small>Cliente</small><strong>{customerName}</strong><div className={styles.phone}>{telefone || "Telefone não informado"}</div></div>
              </div>
              <div className={styles.metaActions}>
                {telefone && <button className={styles.iconBtn} onClick={(event) => { event.stopPropagation(); void copyValue("phone", telefone); }} title="Copiar telefone">{copiedKey === "phone" ? <Check size={14}/> : <Copy size={14}/>}Copiar</button>}
                {telefone && <button className={styles.iconBtn} onClick={(event) => { event.stopPropagation(); haptic("step"); openWhatsApp(); }} title={pedido.whatsappNotificationsConsent === true ? "Abrir WhatsApp" : "Contato sobre este pedido. O cliente não autorizou avisos automáticos."}><MessageCircle size={14} />{pedido.whatsappNotificationsConsent === true ? "WhatsApp" : "WhatsApp · só sobre o pedido"}</button>}
                {pedido.sourceSystem==="dfl_site"&&phoneCanonicalE164BR(telefone)&&<SiteMessagingRecovery key={pedido.id+"|"+telefone} orderId={pedido.id}/>}
                <DflButton variant="secondary" className={styles.iconBtn} onClick={(event) => { event.stopPropagation(); haptic("step"); imprimirPedido(pedido); }} title="Imprimir pedido"><Printer size={16} aria-hidden="true"/>Imprimir</DflButton>
              </div>
            </div>
          )}

          {inspector && inspectorTab === "cliente" && Array.isArray(history) && <CustomerRecordPanel order={pedido} orders={history} />}

          {(!inspector || inspectorTab === "entrega") && (
            <div className={styles.delivery}>
              <span className={styles.detailIcon}><MapPin size={16} /></span>
              <div className={styles.deliveryCopy}>
                <b>{pickup ? "Retirada no balcão" : "Entrega"}</b>
                <span>{addressLabel || "Endereço não informado"}</span>
                {!pickup&&<dl className={styles.addressFields}>{[["Rua",normalizedAddress.street],["Número",normalizedAddress.number],["Bairro",normalizedAddress.district],["Complemento",normalizedAddress.complement],["Referência",normalizedAddress.reference],["Cidade",normalizedAddress.city],["CEP",normalizedAddress.cep]].filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
                {!pickup && !inspectDistrict(normalizedAddress.district).valid && (
                  <DflNotice tone="warning">Bairro ausente ou incompleto: confirme com o cliente antes de despachar.</DflNotice>
                )}
                {generalNote && inspector && (
                  <small className={styles.deliveryNote}>Observação geral: {generalNote}</small>
                )}
                {inspector && (
                  <div className={styles.deliveryActions}>
                    {!pickup && addressLabel && <button type="button" onClick={(event) => { event.stopPropagation(); void copyValue("address", addressLabel); }}>{copiedKey === "address" ? <Check size={13}/> : <Copy size={13}/>}Copiar endereço</button>}
                    {pedido.deliveryId && <button type="button" onClick={(event) => { event.stopPropagation(); void copyValue("delivery", String(pedido.deliveryId)); }}>{copiedKey === "delivery" ? <Check size={13}/> : <Copy size={13}/>}ID entrega</button>}
                    {hasLogisticsLink && <button type="button" onClick={(event) => { event.stopPropagation(); haptic("step"); handleOpenDflEntregas(); }}><ExternalLink size={13}/>Abrir DFL Entregas</button>}
                  </div>
                )}
              </div>
            </div>
          )}

          {(!inspector || inspectorTab === "itens") && (
            <div className={styles.items}>
              <div className={styles.detailSectionTitle}><ReceiptText size={15} /><span>Itens do pedido</span><b>{itemCount}</b></div>
              <OrderComposition order={pedido} tone="dark" operational />
              {inspector&&<AdminOrderRevision key={String(pedido.id)} order={pedido} disabled={updating}/>}
            </div>
          )}

          {(!inspector || inspectorTab === "pagamento") && (
            <div className={styles.money}>
              <span className={styles.detailIcon}><CreditCard size={16} /></span>
              <div>
                <small>Pagamento</small>
                <b>{paymentLabel(pedido.metodoPagamento)}</b>
                <span className={styles.paymentState} data-confirmed={pixPaid(pedido)&&statusAtual!=="Cancelado"}>{paymentState}</span>
                <strong>{formatBRL(total)}</strong>
                {isPixOrder(pedido)&&pixPaid(pedido)&&typeof pedido.dflPixConfirmationAt==="string"&&Number.isFinite(Date.parse(pedido.dflPixConfirmationAt))&&<small>Pix confirmado em {new Date(pedido.dflPixConfirmationAt).toLocaleString("pt-BR")}{pedido.dflPixConfirmationSource==="dfl_entregas"?" · DFL Entregas":pedido.dflPixConfirmationSource==="dfl_site"?" · DFL Site":""}</small>}
                {inspector && (
                  <div className={styles.paymentBreakdown}>
                    {Number.isFinite(Number(pedido.subtotal)) && Number(pedido.subtotal) > 0 &&
                      <span><small>Produtos</small><b>{formatBRL(Number(pedido.subtotal))}</b></span>}
                    {Number.isFinite(Number(pedido.taxaEntrega)) && Number(pedido.taxaEntrega) > 0 &&
                      <span><small>Entrega</small><b>{formatBRL(Number(pedido.taxaEntrega))}</b></span>}
                    {Number.isFinite(Number(pedido.desconto)) && Number(pedido.desconto) > 0 &&
                      <span><small>Desconto</small><b>− {formatBRL(Number(pedido.desconto))}</b></span>}
                    {typeof pedido.cupom === "string" && pedido.cupom.trim() &&
                      <span><small>Cupom aplicado</small><b>{pedido.cupom}</b></span>}
                    <small>Forma escolhida no pedido — não confirma recebimento do pagamento.</small>
                  </div>
                )}
                {paymentLabel(pedido.metodoPagamento) === "DINHEIRO" && Number.isFinite(troco) && troco > 0 &&
                  <span className={styles.cash}>{changeLine(pedido.trocoPara ?? pedido.troco, pedido.total) || `Troco para ${formatBRL(troco)}`}</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {(next || canCancel || !inspector) && (
        <div className={styles.actions}>
          {next && <DflButton variant={next[2]==="blue"?"route":next[2]==="green"?"success":"primary"} disabled={updating || held} className={styles.primary} data-tone={next[2]} onClick={(event) => { event.stopPropagation(); updateStatus(pedido.id, next[0], pedido, undefined, gaps.length ? { confirmed: gapsChecked, ...(addressMissing ? { address: fixedAddress.trim() } : {}), ...(toRecord.items.length ? { registros: records } : {}), ...(toRecord.schedule ? { scheduledFor: newSchedule } : {}) } : undefined); }}>{updating ? "Atualizando…" : held ? (gaps.every((gap) => gap === PIX_UNCONFIRMED) ? "Aguardando o Pix" : "Preencha o que falta") : next[1]}</DflButton>}
          {!inspector && !terminal && <DflButton variant="secondary" className={styles.detailsAction} disabled={updating} aria-expanded={isExpanded} onClick={(event) => { event.stopPropagation(); toggleDetails(); }}>Detalhes</DflButton>}
          {!inspector&&!terminal&&<DflButton variant="secondary" className={styles.queuePrint} onClick={event=>{event.stopPropagation();haptic("step");imprimirPedido(pedido);}}><Printer size={16} aria-hidden="true"/>Imprimir</DflButton>}
          {canCancel && !cancelConfirm && <DflButton variant="danger" disabled={updating} className={styles.cancel} data-danger="true" onClick={(event) => {
            event.stopPropagation();
            haptic("step");
            setCancelConfirm(true);
          }}>Cancelar</DflButton>}
        </div>
      )}

      {pauseSuggestions.length > 0 && statusAtual === "Cancelado" && (
        <section className={styles.cancelConfirmPanel} aria-label="Revisar produtos indisponíveis">
          <div><strong>Pedido cancelado. Revisar disponibilidade?</strong><small>Selecione somente os produtos realmente indisponíveis. Nenhum produto será pausado automaticamente.</small></div>
          <div>
            {pauseSuggestions.map(product => (
              <label key={product.id}>
                <input type="checkbox" checked={pauseSelected.includes(product.id)} onChange={event => setPauseSelected(previous => event.target.checked ? [...previous,product.id] : previous.filter(id => id !== product.id))}/>
                <span>{product.name}</span>
              </label>
            ))}
          </div>
          <div className={styles.cancelConfirmActions}>
            <button type="button" onClick={() => {setPauseSuggestions([]);setPauseSelected([]);}}>Agora não</button>
            <button type="button" disabled={!pauseSelected.length} onClick={() => {
              if (typeof window !== "undefined") {
                window.sessionStorage.setItem("dfl:catalog-pause-review",JSON.stringify(pauseSuggestions.filter(product => pauseSelected.includes(product.id))));
                window.location.assign("/admin?stage=catalogo");
              }
            }}>Revisar no cardápio ({pauseSelected.length})</button>
          </div>
          <small>A pausa definitiva é feita no editor do cardápio, após conferir cada produto. Combos e ingredientes não são modificados aqui.</small>
        </section>
      )}

      {cancelConfirm && (
        <div className={styles.cancelIntelligence} onClick={(event) => { event.stopPropagation(); if(!cancelLock.current) setCancelConfirm(false); }} onKeyDown={(event) => {if(event.key==="Escape"){event.preventDefault();event.stopPropagation();if(!cancelLock.current)setCancelConfirm(false);}if(event.key==="Tab"){const controls=Array.from(cancelDialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),textarea:not(:disabled),input:not(:disabled),[tabindex=\"0\"]")??[]);const first=controls[0],last=controls.at(-1);if(first&&last&&((event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last))){event.preventDefault();(event.shiftKey?last:first).focus();}}}}>
          <section ref={cancelDialogRef} className={styles.cancelSheet} onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Cancelar pedido">
            <header>
              <div><TriangleAlert size={20}/><div><strong>Cancelar pedido</strong><small>Informe o motivo para manter o histórico da operação.</small></div></div>
              <button type="button" ref={cancelCloseRef} disabled={cancelBusy} onClick={() => setCancelConfirm(false)} aria-label="Fechar cancelamento"><X size={18}/></button>
            </header>
            {cancellationEffects(pedido as unknown as Record<string, unknown>).map((effect) => <div key={effect} className={styles.cancelNotice}><AlertTriangle size={16}/><span>{effect}</span></div>)}
            <div className={styles.cancelReasons}>
              {ORDER_CANCELLATION_REASONS.map((reason) => {
                const Icon = reason.code === "store_closed" ? Store
                  : reason.code === "item_unavailable" ? PackageX
                  : reason.code === "courier_unavailable" ? Bike
                  : reason.code === "high_demand" ? Gauge
                  : reason.code === "operational_issue" ? Wrench
                  : reason.code === "customer_unreachable" ? PhoneOff
                  : reason.code === "customer_request" ? UserRoundX
                  : MessageSquareText;
                return <button key={reason.code} type="button" data-selected={cancelReasonCode === reason.code} aria-pressed={cancelReasonCode === reason.code} onClick={() => setCancelReasonCode(reason.code)}>
                  <Icon size={18}/><span>{reason.label}</span>
                </button>;
              })}
            </div>
            {cancelReasonCode === "item_unavailable" && (
              <div className={styles.cancelNotice}><AlertTriangle size={16}/><span>Os itens do pedido serão registrados no cancelamento. Pausar produto no cardápio continua sendo uma ação separada para evitar alterações acidentais em combos.</span></div>
            )}
            {cancelReasonCode && (
              <div>
                <p data-testid="cancel-preview">O cliente vai ler: “{cancellationPublicMessage(cancelReasonCode)}”</p>
                <label htmlFor={`cancel-public-${pedido.id}`}>Explicação adicional ao cliente (opcional)</label>
                <textarea id={`cancel-public-${pedido.id}`} value={cancelPublicNote} onChange={(event) => setCancelPublicNote(event.target.value)} placeholder="Ex.: infelizmente o ingrediente principal acabou hoje." maxLength={240}/>
                <small>Esta informação aparece em Meus Pedidos e no evento enviado à integração. Não inclua dados internos.</small>
                <label htmlFor={`cancel-internal-${pedido.id}`}>Observação interna (opcional)</label>
                <textarea id={`cancel-internal-${pedido.id}`} value={cancelNote} onChange={(event) => setCancelNote(event.target.value)} placeholder="Anotação exclusiva da operação…" maxLength={240}/>
              </div>
            )}
            <footer>
              <button type="button" disabled={cancelBusy} onClick={() => {if(!cancelLock.current)setCancelConfirm(false)}}>Voltar</button>
              <DflButton variant="danger" disabled={!cancelReasonCode || cancelBusy || updating} onClick={() => void confirmCancellation()}>
                {cancelBusy ? "Cancelando…" : "Confirmar cancelamento"}
              </DflButton>
            </footer>
          </section>
        </div>
      )}
</article>
  );
}

// DFL-R83-INSPECTOR-NAV: accessible tabs and mobile hierarchy
